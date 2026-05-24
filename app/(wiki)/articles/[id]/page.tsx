import { notFound } from 'next/navigation'
import Link from 'next/link'
import { prisma } from '@/lib/prisma'
import { getSession } from '@/lib/auth'
import { renderMarkdown } from '@/lib/markdown'
import TagBadge from '@/app/components/TagBadge'
import DeleteArticleButton from '@/app/components/DeleteArticleButton'

export default async function ArticlePage({
  params,
}: {
  params: Promise<{ id: string }>
}) {
  const { id } = await params
  const session = await getSession()

  const article = await prisma.article.findUnique({
    where: { id },
    include: {
      author: { select: { id: true, name: true } },
      tags: { include: { tag: true } },
    },
  })

  if (!article) notFound()

  const isAdmin = session.user!.role === 'admin'
  const isOwner = article.authorId === session.user!.id
  const canEdit = isAdmin || isOwner
  const contentHtml = renderMarkdown(article.content)

  return (
    <article className="max-w-3xl">
      <div className="flex items-start justify-between gap-4 mb-4">
        <div>
          <h1 className="text-3xl font-bold text-gray-900 leading-tight">{article.title}</h1>
          <div className="flex items-center gap-3 text-sm text-gray-500 mt-2">
            <span>by {article.author.name}</span>
            <span aria-hidden>·</span>
            <span>Updated {new Date(article.updatedAt).toLocaleDateString()}</span>
          </div>
        </div>
        <div className="flex items-center gap-2 shrink-0 pt-1">
          <Link
            href={`/articles/${id}/revisions`}
            className="px-3 py-1.5 text-sm border border-gray-300 rounded-md hover:bg-gray-50 transition-colors"
          >
            History
          </Link>
          {canEdit && (
            <Link
              href={`/articles/${id}/edit`}
              className="px-3 py-1.5 text-sm border border-gray-300 rounded-md hover:bg-gray-50 transition-colors"
            >
              Edit
            </Link>
          )}
          {isAdmin && <DeleteArticleButton id={id} />}
        </div>
      </div>

      {article.tags.length > 0 && (
        <div className="flex flex-wrap gap-1.5 mb-6">
          {article.tags.map(({ tag }) => (
            <TagBadge key={tag.id} name={tag.name} slug={tag.slug} />
          ))}
        </div>
      )}

      <div
        className="prose-content bg-white rounded-lg border border-gray-200 p-6"
        dangerouslySetInnerHTML={{ __html: contentHtml }}
      />
    </article>
  )
}
