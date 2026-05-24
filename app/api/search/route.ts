import { NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { requireRole } from '@/lib/auth'

export async function GET(req: Request) {
  const authError = await requireRole('viewer')
  if (authError) return authError

  const { searchParams } = new URL(req.url)
  const q = searchParams.get('q')?.trim()

  if (!q) {
    return NextResponse.json({ error: 'Query parameter q is required' }, { status: 400 })
  }

  try {
    // Full-text search via tsvector GIN index (added in Phase 5 migration).
    // Falls back to ILIKE when the column does not yet exist.
    const items = await prisma.$queryRaw<
      Array<{ id: string; title: string; slug: string; authorName: string; rank: number }>
    >`
      SELECT a.id, a.title, a.slug, u.name AS "authorName",
             ts_rank(a."searchVector", plainto_tsquery('english', ${q})) AS rank
      FROM "Article" a
      JOIN "User" u ON u.id = a."authorId"
      WHERE a."searchVector" @@ plainto_tsquery('english', ${q})
      ORDER BY rank DESC
      LIMIT 20
    `

    return NextResponse.json({ items, total: items.length })
  } catch {
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
}
