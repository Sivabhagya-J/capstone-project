import { NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { requireRole } from '@/lib/auth'

type Ctx = { params: Promise<{ id: string }> }

export async function GET(req: Request, { params }: Ctx) {
  const authError = await requireRole('viewer')
  if (authError) return authError

  const { id } = await params

  const article = await prisma.article.findUnique({ where: { id } })
  if (!article) return NextResponse.json({ error: 'Article not found' }, { status: 404 })

  try {
    const [revisions, total] = await Promise.all([
      prisma.revision.findMany({
        where: { articleId: id },
        orderBy: { createdAt: 'desc' },
        select: {
          id: true,
          createdAt: true,
          authorId: true,
          author: { select: { id: true, name: true } },
          content: true, // fetched but stripped below
        },
      }),
      prisma.revision.count({ where: { articleId: id } }),
    ])

    const items = revisions.map(({ content, ...rest }) => ({
      ...rest,
      contentLength: content.length,
    }))

    return NextResponse.json({ items, total })
  } catch {
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
}
