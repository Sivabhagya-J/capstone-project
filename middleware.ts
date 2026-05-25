import { NextResponse } from 'next/server'
import type { NextRequest } from 'next/server'

// Pages that don't require a session
const PUBLIC_PAGES = new Set(['/login', '/register'])

// API endpoints that don't require a session
const PUBLIC_API_PREFIXES = ['/api/auth/login', '/api/auth/register']

export function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl

  // Public auth pages — always allow
  if (PUBLIC_PAGES.has(pathname)) return NextResponse.next()

  // Public API paths — allow (handler validates input)
  if (PUBLIC_API_PREFIXES.some(p => pathname.startsWith(p))) return NextResponse.next()

  // All other /api/* routes are guarded individually by requireRole()
  // which returns 401/403 — no redirect needed, just pass through
  if (pathname.startsWith('/api/')) return NextResponse.next()

  // Protected page: require the iron-session cookie to be present.
  // Actual session decryption + role checks happen in layouts/API handlers.
  if (!request.cookies.has('teamwiki-session')) {
    const dest = request.nextUrl.clone()
    dest.pathname = '/login'
    if (pathname !== '/') dest.searchParams.set('from', pathname)
    return NextResponse.redirect(dest)
  }

  return NextResponse.next()
}

export const config = {
  // Run on every path except Next.js internals and static files
  matcher: ['/((?!_next/static|_next/image|favicon\\.ico).*)'],
}
