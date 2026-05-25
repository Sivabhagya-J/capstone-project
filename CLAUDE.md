# CLAUDE.md — TeamWiki (my-capstone)

> This file covers TeamWiki-specific guidance only. Cross-cutting patterns (error handling, structured logging, graceful shutdown, JWT/bcrypt, API response shapes, TypeScript strict mode, naming conventions) are documented in the root `CLAUDE.md` one level up. Read that file first.

---

## 1. Project Description

TeamWiki is an internal knowledge-base tool for small engineering teams. Authenticated users create, edit, tag, and search Markdown articles. A revision history gives teams an audit trail of every edit. Access is role-gated: admins manage users, editors author content, viewers read.

This is a capstone project — the goal is a clean, working implementation, not production scale. Scope is intentionally narrow (see Section 5).

---

## 2. Architecture Overview

### Folder structure

```
my-capstone/
├── app/
│   ├── (auth)/
│   │   ├── login/
│   │   │   └── page.tsx
│   │   └── layout.tsx
│   ├── (wiki)/
│   │   ├── articles/
│   │   │   ├── page.tsx                  # article list + search bar
│   │   │   ├── new/
│   │   │   │   └── page.tsx              # markdown editor (new)
│   │   │   └── [id]/
│   │   │       ├── page.tsx              # article detail
│   │   │       ├── edit/
│   │   │       │   └── page.tsx          # markdown editor (edit)
│   │   │       └── revisions/
│   │   │           └── page.tsx          # revision history viewer
│   │   ├── tags/
│   │   │   └── [slug]/
│   │   │       └── page.tsx              # articles filtered by tag
│   │   └── layout.tsx                    # sidebar nav wrapper
│   ├── admin/
│   │   ├── users/
│   │   │   └── page.tsx
│   │   └── layout.tsx                    # admin role guard
│   ├── api/
│   │   ├── articles/
│   │   │   ├── route.ts                  # GET (list), POST (create)
│   │   │   └── [id]/
│   │   │       ├── route.ts              # GET, PUT, DELETE
│   │   │       └── revisions/
│   │   │           └── route.ts          # GET revision list
│   │   ├── search/
│   │   │   └── route.ts                  # GET ?q=
│   │   ├── tags/
│   │   │   ├── route.ts                  # GET, POST
│   │   │   └── [id]/
│   │   │       └── route.ts              # PUT, DELETE
│   │   ├── import/
│   │   │   └── route.ts              # POST — admin MCP bulk import (idempotent)
│   │   ├── admin/
│   │   │   └── users/
│   │   │       ├── route.ts          # GET user list
│   │   │       └── [id]/
│   │   │           └── route.ts      # PATCH role
│   │   └── auth/
│   │       ├── login/
│   │       │   └── route.ts
│   │       ├── register/
│   │       │   └── route.ts
│   │       ├── logout/
│   │       │   └── route.ts
│   │       └── me/
│   │           └── route.ts
│   ├── components/
│   │   ├── ArticleCard.tsx
│   │   ├── MarkdownEditor.tsx
│   │   ├── MarkdownPreview.tsx
│   │   ├── SearchBar.tsx
│   │   ├── Sidebar.tsx
│   │   ├── TagBadge.tsx
│   │   └── RevisionList.tsx
│   ├── globals.css
│   ├── layout.tsx                        # root layout
│   └── page.tsx                          # redirect → /articles
├── lib/
│   ├── prisma.ts                         # singleton PrismaClient (global cache)
│   ├── auth.ts                           # getSession(), requireRole()
│   ├── markdown.ts                       # server-side Markdown → HTML (XSS-safe)
│   ├── validators.ts                     # Zod schemas for all input bodies
│   └── rateLimit.ts                      # sliding-window rate limiter (in-process Map)
├── prisma/
│   ├── schema.prisma
│   ├── migrations/
│   └── seed.ts
├── __tests__/
│   ├── api/
│   │   ├── articles.test.ts
│   │   ├── auth.test.ts
│   │   ├── admin.test.ts
│   │   ├── import.test.ts
│   │   ├── search.test.ts
│   │   └── tags.test.ts
│   ├── components/
│   │   ├── MarkdownEditor.test.tsx
│   │   └── SearchBar.test.tsx
│   ├── lib/
│   │   ├── auth.test.ts
│   │   └── markdown.test.ts
│   └── e2e/
│       ├── login.spec.ts
│       ├── create-article.spec.ts
│       └── search.spec.ts
├── docs/
│   ├── API.md                            # full endpoint reference
│   ├── SPEC.md                           # formal specification
│   ├── SECURITY-AUDIT.md                 # audit findings (9 items, 6 fixed)
│   └── import-samples/                   # demo .md files for MCP import
├── .claude/
│   └── commands/
│       ├── add-feature.md                # /add-feature <resource> [parent]
│       ├── deploy-check.md               # /deploy-check
│       └── security-scan.md              # /security-scan
├── .github/
│   └── workflows/
│       └── ci.yml                        # test → build, security (parallel)
├── .env                                  # local only, git-ignored
├── .env.example
├── next.config.ts                        # 6 security headers (CSP, HSTS, …)
├── tsconfig.json
├── vitest.config.ts                      # coverage thresholds ≥80%
└── package.json
```

### How the layers connect

```
Browser
  └── Next.js App Router (RSC + Client Components)
        ├── Server Components  → call lib/prisma.ts directly (no HTTP hop)
        ├── Client Components  → call /api/* routes via fetch
        └── /api/* route handlers
              └── lib/prisma.ts → PrismaClient → PostgreSQL
```

Server components (article detail, revision list, tag pages) fetch directly through Prisma. Client components that mutate state (editor save, tag assign) call the API routes and then invoke `router.refresh()` to revalidate the server component tree.

`lib/auth.ts` provides `getSession()` (reads the session cookie) and `requireRole(role)` (returns a 401/403 `NextResponse` if the caller's role is insufficient). Both API routes and server components use these helpers.

### Data relationships

```
User ──── Article (author)
             ├── ArticleTag (join table) ── Tag
             └── Revision (full snapshot per save, authorId → User)
```

Every `PUT /api/articles/:id` call writes a new `Revision` row before updating the `Article` row. Revisions store `content` (the full Markdown body) and `authorId`. There is no diff — see Section 6.

---

## 3. Coding Conventions

The root CLAUDE.md governs TypeScript strict mode, naming style, and the API response shape table. The rules below are TeamWiki-specific extensions.

### File naming

| Artifact | Convention | Example |
|---|---|---|
| React components | PascalCase `.tsx` | `MarkdownEditor.tsx` |
| Page files | always `page.tsx` | `app/articles/[id]/page.tsx` |
| API route files | always `route.ts` | `app/api/articles/route.ts` |
| Lib / utility modules | camelCase `.ts` | `lib/auth.ts`, `lib/markdown.ts` |
| Test files | `[subject].test.ts(x)` | `articles.test.ts` |
| E2E specs | `[flow].spec.ts` | `create-article.spec.ts` |

### Component structure

Every component file follows this order — no exceptions:

```typescript
// 1. Imports
import { useState } from 'react'

// 2. Props interface (inline, not exported unless shared)
interface Props {
  articleId: string
  initialContent: string
  onSave: (content: string) => Promise<void>
}

// 3. Component body (named function, not arrow function at module scope)
function MarkdownEditor({ articleId, initialContent, onSave }: Props) {
  // ...
}

// 4. Default export at the bottom
export default MarkdownEditor
```

Named exports are reserved for shared types and utility functions; page and component files use default exports.

### API route structure

Each route handler in `app/api/` follows this pattern:

```typescript
import { NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { requireRole } from '@/lib/auth'

export async function POST(req: Request) {
  // 1. Auth / role check first — bail early
  const authError = await requireRole('editor')
  if (authError) return authError

  // 2. Parse and validate input
  const { title, content, tagIds } = await req.json()
  if (!title?.trim() || !content?.trim()) {
    return NextResponse.json({ error: 'title and content are required' }, { status: 400 })
  }

  // 3. Database operation — wrap in try/catch
  try {
    const article = await prisma.article.create({ /* ... */ })
    return NextResponse.json({ item: article }, { status: 201 })
  } catch (err) {
    console.error('POST /api/articles', err)
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
}
```

The root CLAUDE.md defines the API response shape table (`{ item }`, `{ items, total }`, `{ error }`). Use it — do not deviate.

### Prisma query patterns

- Always use the singleton from `lib/prisma.ts` — never instantiate `PrismaClient` directly in a route file.
- Prefer `include` over separate queries for related data:
  ```typescript
  prisma.article.findUnique({
    where: { id },
    include: {
      tags: { include: { tag: true } },
      author: { select: { id: true, name: true } }
    }
  })
  ```
- Never `select` the `password` field on `User`. Use `{ select: { id: true, name: true, role: true } }` in every `User` projection.
- Wrap multi-step operations (create article + create revision) in `prisma.$transaction([...])`.

### `lib/auth.ts` contract

```typescript
// Returns the authenticated User or null
export async function getSession(): Promise<SessionUser | null>

// Returns a 401/403 NextResponse if the caller lacks the required role, else null
export async function requireRole(minimum: Role): Promise<NextResponse | null>

type Role = 'viewer' | 'editor' | 'admin'
type SessionUser = { id: string; name: string; role: Role }
```

---

## 4. Testing Strategy

The root CLAUDE.md defines the test framework (Vitest + Supertest + RTL), file location conventions, and isolation requirements. The below covers TeamWiki-specific scope decisions.

### Unit tests (`__tests__/lib/`)

Cover pure functions only:
- `lib/markdown.ts` — sanitization, heading extraction, slug generation
- `lib/auth.ts` — role comparison helpers, session parsing (mock the cookie store)

### Integration tests (`__tests__/api/`)

Each file covers one API resource. Use `TEST_DATABASE_URL` pointing to a dedicated test PostgreSQL database. Run `prisma migrate deploy` against it in CI before the suite.

Call exported route handlers directly with a mocked `Request` object (no HTTP server needed in Next.js route handler tests). Required coverage per resource:
- Happy path (201/200)
- Missing required fields (400)
- Unauthenticated (401)
- Insufficient role (403)
- Not found (404)

### Component tests (`__tests__/components/`)

Use `happy-dom` environment via `vitest.config.ts` `environmentMatchGlobs`. Test user-visible behaviour, not implementation:
- `SearchBar` — typing triggers `onSearch` callback with the entered value
- `MarkdownEditor` — live preview updates as content changes; save button calls `onSave`

Do not test Next.js routing or server components with RTL — those are covered by E2E.

### E2E tests (`__tests__/e2e/`)

Use Playwright. Three mandatory flows:
1. `login.spec.ts` — valid credentials succeed; wrong password shows error message
2. `create-article.spec.ts` — editor logs in, creates article with tags, article appears in list
3. `search.spec.ts` — article created, searching its title returns it in results

E2E tests run against a locally-started dev server (`next dev`) pointed at the test database. The `playwright.config.ts` `webServer` block handles startup.

### Vitest config

```typescript
// vitest.config.ts — environmentMatchGlobs
[
  ['__tests__/components/**/*.test.tsx', 'happy-dom'],
  ['__tests__/api/**/*.test.ts', 'node'],
  ['__tests__/lib/**/*.test.ts', 'node'],
]
```

---

## 5. Scope Boundaries

The following are explicitly out of scope. Do not implement them, do not leave TODO stubs for them, and do not design data models to accommodate them.

- **Real-time collaborative editing** — no WebSockets, no operational transforms, no presence indicators
- **File or image uploads** — articles contain Markdown text only; no attachment storage
- **Comments or discussion threads** — no `Comment` model, no reply UI
- **Public-facing pages** — every route requires authentication; there is no anonymous read access
- **Email notifications** — no email on article publish, mention, or invite
- **Mobile app** — responsive Tailwind layout is fine; no React Native, no PWA manifest
- **AI-generated content** — no LLM calls, no autocomplete, no summarization
- **OAuth / external auth providers (Phase 1)** — username + password only
- **External search engines** — PostgreSQL full-text only; no Elasticsearch, Meilisearch, or Typesense

When a new feature is requested, check this list first. If it appears above, decline and note it is out of scope for the capstone.

---

## 6. Key Technical Decisions

### PostgreSQL full-text search over an external engine

PostgreSQL's `tsvector`/`tsquery` is sufficient for a team-sized corpus. It avoids an extra infrastructure dependency and is accessible via Prisma's `$queryRaw` with parameterised input to prevent SQL injection. The schema adds:

```sql
-- In a Prisma migration (raw SQL)
ALTER TABLE "Article"
  ADD COLUMN "searchVector" tsvector
  GENERATED ALWAYS AS (
    to_tsvector('english', coalesce(title, '') || ' ' || coalesce(content, ''))
  ) STORED;

CREATE INDEX articles_search_idx ON "Article" USING GIN ("searchVector");
```

### Revision storage: full snapshots

Each `Revision` row stores the complete `content` string, not a diff. Rationale: simpler to implement, simpler to render (no diff engine), and the corpus is small. The revision list endpoint returns `id`, `createdAt`, `author.name`, and content length — not the full body — to keep payloads small. Full content is fetched only when a specific revision is selected.

```prisma
model Revision {
  id        String   @id @default(cuid())
  content   String
  createdAt DateTime @default(now())
  articleId String
  authorId  String
  article   Article  @relation(fields: [articleId], references: [id], onDelete: Cascade)
  author    User     @relation(fields: [authorId], references: [id])
}
```

### Role-based permission model

Three additive roles:

| Role | Permissions |
|---|---|
| `viewer` | Read all articles, search, browse tags and revision history |
| `editor` | viewer + create articles, edit own articles, manage own tags |
| `admin` | editor + edit/delete any article, manage users, assign roles |

Role is stored on `User`, defaults to `'viewer'` on registration, and can only be changed by an `admin`. `requireRole` in `lib/auth.ts` compares roles in the order `viewer < editor < admin`.

---

## 7. Development Commands

All commands run from inside `my-capstone/`.

### First-time setup

```bash
cp .env.example .env
# Edit .env — set the three required variables below
npm install
npx prisma migrate dev --name init
npx prisma db seed
```

Required `.env` variables:

```
DATABASE_URL=postgresql://postgres:password@localhost:5432/teamwiki_dev
TEST_DATABASE_URL=postgresql://postgres:password@localhost:5432/teamwiki_test
NEXTAUTH_SECRET=<any-long-random-string>
```

`NEXTAUTH_SECRET` signs session cookies — same role as `JWT_SECRET` in module-5.

### Running locally

```bash
npm run dev          # Next.js dev server on port 3000
```

### Database

```bash
npx prisma migrate dev --name <migration_name>   # create and apply a new migration
npx prisma migrate deploy                        # apply pending migrations (CI / production)
npx prisma migrate reset                         # drop, recreate, and seed (dev only)
npx prisma studio                                # GUI browser for the database
npx prisma db seed                               # run prisma/seed.ts
```

### Testing

```bash
npm test               # vitest run (unit + integration, single pass)
npm run test:watch     # vitest watch mode
npm run test:e2e       # playwright (requires dev server on port 3000)
npx tsc --noEmit       # type-check without building
npm run lint           # eslint
```

### Build

```bash
npm run build          # next build (production bundle)
npm run start          # next start (serves production build, port 3000)
```

GitHub Actions CI order: `tsc --noEmit` → `eslint` → `vitest run` → `next build` → `npm audit --audit-level=high` → deploy.

CI configuration: `.github/workflows/ci.yml` — three jobs: `test` (lint + type-check + coverage), `build` (needs test), `security` (npm audit, runs independently).

---

## 8. Security Patterns

These are enforced throughout the codebase. Do not regress them when adding features.

### Rate limiting

`lib/rateLimit.ts` exports `checkRateLimit(key, limit, windowMs): boolean`. Call it before any auth logic in auth-adjacent routes:

```typescript
const ip = req.headers.get('x-forwarded-for')?.split(',')[0].trim() ?? 'unknown'
if (!checkRateLimit(`login:${ip}`, 10, 60_000)) {
  return NextResponse.json({ error: 'Too many login attempts...' }, { status: 429 })
}
```

Current limits: login 10/min, register 5/10min. The Map is per-process — replace with Redis for multi-instance deployments.

### XSS prevention in Markdown

`lib/markdown.ts` `renderMarkdown()` whitelists link protocols. Only `http://`, `https://`, `/`, and `#` are rendered as `<a>` tags. All other schemes (`javascript:`, `data:`, etc.) are stripped to plain text. Double quotes in hrefs are entity-encoded to `&quot;`.

```typescript
// The safe pattern — do not simplify:
r = r.replace(/\[([^\]]+)\]\(([^)]+)\)/g, (_, text, href) => {
  const h = href.trim()
  const safe = /^https?:\/\//i.test(h) || /^[/#]/.test(h)
  if (!safe) return text
  return `<a href="${h.replace(/"/g, '&quot;')}">${text}</a>`
})
```

### Production secret guard

`lib/auth.ts` throws at module load time in production if `NEXTAUTH_SECRET` is absent. This makes misconfiguration immediately visible rather than silently falling back to a known-value secret.

### Session cookie options

`httpOnly: true`, `secure: true` in production, `sameSite: 'lax'`. Do not loosen these.

### Security headers

`next.config.ts` sets all six headers for every route:

| Header | Value |
|---|---|
| `X-Frame-Options` | `DENY` |
| `X-Content-Type-Options` | `nosniff` |
| `Referrer-Policy` | `strict-origin-when-cross-origin` |
| `Content-Security-Policy` | `default-src 'self'; …` |
| `Strict-Transport-Security` | `max-age=31536000; includeSubDomains` |
| `Permissions-Policy` | `camera=(), microphone=(), geolocation=(), payment=()` |

### Open redirect

After login, `?from=` is validated: must start with `/` and must not start with `//`. Falls back to `/articles`.

### Password and role field safety

- `password` is never selected in Prisma queries that feed API responses.
- `role` is never accepted from request bodies except `PATCH /api/admin/users/[id]`, where it is validated against the `Role` enum.

Full audit record: `docs/SECURITY-AUDIT.md`.

---

## 9. Claude Code Slash Commands

Three project-specific commands live in `.claude/commands/`. Invoke with `/command-name` in Claude Code.

### `/deploy-check`

Runs a 13-step pre-deployment checklist: npm install, Prisma generate + migrate status, TypeScript, lint, test coverage (80% thresholds), next build, npm audit, secret scan, env var documentation, security headers, API auth coverage, debug artifacts, demo credentials gate.

### `/security-scan`

Full security audit across 10 categories: API auth/authz, password exposure, Zod validation coverage, SQL injection ($queryRaw patterns), XSS (Markdown href handling), session secrets, rate limiting, open redirect, security headers, middleware coverage. Produces a severity-sorted findings table.

### `/add-feature <resource-name> [parent-resource]`

Scaffolds a new resource end-to-end in 8 steps: confirms the plan, adds a Prisma model + migration, appends Zod validators, creates the collection route (`GET`, `POST`), creates the single-item route (`GET`, `PUT`, `DELETE` with ownership), writes integration tests (all required cases + 2 edge cases), optionally creates a React card component, and runs `tsc --noEmit && npm test`.

Examples: `/add-feature bookmarks`, `/add-feature comments article`

---

## 10. MCP Integration

TeamWiki uses the **Filesystem MCP server** to bulk-import existing Markdown documents into the database. This covers the "team migrating from a file-based wiki" use case — triggered from Claude Code, not from the UI.

### Configuration

Two files control MCP in this project:

**`.mcp.json`** (project root) — declares the server:

```json
{
  "mcpServers": {
    "filesystem": {
      "command": "npx",
      "args": ["-y", "@modelcontextprotocol/server-filesystem", "<absolute-path-to-import-dir>"]
    }
  }
}
```

Replace `<absolute-path-to-import-dir>` with the directory containing `.md` files to import. The repo ships with `docs/import-samples/` as a ready-made demo directory.

**`.claude/settings.local.json`** — must NOT list `"filesystem"` in `disabledMcpjsonServers` for the server to activate.

### Import flow

```
Claude Code (MCP client)
  │
  ├─ list_directory(importDir)     → ["git-best-practices.md", ...]
  ├─ read_file("git-best-practices.md")  → "# Git Best Practices\n..."
  │
  └─ POST /api/import              → { item: Article }
       { title: "Git Best Practices", content: "...", authorEmail: "alice@example.com" }
```

### API endpoint

`POST /api/import` — admin-only, used exclusively by the MCP import flow:

| Field | Required | Description |
|---|---|---|
| `title` | yes | Article title; also used to detect duplicates |
| `content` | yes | Full Markdown body |
| `authorEmail` | no | Resolved to a User; falls back to the session admin |

Returns `201 { item: Article }` on creation, `200 { item: Article, skipped: true }` if an article with that title already exists. Running the same import twice is safe.

### Running the import

With the dev server running (`npm run dev`) and Claude Code open in this project:

```
Use the filesystem MCP list_directory tool to list docs/import-samples,
then read each .md file and POST it to http://localhost:3000/api/import
with title = filename (without .md) and the file content.
Log in as alice@example.com first to set the session cookie.
```

### Sample import files

Three ready-to-import documents live in `docs/import-samples/`:

| File | Article title |
|---|---|
| `git-best-practices.md` | Git Best Practices |
| `api-design-guidelines.md` | API Design Guidelines |
| `dev-environment-setup.md` | Developer Environment Setup |
