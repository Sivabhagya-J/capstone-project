import { redirect } from 'next/navigation'
import { getSession } from '@/lib/auth'
import Sidebar from '@/app/components/Sidebar'

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const session = await getSession()
  if (!session.user) redirect('/login')
  if (session.user.role !== 'admin') redirect('/articles')

  return (
    <div className="flex min-h-screen bg-gray-50">
      <Sidebar user={session.user} />
      <main className="flex-1 p-8 min-w-0">{children}</main>
    </div>
  )
}
