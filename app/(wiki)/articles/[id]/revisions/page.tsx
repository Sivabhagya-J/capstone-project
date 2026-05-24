import { notFound } from 'next/navigation'
import Link from 'next/link'
import { prisma } from '@/lib/prisma'
import RevisionList from '@/app/components/RevisionList'

export default async function RevisionsPage({
  params,
}: {
  params: Promise<{ id: string }>
}) {
  const { id } = await params

  const article = await prisma.article.findUnique({
    where: { id },
    select: { id: true, title: true },
  })
  if (!article) notFound()

  const revisions = await prisma.revision.findMany({
    where: { articleId: id },
    orderBy: { createdAt: 'desc' },
    include: { author: { select: { name: true } } },
  })

  const summaries = revisions.map(({ content, ...rest }) => ({
    ...rest,
    contentLength: content.length,
  }))

  return (
    <div className="max-w-3xl">
      <div className="mb-6">
        <Link href={`/articles/${id}`} className="text-sm text-blue-600 hover:underline">
          ← {article.title}
        </Link>
        <h1 className="text-2xl font-bold text-gray-900 mt-2">Revision History</h1>
        <p className="text-sm text-gray-500 mt-0.5">
          {summaries.length} revision{summaries.length !== 1 ? 's' : ''}
        </p>
      </div>
      <RevisionList revisions={summaries} />
    </div>
  )
}
