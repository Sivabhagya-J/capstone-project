import { describe, it, expect, vi, beforeEach } from 'vitest'
import { NextResponse } from 'next/server'

vi.mock('@/lib/auth', () => ({ requireRole: vi.fn() }))
vi.mock('@/lib/prisma', () => ({
  prisma: {
    article: { findUnique: vi.fn() },
    revision: { findMany: vi.fn(), findUnique: vi.fn(), count: vi.fn() },
  },
}))

import { GET as listRevisions } from '@/app/api/articles/[id]/revisions/route'
import { prisma } from '@/lib/prisma'
import { requireRole } from '@/lib/auth'

const mockArticle = vi.mocked(prisma.article)
const mockRevision = vi.mocked(prisma.revision)
const mockRequireRole = vi.mocked(requireRole)

const SAMPLE_REVISION = {
  id: 'r1',
  content: '# Hello',
  createdAt: new Date(),
  articleId: 'a1',
  authorId: 'u1',
  author: { id: 'u1', name: 'Alice' },
}

function idReq(id: string, search = '') {
  return new Request(`http://localhost/api/articles/${id}/revisions${search}`)
}

describe('GET /api/articles/:id/revisions', () => {
  beforeEach(() => vi.clearAllMocks())

  it('returns 200 with revision summaries', async () => {
    mockRequireRole.mockResolvedValue(null)
    mockArticle.findUnique.mockResolvedValue({ id: 'a1' } as any)
    mockRevision.findMany.mockResolvedValue([SAMPLE_REVISION] as any)
    mockRevision.count.mockResolvedValue(1)

    const res = await listRevisions(idReq('a1'), { params: Promise.resolve({ id: 'a1' }) })
    const body = await res.json()

    expect(res.status).toBe(200)
    expect(body.items).toHaveLength(1)
    expect(body.total).toBe(1)
    // Summaries should NOT include full content
    expect(body.items[0]).not.toHaveProperty('content')
    expect(body.items[0]).toHaveProperty('contentLength')
  })

  it('returns 404 when article does not exist', async () => {
    mockRequireRole.mockResolvedValue(null)
    mockArticle.findUnique.mockResolvedValue(null)

    const res = await listRevisions(idReq('nope'), { params: Promise.resolve({ id: 'nope' }) })
    expect(res.status).toBe(404)
  })

  it('returns 401 when unauthenticated', async () => {
    mockRequireRole.mockResolvedValue(NextResponse.json({ error: 'Unauthorized' }, { status: 401 }))

    const res = await listRevisions(idReq('a1'), { params: Promise.resolve({ id: 'a1' }) })
    expect(res.status).toBe(401)
  })
})
