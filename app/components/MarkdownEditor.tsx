'use client'
import { useState, useCallback } from 'react'

interface Tag {
  id: string
  name: string
  slug?: string
}

interface Props {
  initialTitle?: string
  initialContent?: string
  initialTagIds?: string[]
  tags: Tag[]
  onSave: (data: { title: string; content: string; tagIds: string[] }) => Promise<void>
  onCancel: () => void
}

function MarkdownEditor({
  initialTitle = '',
  initialContent = '',
  initialTagIds = [],
  tags,
  onSave,
  onCancel,
}: Props) {
  const [title, setTitle] = useState(initialTitle)
  const [content, setContent] = useState(initialContent)
  const [tagIds, setTagIds] = useState<string[]>(initialTagIds)
  const [preview, setPreview] = useState(false)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const toggleTag = useCallback((id: string) => {
    setTagIds(prev => (prev.includes(id) ? prev.filter(t => t !== id) : [...prev, id]))
  }, [])

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    if (!title.trim()) { setError('Title is required'); return }
    if (!content.trim()) { setError('Content is required'); return }
    setSaving(true)
    setError(null)
    try {
      await onSave({ title: title.trim(), content: content.trim(), tagIds })
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Save failed')
      setSaving(false)
    }
  }

  function quickHtml(md: string) {
    let r = md.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    r = r.replace(/^### (.+)$/gm, '<h3 class="text-lg font-semibold mt-4 mb-1">$1</h3>')
    r = r.replace(/^## (.+)$/gm, '<h2 class="text-xl font-semibold mt-5 mb-2">$1</h2>')
    r = r.replace(/^# (.+)$/gm, '<h1 class="text-2xl font-bold mt-6 mb-3">$1</h1>')
    r = r.replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
    r = r.replace(/\*([^*\n]+)\*/g, '<em>$1</em>')
    r = r.replace(/`([^`]+)`/g, '<code class="bg-gray-100 px-1 rounded text-sm font-mono">$1</code>')
    r = r.replace(/^[-*] (.+)$/gm, '<li class="ml-5 list-disc">$1</li>')
    r = r.replace(/^(?!<[h1-6li])(.+)$/gm, '<p class="my-2">$1</p>')
    return r
  }

  return (
    <form onSubmit={handleSubmit} className="flex flex-col gap-5">
      {error && (
        <div className="px-4 py-3 bg-red-50 border border-red-200 rounded-md text-red-700 text-sm">
          {error}
        </div>
      )}

      <div>
        <label className="block text-sm font-medium text-gray-700 mb-1">Title</label>
        <input
          type="text"
          value={title}
          onChange={e => setTitle(e.target.value)}
          placeholder="Article title"
          disabled={saving}
          className="w-full px-3 py-2 border border-gray-300 rounded-md text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 disabled:bg-gray-50"
        />
      </div>

      {tags.length > 0 && (
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-2">Tags</label>
          <div className="flex flex-wrap gap-2">
            {tags.map(tag => (
              <button
                key={tag.id}
                type="button"
                onClick={() => toggleTag(tag.id)}
                disabled={saving}
                className={`px-3 py-1 rounded-full text-xs font-medium border transition-colors ${
                  tagIds.includes(tag.id)
                    ? 'bg-blue-600 text-white border-blue-600'
                    : 'bg-white text-gray-600 border-gray-300 hover:border-blue-400'
                }`}
              >
                {tag.name}
              </button>
            ))}
          </div>
        </div>
      )}

      <div>
        <div className="flex items-center justify-between mb-1">
          <label className="block text-sm font-medium text-gray-700">
            Content <span className="font-normal text-gray-400">(Markdown)</span>
          </label>
          <button
            type="button"
            onClick={() => setPreview(p => !p)}
            className="text-xs font-medium text-blue-600 hover:text-blue-800"
          >
            {preview ? '← Edit' : 'Preview →'}
          </button>
        </div>
        {preview ? (
          <div
            className="prose-content min-h-[300px] p-5 border border-gray-300 rounded-md bg-white"
            dangerouslySetInnerHTML={{ __html: quickHtml(content) }}
          />
        ) : (
          <textarea
            value={content}
            onChange={e => setContent(e.target.value)}
            placeholder="Write in Markdown…"
            rows={18}
            disabled={saving}
            className="w-full px-3 py-2 border border-gray-300 rounded-md text-sm font-mono leading-relaxed focus:outline-none focus:ring-2 focus:ring-blue-500 resize-y disabled:bg-gray-50"
          />
        )}
      </div>

      <div className="flex gap-3 pt-1">
        <button
          type="submit"
          disabled={saving}
          className="px-5 py-2 bg-blue-600 text-white rounded-md text-sm font-medium hover:bg-blue-700 disabled:opacity-50 transition-colors"
        >
          {saving ? 'Saving…' : 'Save article'}
        </button>
        <button
          type="button"
          onClick={onCancel}
          disabled={saving}
          className="px-5 py-2 bg-white text-gray-700 border border-gray-300 rounded-md text-sm font-medium hover:bg-gray-50 disabled:opacity-50 transition-colors"
        >
          Cancel
        </button>
      </div>
    </form>
  )
}

export default MarkdownEditor
