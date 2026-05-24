import Link from 'next/link'

interface Props {
  name: string
  slug: string
}

function TagBadge({ name, slug }: Props) {
  return (
    <Link
      href={`/tags/${slug}`}
      className="inline-block px-2 py-0.5 text-xs font-medium bg-blue-100 text-blue-700 rounded-full hover:bg-blue-200 transition-colors"
    >
      {name}
    </Link>
  )
}

export default TagBadge
