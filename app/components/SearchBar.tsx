'use client'
import { useRouter, usePathname } from 'next/navigation'
import { useTransition } from 'react'

interface Props {
  defaultValue?: string
}

function SearchBar({ defaultValue = '' }: Props) {
  const router = useRouter()
  const pathname = usePathname()
  const [isPending, startTransition] = useTransition()

  function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const q = (e.currentTarget.elements.namedItem('q') as HTMLInputElement).value.trim()
    startTransition(() => {
      if (q) {
        router.push(`${pathname}?q=${encodeURIComponent(q)}`)
      } else {
        router.push(pathname)
      }
    })
  }

  return (
    <form onSubmit={handleSubmit} className="flex gap-2">
      <input
        name="q"
        type="search"
        defaultValue={defaultValue}
        placeholder="Search articles…"
        className="flex-1 px-3 py-2 border border-gray-300 rounded-md text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent"
      />
      <button
        type="submit"
        disabled={isPending}
        className="px-4 py-2 bg-blue-600 text-white rounded-md text-sm font-medium hover:bg-blue-700 disabled:opacity-50 transition-colors"
      >
        {isPending ? 'Searching…' : 'Search'}
      </button>
    </form>
  )
}

export default SearchBar
