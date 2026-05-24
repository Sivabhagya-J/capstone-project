import Link from 'next/link'
import TagBadge from './TagBadge'

interface ArticleTag {
  tag: { id: string; name: string; slug: string }
}

interface Props {
  id: string
  title: string
  slug: string
  author: { id: string; name: string }
  tags: ArticleTag[]
  updatedAt: string
}

function ArticleCard({ id, title, author, tags, updatedAt }: Props) {
  return (
    <div className="bg-white rounded-lg border border-gray-200 p-4 hover:border-blue-300 hover:shadow-sm transition-all">
      <Link href={`/articles/${id}`} className="block">
        <h2 className="text-lg font-semibold text-gray-900 hover:text-blue-600 leading-snug">
          {title}
        </h2>
      </Link>
      <div className="flex items-center gap-3 text-sm text-gray-500 mt-1 mb-3">
        <span>by {author.name}</span>
        <span aria-hidden>·</span>
        <span>Updated {new Date(updatedAt).toLocaleDateString()}</span>
      </div>
      {tags.length > 0 && (
        <div className="flex flex-wrap gap-1">
          {tags.map(({ tag }) => (
            <TagBadge key={tag.id} name={tag.name} slug={tag.slug} />
          ))}
        </div>
      )}
    </div>
  )
}

export default ArticleCard
