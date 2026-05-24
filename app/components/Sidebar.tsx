'use client'
import Link from 'next/link'
import { usePathname, useRouter } from 'next/navigation'

interface Props {
  user: { name: string; email: string; role: string }
}

const ROLE_LEVEL: Record<string, number> = { viewer: 0, editor: 1, admin: 2 }

const NAV = [
  { href: '/articles', label: 'Articles', minRole: 'viewer' },
  { href: '/articles/new', label: 'New Article', minRole: 'editor' },
  { href: '/admin/users', label: 'User Management', minRole: 'admin' },
]

function Sidebar({ user }: Props) {
  const pathname = usePathname()
  const router = useRouter()

  async function handleLogout() {
    await fetch('/api/auth/logout', { method: 'POST' })
    router.push('/login')
    router.refresh()
  }

  return (
    <aside className="w-56 shrink-0 min-h-screen bg-white border-r border-gray-200 flex flex-col">
      <div className="px-4 py-5 border-b border-gray-200">
        <Link href="/articles" className="text-xl font-bold text-blue-600 tracking-tight">
          TeamWiki
        </Link>
      </div>

      <nav className="flex-1 p-3 space-y-0.5">
        {NAV.map(({ href, label, minRole }) => {
          if (ROLE_LEVEL[user.role] < ROLE_LEVEL[minRole]) return null
          const active =
            pathname === href ||
            (href !== '/articles' && pathname.startsWith(href))
          return (
            <Link
              key={href}
              href={href}
              className={`flex items-center px-3 py-2 rounded-md text-sm font-medium transition-colors ${
                active
                  ? 'bg-blue-50 text-blue-700'
                  : 'text-gray-600 hover:bg-gray-100 hover:text-gray-900'
              }`}
            >
              {label}
            </Link>
          )
        })}
      </nav>

      <div className="px-4 py-4 border-t border-gray-200">
        <p className="text-sm font-medium text-gray-900 truncate">{user.name}</p>
        <p className="text-xs text-gray-500 capitalize mb-3">{user.role}</p>
        <button
          onClick={handleLogout}
          className="text-sm text-red-600 hover:text-red-800 transition-colors"
        >
          Sign out
        </button>
      </div>
    </aside>
  )
}

export default Sidebar
