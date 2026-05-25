import { describe, it, expect, vi, beforeEach } from 'vitest'

vi.mock('@/lib/auth', () => ({ getSession: vi.fn(), requireRole: vi.fn() }))
vi.mock('@/lib/prisma', () => ({
  prisma: { user: { findUnique: vi.fn(), create: vi.fn() } },
}))
vi.mock('bcryptjs', () => ({ hash: vi.fn(), compare: vi.fn() }))
vi.mock('@/lib/rateLimit', () => ({ checkRateLimit: vi.fn().mockReturnValue(true) }))

import { checkRateLimit } from '@/lib/rateLimit'
const mockRateLimit = vi.mocked(checkRateLimit)

import { POST as register } from '@/app/api/auth/register/route'
import { POST as login } from '@/app/api/auth/login/route'
import { GET as me } from '@/app/api/auth/me/route'
import { POST as logout } from '@/app/api/auth/logout/route'
import { prisma } from '@/lib/prisma'
import { getSession } from '@/lib/auth'
import { hash, compare } from 'bcryptjs'

const mockUser = vi.mocked(prisma.user)
const mockGetSession = vi.mocked(getSession)
const mockHash = vi.mocked(hash)
const mockCompare = vi.mocked(compare)

const SAMPLE_USER = {
  id: 'u1',
  name: 'Alice',
  email: 'alice@test.com',
  role: 'viewer' as const,
  password: 'hashed',
  createdAt: new Date(),
}

function req(body?: unknown) {
  return new Request('http://localhost', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body ?? {}),
  })
}

function mockSession(user?: typeof SAMPLE_USER) {
  return { user, save: vi.fn().mockResolvedValue(undefined), destroy: vi.fn() } as any
}

// ── register ────────────────────────────────────────────────────────────────

describe('POST /api/auth/register', () => {
  beforeEach(() => vi.clearAllMocks())

  it('returns 201 and strips password from response', async () => {
    mockUser.findUnique.mockResolvedValue(null)
    mockHash.mockResolvedValue('hashed' as never)
    mockUser.create.mockResolvedValue(SAMPLE_USER as any)

    const res = await register(req({ name: 'Alice', email: 'alice@test.com', password: 'password123' }))
    const body = await res.json()

    expect(res.status).toBe(201)
    expect(body.item.email).toBe('alice@test.com')
    expect(body.item).not.toHaveProperty('password')
  })

  it('returns 409 for duplicate email', async () => {
    mockUser.findUnique.mockResolvedValue(SAMPLE_USER as any)

    const res = await register(req({ name: 'Alice', email: 'alice@test.com', password: 'password123' }))
    expect(res.status).toBe(409)
    expect((await res.json()).error).toBeTruthy()
  })

  it('returns 400 for invalid email', async () => {
    const res = await register(req({ name: 'Alice', email: 'not-an-email', password: 'password123' }))
    expect(res.status).toBe(400)
  })

  it('returns 400 when password is too short', async () => {
    const res = await register(req({ name: 'Alice', email: 'alice@test.com', password: 'short' }))
    expect(res.status).toBe(400)
  })

  it('returns 400 when name is missing', async () => {
    const res = await register(req({ email: 'alice@test.com', password: 'password123' }))
    expect(res.status).toBe(400)
  })

  it('returns 400 for malformed JSON body', async () => {
    const malformed = new Request('http://localhost', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: 'not { valid } json',
    })
    const res = await register(malformed)
    expect(res.status).toBe(400)
  })
})

// ── login ────────────────────────────────────────────────────────────────────

describe('POST /api/auth/login', () => {
  beforeEach(() => vi.clearAllMocks())

  it('returns 200 and user on valid credentials', async () => {
    mockGetSession.mockResolvedValue(mockSession())
    mockUser.findUnique.mockResolvedValue(SAMPLE_USER as any)
    mockCompare.mockResolvedValue(true as never)

    const res = await login(req({ email: 'alice@test.com', password: 'password123' }))
    const body = await res.json()

    expect(res.status).toBe(200)
    expect(body.item.email).toBe('alice@test.com')
    expect(body.item).not.toHaveProperty('password')
  })

  it('returns 401 when user not found', async () => {
    mockGetSession.mockResolvedValue(mockSession())
    mockUser.findUnique.mockResolvedValue(null)

    const res = await login(req({ email: 'ghost@test.com', password: 'password123' }))
    expect(res.status).toBe(401)
    expect((await res.json()).error).toBe('Invalid credentials')
  })

  it('returns 401 when password is wrong', async () => {
    mockGetSession.mockResolvedValue(mockSession())
    mockUser.findUnique.mockResolvedValue(SAMPLE_USER as any)
    mockCompare.mockResolvedValue(false as never)

    const res = await login(req({ email: 'alice@test.com', password: 'wrongpass' }))
    expect(res.status).toBe(401)
  })

  it('returns 400 for missing fields', async () => {
    const res = await login(req({}))
    expect(res.status).toBe(400)
  })

  it('returns 429 when rate limit is exceeded', async () => {
    mockRateLimit.mockReturnValueOnce(false)
    const res = await login(req({ email: 'a@b.com', password: 'password123' }))
    expect(res.status).toBe(429)
  })

  it('returns 400 for malformed JSON body', async () => {
    const malformed = new Request('http://localhost', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: 'not { valid } json',
    })
    const res = await login(malformed)
    expect(res.status).toBe(400)
  })
})

// ── me ───────────────────────────────────────────────────────────────────────

describe('GET /api/auth/me', () => {
  beforeEach(() => vi.clearAllMocks())

  it('returns 200 and session user when authenticated', async () => {
    mockGetSession.mockResolvedValue(mockSession(SAMPLE_USER))

    const res = await me(new Request('http://localhost'))
    const body = await res.json()

    expect(res.status).toBe(200)
    expect(body.item.email).toBe('alice@test.com')
  })

  it('returns 401 when not authenticated', async () => {
    mockGetSession.mockResolvedValue(mockSession())

    const res = await me(new Request('http://localhost'))
    expect(res.status).toBe(401)
  })
})

// ── logout ───────────────────────────────────────────────────────────────────

describe('POST /api/auth/logout', () => {
  beforeEach(() => vi.clearAllMocks())

  it('destroys session and returns 200', async () => {
    const session = mockSession(SAMPLE_USER)
    mockGetSession.mockResolvedValue(session)

    const res = await logout()
    expect(res.status).toBe(200)
    expect(session.destroy).toHaveBeenCalled()
  })
})

// ── edge cases: 500 error paths ──────────────────────────────────────────────

describe('POST /api/auth/register — DB error', () => {
  beforeEach(() => vi.clearAllMocks())

  it('returns 500 when prisma.user.create throws', async () => {
    mockUser.findUnique.mockResolvedValue(null)
    mockHash.mockResolvedValue('hashed' as never)
    mockUser.create.mockRejectedValue(new Error('DB down'))

    const res = await register(req({ name: 'Alice', email: 'alice@test.com', password: 'password123' }))
    expect(res.status).toBe(500)
    expect((await res.json()).error).toBeDefined()
  })
})

describe('POST /api/auth/login — session error', () => {
  beforeEach(() => vi.clearAllMocks())

  it('returns 500 when session.save throws', async () => {
    const brokenSession = { user: undefined, save: vi.fn().mockRejectedValue(new Error('session error')), destroy: vi.fn() }
    mockGetSession.mockResolvedValue(brokenSession as any)
    mockUser.findUnique.mockResolvedValue(SAMPLE_USER as any)
    mockCompare.mockResolvedValue(true as never)

    const res = await login(req({ email: 'alice@test.com', password: 'password123' }))
    expect(res.status).toBe(500)
  })
})
