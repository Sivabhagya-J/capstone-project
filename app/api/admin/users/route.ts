import { NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { requireRole } from '@/lib/auth'

export async function GET(_req: Request) {
  const authError = await requireRole('admin')
  if (authError) return authError

  try {
    const [items, total] = await Promise.all([
      prisma.user.findMany({
        orderBy: { createdAt: 'asc' },
        select: { id: true, name: true, email: true, role: true, createdAt: true },
      }),
      prisma.user.count(),
    ])
    return NextResponse.json({ items, total })
  } catch {
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
}
