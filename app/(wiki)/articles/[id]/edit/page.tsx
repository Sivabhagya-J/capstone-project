'use client'
import { use, useState, useEffect } from 'react'
import { useRouter } from 'next/navigation'
import MarkdownEditor from '@/app/components/MarkdownEditor'

interface Tag {
  id: string
  name: string
  slug: string
}

interface Article {
  id: string
  title: string
  content: string
  tags: Array<{ tag: Tag }>
}

export default function EditArticlePage({
  params,
}: {
  params: Promise<{ id: string }>
}) {
  const { id } = use(params)
  const router = useRouter()
  const [article, setArticle] = useState<Article | null>(null)
  const [allTags, setAllTags] = useState<Tag[]>([])
  const [loading, setLoading] = useState(true)
  const [fetchError, setFetchError] = useState<string | null>(null)

  useEffect(() => {
    Promise.all([
      fetch(`/api/articles/${id}`).then(r => r.json()),
      fetch('/api/tags').then(r => r.json()),
    ])
      .then(([articleData, tagsData]) => {
        if (articleData.error) { setFetchError(articleData.error); return }
        setArticle(articleData.item)
        setAllTags(tagsData.items ?? [])
      })
      .catch(() => setFetchError('Failed to load article'))
      .finally(() => setLoading(false))
  }, [id])

  async function handleSave(data: { title: string; content: string; tagIds: string[] }) {
    const res = await fetch(`/api/articles/${id}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(data),
    })
    const json = await res.json()
    if (!res.ok) throw new Error(json.error ?? 'Failed to update article')
    router.push(`/articles/${id}`)
    router.refresh()
  }

  if (loading) return <div className="text-sm text-gray-500">Loading…</div>
  if (fetchError) return <div className="text-red-600 text-sm">{fetchError}</div>
  if (!article) return null

  return (
    <div className="max-w-3xl">
      <h1 className="text-2xl font-bold text-gray-900 mb-6">Edit Article</h1>
      <MarkdownEditor
        initialTitle={article.title}
        initialContent={article.content}
        initialTagIds={article.tags.map(t => t.tag.id)}
        tags={allTags}
        onSave={handleSave}
        onCancel={() => router.push(`/articles/${id}`)}
      />
    </div>
  )
}
