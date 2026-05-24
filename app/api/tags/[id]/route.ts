import { NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { requireRole } from '@/lib/auth'
import { TagUpdateSchema } from '@/lib/validators'
import { generateSlug } from '@/lib/markdown'

type Ctx = { params: Promise<{ id: string }> }

export async function PUT(req: Request, { params }: Ctx) {
  const authError = await requireRole('editor')
  if (authError) return authError

  const { id } = await params
  const existing = await prisma.tag.findUnique({ where: { id } })
  if (!existing) return NextResponse.json({ error: 'Tag not found' }, { status: 404 })

  const body = await req.json().catch(() => null)
  const parsed = TagUpdateSchema.safeParse(body)
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.issues[0]?.message ?? 'Validation error' }, { status: 400 })
  }

  try {
    const tag = await prisma.tag.update({
      where: { id },
      data: { name: parsed.data.name, slug: generateSlug(parsed.data.name) },
    })
    return NextResponse.json({ item: tag })
  } catch {
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
}

export async function DELETE(req: Request, { params }: Ctx) {
  const authError = await requireRole('admin')
  if (authError) return authError

  const { id } = await params
  const existing = await prisma.tag.findUnique({ where: { id } })
  if (!existing) return NextResponse.json({ error: 'Tag not found' }, { status: 404 })

  try {
    await prisma.tag.delete({ where: { id } })
    return NextResponse.json({ message: 'deleted', item: { id } })
  } catch {
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
}
