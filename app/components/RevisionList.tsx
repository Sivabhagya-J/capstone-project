'use client'

interface Revision {
  id: string
  createdAt: string | Date
  contentLength: number
  author: { name: string }
}

interface Props {
  revisions: Revision[]
  selectedId?: string
  onSelect?: (id: string) => void
}

function RevisionList({ revisions, selectedId, onSelect }: Props) {
  if (revisions.length === 0) {
    return <p className="text-sm text-gray-500">No revision history yet.</p>
  }

  return (
    <ul className="divide-y divide-gray-200 border border-gray-200 rounded-lg overflow-hidden">
      {revisions.map((rev, i) => (
        <li
          key={rev.id}
          onClick={() => onSelect?.(rev.id)}
          className={`flex items-center justify-between px-4 py-3 text-sm transition-colors ${
            selectedId === rev.id ? 'bg-blue-50' : 'bg-white hover:bg-gray-50'
          } ${onSelect ? 'cursor-pointer' : ''}`}
        >
          <div>
            <span className="font-medium text-gray-900">
              {i === 0 ? 'Current version' : `Version ${revisions.length - i}`}
            </span>
            <span className="text-gray-500 ml-2">by {rev.author.name}</span>
          </div>
          <div className="text-right text-gray-500">
            <div>{new Date(rev.createdAt).toLocaleString()}</div>
            <div className="text-xs text-gray-400">
              {rev.contentLength.toLocaleString()} chars
            </div>
          </div>
        </li>
      ))}
    </ul>
  )
}

export default RevisionList
