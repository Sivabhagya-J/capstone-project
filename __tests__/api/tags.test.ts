import { describe, it, expect, vi, beforeEach } from 'vitest'
import { NextResponse } from 'next/server'

vi.mock('@/lib/auth', () => ({ requireRole: vi.fn() }))
vi.mock('@/lib/prisma', () => ({
  prisma: {
    tag: { findMany: vi.fn(), findUnique: vi.fn(), create: vi.fn(), update: vi.fn(), delete: vi.fn(), count: vi.fn() },
    articleTag: { deleteMany: vi.fn() },
  },
}))

import { GET as listTags, POST as createTag } from '@/app/api/tags/route'
import { PUT as updateTag, DELETE as deleteTag } from '@/app/api/tags/[id]/route'
import { prisma } from '@/lib/prisma'
import { requireRole } from '@/lib/auth'

const mockTag = vi.mocked(prisma.tag)
const mockRequireRole = vi.mocked(requireRole)

const SAMPLE_TAG = { id: 't1', name: 'Engineering', slug: 'engineering', _count: { articles: 3 } }

function idReq(method: string, id: string, body?: unknown) {
  return new Request(`http://localhost/api/tags/${id}`, {
    method,
    headers: { 'Content-Type': 'application/json' },
    ...(body ? { body: JSON.stringify(body) } : {}),
  })
}

describe('GET /api/tags', () => {
  beforeEach(() => vi.clearAllMocks())

  it('returns 200 with items and total', async () => {
    mockRequireRole.mockResolvedValue(null)
    mockTag.findMany.mockResolvedValue([SAMPLE_TAG] as any)
    mockTag.count.mockResolvedValue(1)

    const res = await listTags(new Request('http://localhost/api/tags'))
    const body = await res.json()

    expect(res.status).toBe(200)
    expect(body.items).toHaveLength(1)
    expect(body.total).toBe(1)
  })

  it('returns 401 when unauthenticated', async () => {
    mockRequireRole.mockResolvedValue(NextResponse.json({ error: 'Unauthorized' }, { status: 401 }))

    const res = await listTags(new Request('http://localhost/api/tags'))
    expect(res.status).toBe(401)
  })
})

describe('POST /api/tags', () => {
  beforeEach(() => vi.clearAllMocks())

  it('returns 201 with new tag', async () => {
    mockRequireRole.mockResolvedValue(null)
    mockTag.findUnique.mockResolvedValue(null)
    mockTag.create.mockResolvedValue(SAMPLE_TAG as any)

    const res = await createTag(
      new Request('http://localhost/api/tags', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: 'Engineering' }),
      })
    )
    const body = await res.json()

    expect(res.status).toBe(201)
    expect(body.item.name).toBe('Engineering')
  })

  it('returns 409 for duplicate tag name', async () => {
    mockRequireRole.mockResolvedValue(null)
    mockTag.findUnique.mockResolvedValue(SAMPLE_TAG as any)

    const res = await createTag(
      new Request('http://localhost/api/tags', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: 'Engineering' }),
      })
    )
    expect(res.status).toBe(409)
  })

  it('returns 400 for empty name', async () => {
    mockRequireRole.mockResolvedValue(null)

    const res = await createTag(
      new Request('http://localhost/api/tags', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: '' }),
      })
    )
    expect(res.status).toBe(400)
  })

  it('returns 403 for viewer role', async () => {
    mockRequireRole.mockResolvedValue(NextResponse.json({ error: 'Forbidden' }, { status: 403 }))

    const res = await createTag(
      new Request('http://localhost/api/tags', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: 'Ops' }),
      })
    )
    expect(res.status).toBe(403)
  })
})

describe('PUT /api/tags/:id', () => {
  beforeEach(() => vi.clearAllMocks())

  it('returns 200 with updated tag', async () => {
    mockRequireRole.mockResolvedValue(null)
    mockTag.findUnique.mockResolvedValue(SAMPLE_TAG as any)
    mockTag.update.mockResolvedValue({ ...SAMPLE_TAG, name: 'Eng' } as any)

    const res = await updateTag(idReq('PUT', 't1', { name: 'Eng' }), { params: Promise.resolve({ id: 't1' }) })
    const body = await res.json()

    expect(res.status).toBe(200)
    expect(body.item.name).toBe('Eng')
  })

  it('returns 404 for unknown tag', async () => {
    mockRequireRole.mockResolvedValue(null)
    mockTag.findUnique.mockResolvedValue(null)

    const res = await updateTag(idReq('PUT', 'nope', { name: 'X' }), { params: Promise.resolve({ id: 'nope' }) })
    expect(res.status).toBe(404)
  })

  it('returns 400 for invalid PUT body (empty name)', async () => {
    mockRequireRole.mockResolvedValue(null)
    mockTag.findUnique.mockResolvedValue(SAMPLE_TAG as any)

    const res = await updateTag(idReq('PUT', 't1', { name: '' }), { params: Promise.resolve({ id: 't1' }) })
    expect(res.status).toBe(400)
  })

  it('returns 400 when name field is missing', async () => {
    mockRequireRole.mockResolvedValue(null)
    mockTag.findUnique.mockResolvedValue(SAMPLE_TAG as any)

    const res = await updateTag(idReq('PUT', 't1', {}), { params: Promise.resolve({ id: 't1' }) })
    expect(res.status).toBe(400)
  })

  it('returns 500 on DB error', async () => {
    mockRequireRole.mockResolvedValue(null)
    mockTag.findUnique.mockResolvedValue(SAMPLE_TAG as any)
    mockTag.update.mockRejectedValue(new Error('DB error'))

    const res = await updateTag(idReq('PUT', 't1', { name: 'Eng' }), { params: Promise.resolve({ id: 't1' }) })
    expect(res.status).toBe(500)
  })
})

describe('DELETE /api/tags/:id', () => {
  beforeEach(() => vi.clearAllMocks())

  it('returns 200 when admin deletes tag', async () => {
    mockRequireRole.mockResolvedValue(null)
    mockTag.findUnique.mockResolvedValue(SAMPLE_TAG as any)
    mockTag.delete.mockResolvedValue(SAMPLE_TAG as any)

    const res = await deleteTag(idReq('DELETE', 't1'), { params: Promise.resolve({ id: 't1' }) })
    expect(res.status).toBe(200)
  })

  it('returns 403 for non-admin', async () => {
    mockRequireRole.mockResolvedValue(NextResponse.json({ error: 'Forbidden' }, { status: 403 }))

    const res = await deleteTag(idReq('DELETE', 't1'), { params: Promise.resolve({ id: 't1' }) })
    expect(res.status).toBe(403)
  })

  it('returns 404 for unknown tag', async () => {
    mockRequireRole.mockResolvedValue(null)
    mockTag.findUnique.mockResolvedValue(null)

    const res = await deleteTag(idReq('DELETE', 'nope'), { params: Promise.resolve({ id: 'nope' }) })
    expect(res.status).toBe(404)
  })

  it('returns 500 on DB error during delete', async () => {
    mockRequireRole.mockResolvedValue(null)
    mockTag.findUnique.mockResolvedValue(SAMPLE_TAG as any)
    mockTag.delete.mockRejectedValue(new Error('DB error'))

    const res = await deleteTag(idReq('DELETE', 't1'), { params: Promise.resolve({ id: 't1' }) })
    expect(res.status).toBe(500)
  })
})
