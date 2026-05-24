import { NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getSession, requireRole } from '@/lib/auth'
import { ArticleUpdateSchema } from '@/lib/validators'

type Ctx = { params: Promise<{ id: string }> }

export async function GET(req: Request, { params }: Ctx) {
  const authError = await requireRole('viewer')
  if (authError) return authError

  const { id } = await params
  const article = await prisma.article.findUnique({
    where: { id },
    include: {
      author: { select: { id: true, name: true } },
      tags: { include: { tag: true } },
    },
  })
  if (!article) return NextResponse.json({ error: 'Article not found' }, { status: 404 })

  return NextResponse.json({ item: article })
}

export async function PUT(req: Request, { params }: Ctx) {
  const authError = await requireRole('editor')
  if (authError) return authError

  const session = await getSession()
  const { id } = await params

  const article = await prisma.article.findUnique({ where: { id } })
  if (!article) return NextResponse.json({ error: 'Article not found' }, { status: 404 })

  const isAdmin = session.user!.role === 'admin'
  const isOwner = article.authorId === session.user!.id
  if (!isAdmin && !isOwner) {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
  }

  const body = await req.json().catch(() => null)
  const parsed = ArticleUpdateSchema.safeParse(body)
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.issues[0]?.message ?? 'Validation error' }, { status: 400 })
  }

  const { title, content, tagIds } = parsed.data

  try {
    const updated = await prisma.$transaction(async (tx) => {
      if (content) {
        await tx.revision.create({
          data: { content: article.content, articleId: id, authorId: session.user!.id },
        })
      }

      if (tagIds !== undefined) {
        await tx.articleTag.deleteMany({ where: { articleId: id } })
      }

      return tx.article.update({
        where: { id },
        data: {
          ...(title && { title }),
          ...(content && { content }),
          ...(tagIds !== undefined && {
            tags: { create: tagIds.map((tagId) => ({ tagId })) },
          }),
        },
        include: {
          author: { select: { id: true, name: true } },
          tags: { include: { tag: true } },
        },
      })
    })
    return NextResponse.json({ item: updated })
  } catch {
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
}

export async function DELETE(req: Request, { params }: Ctx) {
  const authError = await requireRole('admin')
  if (authError) return authError

  const { id } = await params

  const article = await prisma.article.findUnique({ where: { id } })
  if (!article) return NextResponse.json({ error: 'Article not found' }, { status: 404 })

  try {
    await prisma.article.delete({ where: { id } })
    return NextResponse.json({ message: 'deleted', item: { id } })
  } catch {
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
}
