import { NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { requireRole } from '@/lib/auth'
import { TagCreateSchema } from '@/lib/validators'
import { generateSlug } from '@/lib/markdown'

export async function GET(_req: Request) {
  const authError = await requireRole('viewer')
  if (authError) return authError

  try {
    const [items, total] = await Promise.all([
      prisma.tag.findMany({
        orderBy: { name: 'asc' },
        include: { _count: { select: { articles: true } } },
      }),
      prisma.tag.count(),
    ])
    return NextResponse.json({ items, total })
  } catch {
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
}

export async function POST(req: Request) {
  const authError = await requireRole('editor')
  if (authError) return authError

  const body = await req.json().catch(() => null)
  const parsed = TagCreateSchema.safeParse(body)
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.issues[0]?.message ?? 'Validation error' }, { status: 400 })
  }

  const { name } = parsed.data
  const slug = generateSlug(name)

  const existing = await prisma.tag.findUnique({ where: { slug } })
  if (existing) {
    return NextResponse.json({ error: 'Tag already exists' }, { status: 409 })
  }

  try {
    const tag = await prisma.tag.create({ data: { name, slug } })
    return NextResponse.json({ item: tag }, { status: 201 })
  } catch {
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
}
