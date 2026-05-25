import { NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getSession, requireRole } from '@/lib/auth'
import { generateSlug } from '@/lib/markdown'

export async function POST(req: Request) {
  const authError = await requireRole('admin')
  if (authError) return authError

  const session = await getSession()

  const body = await req.json().catch(() => null)
  if (!body?.title?.trim() || !body?.content?.trim()) {
    return NextResponse.json(
      { error: 'title and content are required' },
      { status: 400 }
    )
  }

  const { title, content, authorEmail } = body as {
    title: string
    content: string
    authorEmail?: string
  }

  // Resolve author: use provided email if given, fall back to session user
  let authorId = session.user!.id
  if (authorEmail) {
    const author = await prisma.user.findUnique({ where: { email: authorEmail } })
    if (author) authorId = author.id
  }

  // Idempotent: skip if an article with this exact title already exists
  const existing = await prisma.article.findFirst({
    where: { title: title.trim() },
    include: {
      author: { select: { id: true, name: true } },
      tags: { include: { tag: true } },
    },
  })
  if (existing) {
    return NextResponse.json({ item: existing, skipped: true })
  }

  const slug = generateSlug(title)

  try {
    const article = await prisma.$transaction(async (tx) => {
      const created = await tx.article.create({
        data: {
          title: title.trim(),
          slug,
          content: content.trim(),
          authorId,
        },
        include: {
          author: { select: { id: true, name: true } },
          tags: { include: { tag: true } },
        },
      })
      await tx.revision.create({
        data: { content: content.trim(), articleId: created.id, authorId },
      })
      return created
    })
    return NextResponse.json({ item: article }, { status: 201 })
  } catch (err: unknown) {
    // Slug uniqueness race — treat as duplicate
    if ((err as { code?: string })?.code === 'P2002') {
      const dup = await prisma.article.findFirst({ where: { title: title.trim() } })
      return NextResponse.json({ item: dup, skipped: true })
    }
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
}
