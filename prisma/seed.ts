import { PrismaClient, Role } from '@prisma/client'
import bcrypt from 'bcryptjs'

const prisma = new PrismaClient()

const ARTICLES: Array<{
  title: string
  slug: string
  content: string
  authorKey: 'alice' | 'bob'
  tagSlugs: string[]
}> = [
  {
    title: 'Getting Started with TeamWiki',
    slug: 'getting-started-with-teamwiki',
    authorKey: 'alice',
    tagSlugs: ['engineering'],
    content: `# Getting Started with TeamWiki

Welcome to TeamWiki — your team's internal knowledge base.

## Creating Your First Article

Click **New Article** in the sidebar and start writing in Markdown. The editor shows a live preview on the right so you can see how the article will look as you type.

## Searching

Use the search bar at the top of the article list to search by keyword. Search covers both the title and the body of every article.

## Tags

Attach tags when creating or editing an article. Tags appear in the sidebar so the team can browse by topic. Admins and editors can create new tags.

## Revision History

Every time an article is saved, a revision is recorded. Open any article and click **History** to see who changed what and when. Click a revision to read the full content at that point in time.`,
  },
  {
    title: 'Our Deployment Process',
    slug: 'our-deployment-process',
    authorKey: 'alice',
    tagSlugs: ['devops', 'engineering'],
    content: `# Deployment Process

This document outlines our standard deployment workflow from a merged PR to production.

## Environments

| Environment | URL | Purpose |
|---|---|---|
| Development | localhost:3000 | Local iteration |
| Staging | staging.internal | QA and pre-release testing |
| Production | app.internal | Live |

## Steps

1. Merge PR to \`main\` — CI runs automatically (lint → test → build → audit)
2. On green build, the pipeline deploys to **staging** automatically
3. QA sign-off on staging (manual)
4. Promote to **production** via the deploy button in CI — no direct pushes to prod

## Rollback

\`\`\`bash
git revert <bad-commit-sha>
git push origin main
# CI deploys the revert automatically
\`\`\`

## Hotfixes

Branch from the production tag, not \`main\`. Merge back to both \`main\` and the hotfix branch.`,
  },
  {
    title: 'Frontend Component Guidelines',
    slug: 'frontend-component-guidelines',
    authorKey: 'bob',
    tagSlugs: ['frontend', 'engineering'],
    content: `# Frontend Component Guidelines

Standards for building React components in this codebase.

## File Structure

Every component file must follow this order — no exceptions:

\`\`\`tsx
// 1. Imports
import { useState } from 'react'

// 2. Props interface (inline, not exported unless shared)
interface Props {
  label: string
  onClick: () => void
}

// 3. Named function body (not arrow function at module scope)
function Button({ label, onClick }: Props) {
  return <button onClick={onClick}>{label}</button>
}

// 4. Default export at the bottom
export default Button
\`\`\`

## Naming

- Component files: PascalCase (e.g. \`ArticleCard.tsx\`)
- Page files: always \`page.tsx\`
- Test files: \`[ComponentName].test.tsx\` in \`__tests__/components/\`

## State

Prefer local state (\`useState\`). Lift state only when two siblings share it. Avoid prop-drilling beyond two levels — use composition instead.

## Server vs Client

Default to Server Components. Add \`'use client'\` only when you need browser APIs, event handlers, or \`useState\`/\`useEffect\`.`,
  },
  {
    title: 'Setting Up Your Local Dev Environment',
    slug: 'setting-up-local-dev-environment',
    authorKey: 'bob',
    tagSlugs: ['devops'],
    content: `# Local Dev Environment Setup

## Prerequisites

- Node.js 18 or later
- PostgreSQL 14 or later (running locally)
- Git

## Steps

\`\`\`bash
# 1. Clone and enter the project
git clone <repo-url>
cd teamwiki

# 2. Set up environment variables
cp .env.example .env
# Edit .env — update DATABASE_URL with your local PostgreSQL credentials

# 3. Install dependencies
npm install

# 4. Set up the database
npx prisma migrate dev --name init
npx prisma db seed

# 5. Start the dev server
npm run dev
\`\`\`

## Verify

Open [http://localhost:3000](http://localhost:3000). You should see the login page.

Seed credentials:
- Admin: \`alice@teamwiki.dev\` / \`password123\`
- Editor: \`bob@teamwiki.dev\` / \`password123\`
- Viewer: \`carol@teamwiki.dev\` / \`password123\`

## Common Issues

**Migration fails with "connection refused"** — PostgreSQL is not running. Start it with \`pg_ctl start\` or via your system service manager.

**"role does not exist"** — update \`DATABASE_URL\` in \`.env\` to match your local PostgreSQL user.`,
  },
  {
    title: 'Code Review Best Practices',
    slug: 'code-review-best-practices',
    authorKey: 'alice',
    tagSlugs: ['engineering'],
    content: `# Code Review Best Practices

## As a Reviewer

- **Review within 24 hours** of being assigned — respect the author's flow
- **Be specific**: reference file names and line numbers, not just vague comments
- **Distinguish blockers from suggestions**: prefix non-blocking notes with "nit:" or "optional:"
- **Approve when ready** — don't hold approval over minor style preferences
- Test the change locally if the PR touches critical paths

## As an Author

- **Keep PRs small** — under 400 lines changed where possible; large PRs get shallow reviews
- **Write a clear description**: what changed, why, and how to test it
- **Link to the ticket** in the PR description
- **Respond to all comments** before requesting re-review
- Don't merge with unresolved blocking comments

## Merge Criteria

- [ ] At least one approval from a team member
- [ ] CI pipeline green (lint, type-check, tests, build, audit)
- [ ] No unresolved blocking comments
- [ ] PR description includes a test plan`,
  },
]

async function main() {
  const hash = await bcrypt.hash('password123', 12)

  const alice = await prisma.user.upsert({
    where: { email: 'alice@teamwiki.dev' },
    update: {},
    create: { name: 'Alice Chen', email: 'alice@teamwiki.dev', password: hash, role: Role.admin },
  })

  const bob = await prisma.user.upsert({
    where: { email: 'bob@teamwiki.dev' },
    update: {},
    create: { name: 'Bob Santos', email: 'bob@teamwiki.dev', password: hash, role: Role.editor },
  })

  await prisma.user.upsert({
    where: { email: 'carol@teamwiki.dev' },
    update: {},
    create: { name: 'Carol Kim', email: 'carol@teamwiki.dev', password: hash, role: Role.viewer },
  })

  const authors = { alice, bob }

  const tagEngineering = await prisma.tag.upsert({
    where: { slug: 'engineering' },
    update: {},
    create: { name: 'Engineering', slug: 'engineering' },
  })
  const tagDevOps = await prisma.tag.upsert({
    where: { slug: 'devops' },
    update: {},
    create: { name: 'DevOps', slug: 'devops' },
  })
  const tagFrontend = await prisma.tag.upsert({
    where: { slug: 'frontend' },
    update: {},
    create: { name: 'Frontend', slug: 'frontend' },
  })

  const tagMap: Record<string, string> = {
    engineering: tagEngineering.id,
    devops: tagDevOps.id,
    frontend: tagFrontend.id,
  }

  for (const a of ARTICLES) {
    const authorId = authors[a.authorKey].id

    const article = await prisma.article.upsert({
      where: { slug: a.slug },
      update: {},
      create: {
        title: a.title,
        slug: a.slug,
        content: a.content,
        authorId,
        tags: {
          create: a.tagSlugs.map((s) => ({ tagId: tagMap[s] })),
        },
      },
    })

    const existing = await prisma.revision.count({ where: { articleId: article.id } })
    if (existing === 0) {
      await prisma.revision.create({
        data: { content: a.content, articleId: article.id, authorId },
      })
    }
  }

  console.log('Seeded: 3 users · 3 tags · 5 articles · 5 revisions')
  console.log()
  console.log('Login credentials (all passwords: password123):')
  console.log('  admin  → alice@teamwiki.dev')
  console.log('  editor → bob@teamwiki.dev')
  console.log('  viewer → carol@teamwiki.dev')
}

main()
  .then(() => prisma.$disconnect())
  .catch(async (e) => {
    console.error(e)
    await prisma.$disconnect()
    process.exit(1)
  })
