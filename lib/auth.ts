import { getIronSession } from 'iron-session'
import { cookies } from 'next/headers'
import { NextResponse } from 'next/server'

export type Role = 'viewer' | 'editor' | 'admin'

export interface SessionUser {
  id: string
  name: string
  email: string
  role: Role
}

export interface SessionData {
  user?: SessionUser
}

if (process.env.NODE_ENV === 'production' && !process.env.NEXTAUTH_SECRET) {
  throw new Error('NEXTAUTH_SECRET environment variable must be set in production')
}

const SESSION_OPTIONS = {
  password: process.env.NEXTAUTH_SECRET ?? 'dev-secret-must-be-at-least-32-chars!!',
  cookieName: 'teamwiki-session',
  cookieOptions: {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax' as const,
  },
}

export async function getSession() {
  return getIronSession<SessionData>(await cookies(), SESSION_OPTIONS)
}

const ROLE_LEVELS: Record<Role, number> = { viewer: 0, editor: 1, admin: 2 }

export async function requireRole(minimum: Role): Promise<NextResponse | null> {
  const session = await getSession()
  if (!session.user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }
  if (ROLE_LEVELS[session.user.role] < ROLE_LEVELS[minimum]) {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
  }
  return null
}
