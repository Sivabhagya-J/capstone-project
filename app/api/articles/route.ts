import { NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getSession, requireRole } from '@/lib/auth'
import { ArticleCreateSchema } from '@/lib/validators'
import { generateSlug } from '@/lib/markdown'

export async function GET(_req: Request) {
  const authError = await requireRole('viewer')
  if (authError) return authError

  try {
    const [items, total] = await Promise.all([
      prisma.article.findMany({
        orderBy: { updatedAt: 'desc' },
        include: {
          author: { select: { id: true, name: true } },
          tags: { include: { tag: true } },
        },
      }),
      prisma.article.count(),
    ])
    return NextResponse.json({ items, total })
  } catch {
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
}

export async function POST(req: Request) {
  const authError = await requireRole('editor')
  if (authError) return authError

  const session = await getSession()
  const body = await req.json().catch(() => null)
  const parsed = ArticleCreateSchema.safeParse(body)
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.issues[0]?.message ?? 'Validation error' }, { status: 400 })
  }

  const { title, content, tagIds } = parsed.data
  const slug = generateSlug(title)

  try {
    const article = await prisma.$transaction(async (tx) => {
      const created = await tx.article.create({
        data: {
          title,
          slug,
          content,
          authorId: session.user!.id,
          tags: { create: tagIds.map((tagId) => ({ tagId })) },
        },
        include: {
          author: { select: { id: true, name: true } },
          tags: { include: { tag: true } },
        },
      })
      await tx.revision.create({
        data: { content, articleId: created.id, authorId: session.user!.id },
      })
      return created
    })
    return NextResponse.json({ item: article }, { status: 201 })
  } catch (err: unknown) {
    if ((err as { code?: string })?.code === 'P2002') {
      return NextResponse.json({ error: 'An article with this title already exists' }, { status: 409 })
    }
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
}
