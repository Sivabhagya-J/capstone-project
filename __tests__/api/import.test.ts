import { describe, it, expect, vi, beforeEach } from 'vitest'
import { POST } from '@/app/api/import/route'
import { NextResponse } from 'next/server'

vi.mock('@/lib/auth', () => ({
  requireRole: vi.fn(),
  getSession: vi.fn(),
}))

vi.mock('@/lib/prisma', () => ({
  prisma: {
    user: { findUnique: vi.fn() },
    article: {
      findFirst: vi.fn(),
      create: vi.fn(),
    },
    revision: { create: vi.fn() },
    $transaction: vi.fn(),
  },
}))

import { requireRole, getSession } from '@/lib/auth'
import { prisma } from '@/lib/prisma'

const mockRequireRole = vi.mocked(requireRole)
const mockGetSession = vi.mocked(getSession)
const mockPrisma = vi.mocked(prisma, true)

const ADMIN_SESSION = { user: { id: 'u1', name: 'Alice', email: 'alice@example.com', role: 'admin' as const }, save: vi.fn(), destroy: vi.fn() }

const SAMPLE_ARTICLE = {
  id: 'a1',
  title: 'Git Best Practices',
  slug: 'git-best-practices',
  content: '# Git Best Practices\n\nContent here.',
  authorId: 'u1',
  createdAt: new Date(),
  updatedAt: new Date(),
  author: { id: 'u1', name: 'Alice' },
  tags: [],
}

function makeReq(body: unknown) {
  return new Request('http://localhost/api/import', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  })
}

beforeEach(() => {
  vi.clearAllMocks()
  mockRequireRole.mockResolvedValue(null)
  mockGetSession.mockResolvedValue(ADMIN_SESSION as never)
  mockPrisma.article.findFirst.mockResolvedValue(null)
  mockPrisma.$transaction.mockImplementation(async (fn: (tx: typeof prisma) => Promise<unknown>) =>
    fn(mockPrisma as typeof prisma)
  )
  mockPrisma.article.create.mockResolvedValue(SAMPLE_ARTICLE as never)
  mockPrisma.revision.create.mockResolvedValue({} as never)
})

describe('POST /api/import', () => {
  it('returns 201 and creates article + revision', async () => {
    const res = await POST(makeReq({ title: 'Git Best Practices', content: '# Git\n\nContent.' }))
    expect(res.status).toBe(201)
    const body = await res.json()
    expect(body.item.title).toBe('Git Best Practices')
    expect(body.skipped).toBeUndefined()
  })

  it('returns 200 with skipped:true when title already exists', async () => {
    mockPrisma.article.findFirst.mockResolvedValue(SAMPLE_ARTICLE as never)
    const res = await POST(makeReq({ title: 'Git Best Practices', content: '# Git\n\nContent.' }))
    expect(res.status).toBe(200)
    const body = await res.json()
    expect(body.skipped).toBe(true)
  })

  it('returns 400 when title is missing', async () => {
    const res = await POST(makeReq({ content: 'Some content' }))
    expect(res.status).toBe(400)
    const body = await res.json()
    expect(body.error).toBeDefined()
  })

  it('returns 400 when content is missing', async () => {
    const res = await POST(makeReq({ title: 'Some Title' }))
    expect(res.status).toBe(400)
  })

  it('returns 403 for non-admin', async () => {
    mockRequireRole.mockResolvedValue(
      NextResponse.json({ error: 'Forbidden' }, { status: 403 })
    )
    const res = await POST(makeReq({ title: 'Git Best Practices', content: 'Content' }))
    expect(res.status).toBe(403)
  })

  it('uses provided authorEmail to resolve author', async () => {
    const BOB = { id: 'u2', name: 'Bob', email: 'bob@example.com', role: 'editor' as const, password: 'x', createdAt: new Date() }
    mockPrisma.user.findUnique.mockResolvedValue(BOB as never)
    await POST(makeReq({ title: 'New Doc', content: 'Content', authorEmail: 'bob@example.com' }))
    expect(mockPrisma.user.findUnique).toHaveBeenCalledWith({ where: { email: 'bob@example.com' } })
  })

  it('returns 200 skipped:true on P2002 slug race condition', async () => {
    const p2002 = Object.assign(new Error('unique constraint'), { code: 'P2002' })
    mockPrisma.$transaction.mockRejectedValue(p2002)
    mockPrisma.article.findFirst
      .mockResolvedValueOnce(null)                     // existence check passes
      .mockResolvedValueOnce(SAMPLE_ARTICLE as never)  // post-P2002 duplicate lookup

    const res = await POST(makeReq({ title: 'Unique Article', content: 'Content here' }))
    expect(res.status).toBe(200)
    const body = await res.json()
    expect(body.skipped).toBe(true)
  })

  it('returns 500 on unexpected transaction error', async () => {
    mockPrisma.$transaction.mockRejectedValue(new Error('DB crashed'))

    const res = await POST(makeReq({ title: 'Some Title', content: 'Some content' }))
    expect(res.status).toBe(500)
    expect((await res.json()).error).toBe('Internal server error')
  })
})
