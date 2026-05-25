import { describe, it, expect, vi, beforeEach } from 'vitest'

vi.mock('iron-session', () => ({
  getIronSession: vi.fn(),
}))
vi.mock('next/headers', () => ({
  cookies: vi.fn(),
}))

import { getIronSession } from 'iron-session'
import { cookies } from 'next/headers'
import { requireRole } from '@/lib/auth'

const mockGetIronSession = vi.mocked(getIronSession)
const mockCookies = vi.mocked(cookies)

function makeSession(user?: { id: string; name: string; email: string; role: string }) {
  return { user } as any
}

beforeEach(() => {
  vi.clearAllMocks()
  mockCookies.mockResolvedValue({} as any)
})

// ── requireRole ───────────────────────────────────────────────────────────────

describe('requireRole', () => {
  it('returns 401 when session has no user', async () => {
    mockGetIronSession.mockResolvedValue(makeSession())
    const res = await requireRole('viewer')
    expect(res?.status).toBe(401)
    const body = await res!.json()
    expect(body.error).toBe('Unauthorized')
  })

  it('returns 403 when viewer accesses editor route', async () => {
    mockGetIronSession.mockResolvedValue(
      makeSession({ id: 'u1', name: 'Bob', email: 'b@t.com', role: 'viewer' })
    )
    const res = await requireRole('editor')
    expect(res?.status).toBe(403)
    const body = await res!.json()
    expect(body.error).toBe('Forbidden')
  })

  it('returns 403 when editor accesses admin route', async () => {
    mockGetIronSession.mockResolvedValue(
      makeSession({ id: 'u1', name: 'Bob', email: 'b@t.com', role: 'editor' })
    )
    const res = await requireRole('admin')
    expect(res?.status).toBe(403)
  })

  it('returns 403 when viewer accesses admin route', async () => {
    mockGetIronSession.mockResolvedValue(
      makeSession({ id: 'u1', name: 'Bob', email: 'b@t.com', role: 'viewer' })
    )
    const res = await requireRole('admin')
    expect(res?.status).toBe(403)
  })

  it('returns null when user has the exact required role', async () => {
    mockGetIronSession.mockResolvedValue(
      makeSession({ id: 'u1', name: 'Alice', email: 'a@t.com', role: 'viewer' })
    )
    const res = await requireRole('viewer')
    expect(res).toBeNull()
  })

  it('returns null when editor accesses editor route', async () => {
    mockGetIronSession.mockResolvedValue(
      makeSession({ id: 'u1', name: 'Alice', email: 'a@t.com', role: 'editor' })
    )
    const res = await requireRole('editor')
    expect(res).toBeNull()
  })

  it('returns null when admin accesses admin route', async () => {
    mockGetIronSession.mockResolvedValue(
      makeSession({ id: 'u1', name: 'Alice', email: 'a@t.com', role: 'admin' })
    )
    const res = await requireRole('admin')
    expect(res).toBeNull()
  })

  it('returns null when admin accesses viewer route (higher role satisfies lower)', async () => {
    mockGetIronSession.mockResolvedValue(
      makeSession({ id: 'u1', name: 'Alice', email: 'a@t.com', role: 'admin' })
    )
    const res = await requireRole('viewer')
    expect(res).toBeNull()
  })

  it('returns null when editor accesses viewer route', async () => {
    mockGetIronSession.mockResolvedValue(
      makeSession({ id: 'u1', name: 'Alice', email: 'a@t.com', role: 'editor' })
    )
    const res = await requireRole('viewer')
    expect(res).toBeNull()
  })
})
