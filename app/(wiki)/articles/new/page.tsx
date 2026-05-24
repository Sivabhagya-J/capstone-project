'use client'
import { useState, useEffect } from 'react'
import { useRouter } from 'next/navigation'
import MarkdownEditor from '@/app/components/MarkdownEditor'

interface Tag {
  id: string
  name: string
  slug: string
}

export default function NewArticlePage() {
  const router = useRouter()
  const [tags, setTags] = useState<Tag[]>([])
  const [loadingTags, setLoadingTags] = useState(true)

  useEffect(() => {
    fetch('/api/tags')
      .then(r => r.json())
      .then(data => setTags(data.items ?? []))
      .catch(() => {})
      .finally(() => setLoadingTags(false))
  }, [])

  async function handleSave(data: { title: string; content: string; tagIds: string[] }) {
    const res = await fetch('/api/articles', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(data),
    })
    const json = await res.json()
    if (!res.ok) throw new Error(json.error ?? 'Failed to create article')
    router.push(`/articles/${json.item.id}`)
    router.refresh()
  }

  if (loadingTags) {
    return <div className="text-sm text-gray-500">Loading…</div>
  }

  return (
    <div className="max-w-3xl">
      <h1 className="text-2xl font-bold text-gray-900 mb-6">New Article</h1>
      <MarkdownEditor
        tags={tags}
        onSave={handleSave}
        onCancel={() => router.push('/articles')}
      />
    </div>
  )
}
