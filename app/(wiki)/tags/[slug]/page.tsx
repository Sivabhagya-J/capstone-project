import { notFound } from 'next/navigation'
import Link from 'next/link'
import { prisma } from '@/lib/prisma'
import ArticleCard from '@/app/components/ArticleCard'

export default async function TagPage({
  params,
}: {
  params: Promise<{ slug: string }>
}) {
  const { slug } = await params

  const tag = await prisma.tag.findUnique({
    where: { slug },
    include: {
      articles: {
        include: {
          article: {
            include: {
              author: { select: { id: true, name: true } },
              tags: { include: { tag: true } },
            },
          },
        },
        orderBy: { article: { updatedAt: 'desc' } },
      },
    },
  })

  if (!tag) notFound()

  return (
    <div className="max-w-3xl">
      <div className="mb-6">
        <Link href="/articles" className="text-sm text-blue-600 hover:underline">
          ← All articles
        </Link>
        <h1 className="text-2xl font-bold text-gray-900 mt-2">
          Articles tagged{' '}
          <span className="text-blue-600">#{tag.name}</span>
        </h1>
        <p className="text-sm text-gray-500 mt-0.5">
          {tag.articles.length} article{tag.articles.length !== 1 ? 's' : ''}
        </p>
      </div>

      <div className="space-y-3">
        {tag.articles.length === 0 ? (
          <p className="text-sm text-gray-500">No articles with this tag yet.</p>
        ) : (
          tag.articles.map(({ article }) => (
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
