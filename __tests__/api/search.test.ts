import { describe, it, expect, vi, beforeEach } from 'vitest'
import { NextResponse } from 'next/server'

vi.mock('@/lib/auth', () => ({ requireRole: vi.fn() }))
vi.mock('@/lib/prisma', () => ({
  prisma: { $queryRaw: vi.fn() },
}))

import { GET as search } from '@/app/api/search/route'
import { prisma } from '@/lib/prisma'
import { requireRole } from '@/lib/auth'

const mockQueryRaw = vi.mocked(prisma.$queryRaw)
const mockRequireRole = vi.mocked(requireRole)

const SAMPLE_RESULTS = [{ id: 'a1', title: 'Hello World', slug: 'hello-world', authorName: 'Alice' }]

describe('GET /api/search', () => {
  beforeEach(() => vi.clearAllMocks())

  it('returns 200 with matching results', async () => {
    mockRequireRole.mockResolvedValue(null)
    mockQueryRaw.mockResolvedValue(SAMPLE_RESULTS as any)

    const res = await search(new Request('http://localhost/api/search?q=hello'))
    const body = await res.json()

    expect(res.status).toBe(200)
    expect(body.items).toHaveLength(1)
    expect(body.total).toBe(1)
  })

  it('returns 400 when q is missing', async () => {
    mockRequireRole.mockResolvedValue(null)

    const res = await search(new Request('http://localhost/api/search'))
    expect(res.status).toBe(400)
  })

  it('returns 400 when q is empty', async () => {
    mockRequireRole.mockResolvedValue(null)

    const res = await search(new Request('http://localhost/api/search?q='))
    expect(res.status).toBe(400)
  })

  it('returns 401 when unauthenticated', async () => {
    mockRequireRole.mockResolvedValue(NextResponse.json({ error: 'Unauthorized' }, { status: 401 }))

    const res = await search(new Request('http://localhost/api/search?q=hello'))
    expect(res.status).toBe(401)
  })

  it('returns 500 on DB error', async () => {
    mockRequireRole.mockResolvedValue(null)
    mockQueryRaw.mockRejectedValue(new Error('DB down'))

    const res = await search(new Request('http://localhost/api/search?q=hello'))
    expect(res.status).toBe(500)
  })
})
