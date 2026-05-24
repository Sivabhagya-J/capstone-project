import Link from 'next/link'
import { prisma } from '@/lib/prisma'
import { getSession } from '@/lib/auth'
import ArticleCard from '@/app/components/ArticleCard'
import SearchBar from '@/app/components/SearchBar'

export default async function ArticlesPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string }>
}) {
  const { q } = await searchParams
  const session = await getSession()
  const canCreate = session.user!.role !== 'viewer'
  const query = q?.trim()

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  let articles: any[] = []
  let total = 0

  if (query) {
    articles = await prisma.article.findMany({
      where: {
        OR: [
          { title: { contains: query, mode: 'insensitive' } },
          { content: { contains: query, mode: 'insensitive' } },
        ],
      },
      orderBy: { updatedAt: 'desc' },
      include: {
        author: { select: { id: true, name: true } },
        tags: { include: { tag: true } },
      },
    })
    total = articles.length
  } else {
    ;[articles, total] = await Promise.all([
      prisma.article.findMany({
        orderBy: { updatedAt: 'desc' },
        include: {
          author: { select: { id: true, name: true } },
          tags: { include: { tag: true } },
        },
      }),
      prisma.article.count(),
    ])
  }

  return (
    <div className="max-w-3xl">
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Articles</h1>
          <p className="text-sm text-gray-500 mt-0.5">
            {query
              ? `${total} result${total !== 1 ? 's' : ''} for "${query}"`
              : `${total} article${total !== 1 ? 's' : ''}`}
          </p>
        </div>
        {canCreate && (
          <Link
            href="/articles/new"
            className="px-4 py-2 bg-blue-600 text-white rounded-md text-sm font-medium hover:bg-blue-700 transition-colors"
          >
            New article
          </Link>
        )}
      </div>

      <div className="mb-6">
        <SearchBar defaultValue={query ?? ''} />
      </div>

      <div className="space-y-3">
        {articles.length === 0 ? (
          <div className="text-center py-16 text-gray-500">
            <p className="text-base">
              {query ? `No articles matched "${query}".` : 'No articles yet.'}
            </p>
            {!query && canCreate && (
              <Link
                href="/articles/new"
                className="mt-2 inline-block text-sm text-blue-600 hover:underline"
              >
                Create the first article →
              </Link>
            )}
          </div>
        ) : (
          articles.map(article => (
            <ArticleCard
              key={article.id}
              id={article.id}
              title={article.title}
              slug={article.slug}
              author={article.author}
              tags={article.tags}
              updatedAt={article.updatedAt.toISOString()}
            />
          ))
        )}
      </div>
    </div>
  )
}
