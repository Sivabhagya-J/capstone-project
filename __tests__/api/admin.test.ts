import { describe, it, expect, vi, beforeEach } from 'vitest'
import { NextResponse } from 'next/server'

vi.mock('@/lib/auth', () => ({ getSession: vi.fn(), requireRole: vi.fn() }))
vi.mock('@/lib/prisma', () => ({
  prisma: {
    user: { findMany: vi.fn(), findUnique: vi.fn(), update: vi.fn(), count: vi.fn() },
  },
}))

import { GET as listUsers } from '@/app/api/admin/users/route'
import { PATCH as updateRole } from '@/app/api/admin/users/[id]/route'
import { prisma } from '@/lib/prisma'
import { getSession, requireRole } from '@/lib/auth'

const mockUser = vi.mocked(prisma.user)
const mockRequireRole = vi.mocked(requireRole)
const mockGetSession = vi.mocked(getSession)

const SAMPLE_USER = { id: 'u1', name: 'Alice', email: 'alice@test.com', role: 'admin', createdAt: new Date() }
const ADMIN_SESSION = { user: { id: 'u1', role: 'admin' } } as any

function idReq(id: string, body?: unknown) {
  return new Request(`http://localhost/api/admin/users/${id}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    ...(body ? { body: JSON.stringify(body) } : {}),
  })
}

describe('GET /api/admin/users', () => {
  beforeEach(() => vi.clearAllMocks())

  it('returns 200 with user list', async () => {
    mockRequireRole.mockResolvedValue(null)
    mockUser.findMany.mockResolvedValue([SAMPLE_USER] as any)
    mockUser.count.mockResolvedValue(1)

    const res = await listUsers(new Request('http://localhost/api/admin/users'))
    const body = await res.json()

    expect(res.status).toBe(200)
    expect(body.items).toHaveLength(1)
    expect(body.items[0]).not.toHaveProperty('password')
  })

  it('returns 403 for non-admin', async () => {
    mockRequireRole.mockResolvedValue(NextResponse.json({ error: 'Forbidden' }, { status: 403 }))

    const res = await listUsers(new Request('http://localhost/api/admin/users'))
    expect(res.status).toBe(403)
  })

  it('returns 500 on DB error', async () => {
    mockRequireRole.mockResolvedValue(null)
    mockUser.findMany.mockRejectedValue(new Error('DB down'))

    const res = await listUsers(new Request('http://localhost/api/admin/users'))
    expect(res.status).toBe(500)
  })
})

describe('PATCH /api/admin/users/:id', () => {
  beforeEach(() => vi.clearAllMocks())

  it('returns 200 with updated role', async () => {
    mockRequireRole.mockResolvedValue(null)
    mockGetSession.mockResolvedValue(ADMIN_SESSION)
    mockUser.findUnique.mockResolvedValue(SAMPLE_USER as any)
    mockUser.update.mockResolvedValue({ ...SAMPLE_USER, role: 'editor' } as any)

    const res = await updateRole(idReq('u2', { role: 'editor' }), { params: Promise.resolve({ id: 'u2' }) })
    const body = await res.json()

    expect(res.status).toBe(200)
    expect(body.item.role).toBe('editor')
  })

  it('returns 400 when admin tries to demote themselves', async () => {
    mockRequireRole.mockResolvedValue(null)
    mockGetSession.mockResolvedValue(ADMIN_SESSION) // session user id is 'u1'

    const res = await updateRole(idReq('u1', { role: 'viewer' }), { params: Promise.resolve({ id: 'u1' }) })
    expect(res.status).toBe(400)
  })

  it('returns 400 for invalid role', async () => {
    mockRequireRole.mockResolvedValue(null)
    mockGetSession.mockResolvedValue(ADMIN_SESSION)

    const res = await updateRole(idReq('u2', { role: 'superadmin' }), { params: Promise.resolve({ id: 'u2' }) })
    expect(res.status).toBe(400)
  })

  it('returns 404 for unknown user', async () => {
    mockRequireRole.mockResolvedValue(null)
    mockGetSession.mockResolvedValue(ADMIN_SESSION)
    mockUser.findUnique.mockResolvedValue(null)

    const res = await updateRole(idReq('ghost', { role: 'editor' }), { params: Promise.resolve({ id: 'ghost' }) })
    expect(res.status).toBe(404)
  })

  it('returns 403 for non-admin', async () => {
    mockRequireRole.mockResolvedValue(NextResponse.json({ error: 'Forbidden' }, { status: 403 }))

    const res = await updateRole(idReq('u2', { role: 'editor' }), { params: Promise.resolve({ id: 'u2' }) })
    expect(res.status).toBe(403)
  })

  it('returns 500 on DB error during update', async () => {
    mockRequireRole.mockResolvedValue(null)
    mockGetSession.mockResolvedValue(ADMIN_SESSION)
    mockUser.findUnique.mockResolvedValue(SAMPLE_USER as any)
    mockUser.update.mockRejectedValue(new Error('DB error'))

    const res = await updateRole(idReq('u2', { role: 'editor' }), { params: Promise.resolve({ id: 'u2' }) })
    expect(res.status).toBe(500)
  })
})
