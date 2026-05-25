import { describe, it, expect, vi, beforeEach } from 'vitest'
import { NextResponse } from 'next/server'

vi.mock('@/lib/auth', () => ({ getSession: vi.fn(), requireRole: vi.fn() }))
vi.mock('@/lib/prisma', () => ({
  prisma: {
    article: { findMany: vi.fn(), findUnique: vi.fn(), create: vi.fn(), update: vi.fn(), delete: vi.fn(), count: vi.fn() },
    revision: { create: vi.fn(), findMany: vi.fn(), findUnique: vi.fn(), count: vi.fn() },
    articleTag: { deleteMany: vi.fn() },
    $transaction: vi.fn(),
  },
}))

import { GET as listArticles, POST as createArticle } from '@/app/api/articles/route'
import { GET as getArticle, PUT as updateArticle, DELETE as deleteArticle } from '@/app/api/articles/[id]/route'
import { prisma } from '@/lib/prisma'
import { getSession, requireRole } from '@/lib/auth'

const mockArticle = vi.mocked(prisma.article)
const mockRevision = vi.mocked(prisma.revision)
const mockArticleTag = vi.mocked(prisma.articleTag)
const mockTx = vi.mocked(prisma.$transaction)
const mockRequireRole = vi.mocked(requireRole)
const mockGetSession = vi.mocked(getSession)

const SAMPLE_ARTICLE = {
  id: 'a1',
  title: 'Hello World',
  slug: 'hello-world',
  content: '# Hello',
  authorId: 'u1',
  createdAt: new Date(),
  updatedAt: new Date(),
  author: { id: 'u1', name: 'Alice' },
  tags: [],
}

const EDITOR_SESSION = { user: { id: 'u1', name: 'Alice', email: 'alice@test.com', role: 'editor' } } as any
const ADMIN_SESSION = { user: { id: 'u1', name: 'Alice', email: 'alice@test.com', role: 'admin' } } as any

function idReq(method: string, id: string, body?: unknown) {
  return new Request(`http://localhost/api/articles/${id}`, {
    method,
    headers: { 'Content-Type': 'application/json' },
    ...(body ? { body: JSON.stringify(body) } : {}),
  })
}

// ── GET /api/articles ────────────────────────────────────────────────────────

describe('GET /api/articles', () => {
  beforeEach(() => vi.clearAllMocks())

  it('returns 200 with items and total', async () => {
    mockRequireRole.mockResolvedValue(null)
    mockArticle.findMany.mockResolvedValue([SAMPLE_ARTICLE] as any)
    mockArticle.count.mockResolvedValue(1)

    const res = await listArticles(new Request('http://localhost/api/articles'))
    const body = await res.json()

    expect(res.status).toBe(200)
    expect(body.items).toHaveLength(1)
    expect(body.total).toBe(1)
  })

  it('returns 401 when unauthenticated', async () => {
    mockRequireRole.mockResolvedValue(NextResponse.json({ error: 'Unauthorized' }, { status: 401 }))

    const res = await listArticles(new Request('http://localhost/api/articles'))
    expect(res.status).toBe(401)
  })

  it('returns 500 on DB error', async () => {
    mockRequireRole.mockResolvedValue(null)
    mockArticle.findMany.mockRejectedValue(new Error('DB down'))

    const res = await listArticles(new Request('http://localhost/api/articles'))
    expect(res.status).toBe(500)
    expect((await res.json()).error).toBeDefined()
  })
})

// ── POST /api/articles ───────────────────────────────────────────────────────

describe('POST /api/articles', () => {
  beforeEach(() => vi.clearAllMocks())

  it('returns 201 with created article', async () => {
    mockRequireRole.mockResolvedValue(null)
    mockGetSession.mockResolvedValue(EDITOR_SESSION)
    mockTx.mockResolvedValue(SAMPLE_ARTICLE as any)

    const res = await createArticle(
      new Request('http://localhost/api/articles', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ title: 'Hello World', content: '# Hello' }),
      })
    )
    const body = await res.json()

    expect(res.status).toBe(201)
    expect(body.item.title).toBe('Hello World')
  })

  it('returns 403 for viewer role', async () => {
    mockRequireRole.mockResolvedValue(NextResponse.json({ error: 'Forbidden' }, { status: 403 }))

    const res = await createArticle(
      new Request('http://localhost/api/articles', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ title: 'Hello', content: 'Body' }),
      })
    )
    expect(res.status).toBe(403)
  })

  it('returns 400 for missing title', async () => {
    mockRequireRole.mockResolvedValue(null)
    mockGetSession.mockResolvedValue(EDITOR_SESSION)

    const res = await createArticle(
      new Request('http://localhost/api/articles', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ content: 'Body only' }),
      })
    )
    expect(res.status).toBe(400)
  })

  it('returns 400 for missing content', async () => {
    mockRequireRole.mockResolvedValue(null)
    mockGetSession.mockResolvedValue(EDITOR_SESSION)

    const res = await createArticle(
      new Request('http://localhost/api/articles', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ title: 'Hello' }),
      })
    )
    expect(res.status).toBe(400)
  })

  it('executes transaction body creating article and revision', async () => {
    mockRequireRole.mockResolvedValue(null)
    mockGetSession.mockResolvedValue(EDITOR_SESSION)
    mockTx.mockImplementation(async (fn: any) => fn(prisma))
    mockArticle.create.mockResolvedValue(SAMPLE_ARTICLE as any)
    mockRevision.create.mockResolvedValue({} as any)

    const res = await createArticle(
      new Request('http://localhost/api/articles', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ title: 'Hello World', content: '# Hello', tagIds: ['t1', 't2'] }),
      })
    )
    expect(res.status).toBe(201)
    expect(mockRevision.create).toHaveBeenCalled()
    expect(mockArticle.create).toHaveBeenCalledWith(
      expect.objectContaining({ data: expect.objectContaining({ tags: { create: [{ tagId: 't1' }, { tagId: 't2' }] } }) })
    )
  })

  it('returns 409 on P2002 duplicate slug', async () => {
    mockRequireRole.mockResolvedValue(null)
    mockGetSession.mockResolvedValue(EDITOR_SESSION)
    mockTx.mockRejectedValue(Object.assign(new Error('unique'), { code: 'P2002' }))

    const res = await createArticle(
      new Request('http://localhost/api/articles', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ title: 'Hello World', content: '# Hello' }),
      })
    )
    expect(res.status).toBe(409)
  })

  it('returns 500 on unexpected transaction error', async () => {
    mockRequireRole.mockResolvedValue(null)
    mockGetSession.mockResolvedValue(EDITOR_SESSION)
    mockTx.mockRejectedValue(new Error('Unexpected DB error'))

    const res = await createArticle(
      new Request('http://localhost/api/articles', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ title: 'New Title', content: 'Body' }),
      })
    )
    expect(res.status).toBe(500)
  })
})

// ── GET /api/articles/:id ────────────────────────────────────────────────────

describe('GET /api/articles/:id', () => {
  beforeEach(() => vi.clearAllMocks())

  it('returns 200 with the article', async () => {
    mockRequireRole.mockResolvedValue(null)
    mockArticle.findUnique.mockResolvedValue(SAMPLE_ARTICLE as any)

    const res = await getArticle(idReq('GET', 'a1'), { params: Promise.resolve({ id: 'a1' }) })
    const body = await res.json()

    expect(res.status).toBe(200)
    expect(body.item.id).toBe('a1')
  })

  it('returns 404 for unknown id', async () => {
    mockRequireRole.mockResolvedValue(null)
    mockArticle.findUnique.mockResolvedValue(null)

    const res = await getArticle(idReq('GET', 'nope'), { params: Promise.resolve({ id: 'nope' }) })
    expect(res.status).toBe(404)
  })
})

// ── PUT /api/articles/:id ────────────────────────────────────────────────────

describe('PUT /api/articles/:id', () => {
  beforeEach(() => vi.clearAllMocks())

  it('returns 200 with updated article', async () => {
    mockRequireRole.mockResolvedValue(null)
    mockGetSession.mockResolvedValue(EDITOR_SESSION)
    mockArticle.findUnique.mockResolvedValue(SAMPLE_ARTICLE as any)
    mockTx.mockResolvedValue({ ...SAMPLE_ARTICLE, title: 'Updated' } as any)

    const res = await updateArticle(
      idReq('PUT', 'a1', { title: 'Updated', content: '# Updated' }),
      { params: Promise.resolve({ id: 'a1' }) }
    )
    const body = await res.json()

    expect(res.status).toBe(200)
    expect(body.item.title).toBe('Updated')
  })

  it('returns 403 when editor tries to edit another author\'s article', async () => {
    mockRequireRole.mockResolvedValue(null)
    mockGetSession.mockResolvedValue({ user: { id: 'u99', role: 'editor' } } as any)
    mockArticle.findUnique.mockResolvedValue(SAMPLE_ARTICLE as any) // authorId: 'u1', not 'u99'

    const res = await updateArticle(
      idReq('PUT', 'a1', { title: 'Steal' }),
      { params: Promise.resolve({ id: 'a1' }) }
    )
    expect(res.status).toBe(403)
  })

  it('returns 404 for unknown article', async () => {
    mockRequireRole.mockResolvedValue(null)
    mockGetSession.mockResolvedValue(EDITOR_SESSION)
    mockArticle.findUnique.mockResolvedValue(null)

    const res = await updateArticle(
      idReq('PUT', 'nope', { title: 'X' }),
      { params: Promise.resolve({ id: 'nope' }) }
    )
    expect(res.status).toBe(404)
  })

  it('returns 400 for invalid PUT body (empty title)', async () => {
    mockRequireRole.mockResolvedValue(null)
    mockGetSession.mockResolvedValue(EDITOR_SESSION)
    mockArticle.findUnique.mockResolvedValue(SAMPLE_ARTICLE as any)

    const res = await updateArticle(
      idReq('PUT', 'a1', { title: '' }),
      { params: Promise.resolve({ id: 'a1' }) }
    )
    expect(res.status).toBe(400)
  })

  it('executes transaction body writing revision and updating article', async () => {
    mockRequireRole.mockResolvedValue(null)
    mockGetSession.mockResolvedValue(EDITOR_SESSION)
    mockArticle.findUnique.mockResolvedValue(SAMPLE_ARTICLE as any)
    mockTx.mockImplementation(async (fn: any) => fn(prisma))
    mockRevision.create.mockResolvedValue({} as any)
    mockArticleTag.deleteMany.mockResolvedValue({ count: 0 } as any)
    mockArticle.update.mockResolvedValue({ ...SAMPLE_ARTICLE, title: 'Updated' } as any)

    const res = await updateArticle(
      idReq('PUT', 'a1', { title: 'Updated', content: '# Updated', tagIds: ['t1'] }),
      { params: Promise.resolve({ id: 'a1' }) }
    )
    expect(res.status).toBe(200)
    expect(mockRevision.create).toHaveBeenCalled()
    expect(mockArticleTag.deleteMany).toHaveBeenCalled()
  })

  it('returns 500 on transaction failure', async () => {
    mockRequireRole.mockResolvedValue(null)
    mockGetSession.mockResolvedValue(EDITOR_SESSION)
    mockArticle.findUnique.mockResolvedValue(SAMPLE_ARTICLE as any)
    mockTx.mockRejectedValue(new Error('DB error'))

    const res = await updateArticle(
      idReq('PUT', 'a1', { title: 'Updated', content: '# Updated' }),
      { params: Promise.resolve({ id: 'a1' }) }
    )
    expect(res.status).toBe(500)
  })
})

// ── DELETE /api/articles/:id ─────────────────────────────────────────────────

describe('DELETE /api/articles/:id', () => {
  beforeEach(() => vi.clearAllMocks())

  it('returns 200 when admin deletes article', async () => {
    mockRequireRole.mockResolvedValue(null)
    mockGetSession.mockResolvedValue(ADMIN_SESSION)
    mockArticle.findUnique.mockResolvedValue(SAMPLE_ARTICLE as any)
    mockArticle.delete.mockResolvedValue(SAMPLE_ARTICLE as any)

    const res = await deleteArticle(idReq('DELETE', 'a1'), { params: Promise.resolve({ id: 'a1' }) })
    const body = await res.json()

    expect(res.status).toBe(200)
    expect(body.item.id).toBe('a1')
  })

  it('returns 403 for non-admin', async () => {
    mockRequireRole.mockResolvedValue(NextResponse.json({ error: 'Forbidden' }, { status: 403 }))

    const res = await deleteArticle(idReq('DELETE', 'a1'), { params: Promise.resolve({ id: 'a1' }) })
    expect(res.status).toBe(403)
  })

  it('returns 404 for unknown article', async () => {
    mockRequireRole.mockResolvedValue(null)
    mockGetSession.mockResolvedValue(ADMIN_SESSION)
    mockArticle.findUnique.mockResolvedValue(null)

    const res = await deleteArticle(idReq('DELETE', 'nope'), { params: Promise.resolve({ id: 'nope' }) })
    expect(res.status).toBe(404)
  })

  it('returns 500 on DB error during delete', async () => {
    mockRequireRole.mockResolvedValue(null)
    mockGetSession.mockResolvedValue(ADMIN_SESSION)
    mockArticle.findUnique.mockResolvedValue(SAMPLE_ARTICLE as any)
    mockArticle.delete.mockRejectedValue(new Error('DB error'))

    const res = await deleteArticle(idReq('DELETE', 'a1'), { params: Promise.resolve({ id: 'a1' }) })
    expect(res.status).toBe(500)
  })
})
