# TeamWiki — Formal Specification

**Project:** TeamWiki — Internal Knowledge Base  
**Stack:** Next.js 15 · TypeScript · Prisma · PostgreSQL · Tailwind CSS  
**Last updated:** 2026-05-25  
**Source of truth for architecture:** `../CLAUDE.md`

---

## Table of Contents

1. [Requirements](#1-requirements)
2. [Technical Design](#2-technical-design)
3. [Implementation Plan](#3-implementation-plan)
4. [Scope Boundaries](#4-scope-boundaries)
5. [Success Criteria](#5-success-criteria)
6. [Certification Rubric Cross-Reference](#6-certification-rubric-cross-reference)

---

## Rubric Coverage Summary

| Rubric Item | Spec Section | Covered? |
|---|---|---|
| 5+ API endpoints | §2.2 — 17 endpoints across 6 resource groups | ✓ |
| 3+ related tables | §2.1 — 5 tables: User, Article, ArticleTag, Tag, Revision | ✓ |
| 5+ frontend components | §2.3 — 10 named components | ✓ |
| 80%+ test coverage | §2.5, §5.2 — `@vitest/coverage-v8`, 80% threshold enforced in CI | ✓ |
| CI/CD pipeline | §3 Phase 8 — GitHub Actions: tsc → lint → test → build → audit → deploy | ✓ |
| Security audit | §2.4 — dedicated Security Design section + §5.3 checklist | ✓ |
| MCP integration | §2.6 — Filesystem MCP plan with user story, config, and import route | ✓ |
| Documentation | §5.5 — explicit documentation checklist as a success criterion | ✓ |

---

## 1. Requirements

User stories are grouped by role. Each story has a unique ID and a set of acceptance criteria (AC) that define "done."

### 1.1 Authentication

---

**US-AUTH-01 — Register**  
_As a new user, I want to create an account so that I can access the wiki._

**Acceptance Criteria:**
- [ ] POST `/api/auth/register` accepts `{ name, email, password }`
- [ ] Password is hashed with bcrypt (≥12 rounds); plaintext is never stored
- [ ] New accounts receive role `viewer` regardless of request body
- [ ] Returns `{ item: { id, name, email, role } }` with status 201
- [ ] Duplicate email returns `{ error: "email already in use" }` with status 409
- [ ] Missing or blank fields return 400

---

**US-AUTH-02 — Login**  
_As a registered user, I want to log in with my email and password so that I can access my account._

**Acceptance Criteria:**
- [ ] POST `/api/auth/login` accepts `{ email, password }`
- [ ] Sets an HTTP-only session cookie on success
- [ ] Returns `{ item: { id, name, role } }` with status 200
- [ ] Wrong password returns `{ error: "invalid credentials" }` with status 401
- [ ] Unknown email returns the same 401 (no user enumeration)

---

**US-AUTH-03 — Current user**  
_As a logged-in user, I want to fetch my own profile so that the UI can display my name and role._

**Acceptance Criteria:**
- [ ] GET `/api/auth/me` returns `{ item: { id, name, email, role } }` when session cookie is valid
- [ ] Returns 401 when no valid session exists
- [ ] Password field is never included in the response

---

### 1.2 Articles

---

**US-ART-01 — Browse articles**  
_As a viewer, I want to see a list of all articles so that I can find what I need._

**Acceptance Criteria:**
- [ ] GET `/api/articles` returns `{ items: Article[], total: number }`
- [ ] Each item includes `id`, `title`, `slug`, `author.name`, `createdAt`, `updatedAt`, and `tags[]`
- [ ] Results are ordered by `updatedAt` descending
- [ ] Returns 401 for unauthenticated requests

---

**US-ART-02 — Read an article**  
_As a viewer, I want to open an article and read its full content._

**Acceptance Criteria:**
- [ ] GET `/api/articles/:id` returns `{ item: Article }` with full `content` field
- [ ] Returns 404 for unknown IDs
- [ ] Returns 401 for unauthenticated requests

---

**US-ART-03 — Create an article**  
_As an editor, I want to write a new article so that I can share knowledge with my team._

**Acceptance Criteria:**
- [ ] POST `/api/articles` accepts `{ title, content, tagIds? }`
- [ ] Returns `{ item: Article }` with status 201; `authorId` is taken from session, not body
- [ ] Missing or blank `title`/`content` returns 400
- [ ] `slug` is auto-generated from `title` (URL-safe, unique)
- [ ] Returns 403 if caller's role is `viewer`
- [ ] Returns 401 if unauthenticated

---

**US-ART-04 — Edit an article**  
_As an editor, I want to update an article I authored; as an admin, I want to update any article._

**Acceptance Criteria:**
- [ ] PUT `/api/articles/:id` accepts `{ title?, content?, tagIds? }`
- [ ] A new `Revision` row is created atomically before the `Article` row is updated (use `$transaction`)
- [ ] Editor can only update articles where `authorId` matches session user; returns 403 otherwise
- [ ] Admin can update any article
- [ ] Returns `{ item: Article }` with status 200
- [ ] Returns 404 for unknown IDs

---

**US-ART-05 — Delete an article**  
_As an admin, I want to delete any article to remove outdated content._

**Acceptance Criteria:**
- [ ] DELETE `/api/articles/:id` returns `{ message: "deleted", item: { id } }` with status 200
- [ ] Cascades deletion to associated `Revision` and `ArticleTag` rows
- [ ] Returns 403 for non-admin callers
- [ ] Returns 404 for unknown IDs

---

### 1.3 Search

---

**US-SRCH-01 — Full-text search**  
_As a viewer, I want to search articles by keyword so that I can find relevant content quickly._

**Acceptance Criteria:**
- [ ] GET `/api/search?q=<term>` returns `{ items: Article[], total: number }`
- [ ] Search covers both `title` and `content` fields
- [ ] Results are ranked by relevance (PostgreSQL `ts_rank`)
- [ ] Empty or missing `q` returns 400
- [ ] Returns 401 for unauthenticated requests
- [ ] Response time under 500 ms for a corpus of 1,000 articles (GIN index required)

---

### 1.4 Tags

---

**US-TAG-01 — Browse tags**  
_As a viewer, I want to see all tags so that I can filter articles by topic._

**Acceptance Criteria:**
- [ ] GET `/api/tags` returns `{ items: Tag[], total: number }` ordered alphabetically
- [ ] Each tag includes an `articleCount` field

---

**US-TAG-02 — Create a tag**  
_As an editor, I want to create new tags to categorize articles._

**Acceptance Criteria:**
- [ ] POST `/api/tags` accepts `{ name }` and returns `{ item: Tag }` with status 201
- [ ] `slug` is auto-generated from `name`
- [ ] Duplicate name returns 409
- [ ] Returns 403 for viewer role

---

**US-TAG-03 — Delete a tag**  
_As an admin, I want to delete unused tags to keep the tag list clean._

**Acceptance Criteria:**
- [ ] DELETE `/api/tags/:id` removes the tag and all `ArticleTag` join rows
- [ ] Returns 403 for non-admin callers

---

### 1.5 Revisions

---

**US-REV-01 — View revision history**  
_As a viewer, I want to see the edit history of an article so that I can track changes._

**Acceptance Criteria:**
- [ ] GET `/api/articles/:id/revisions` returns `{ items: RevisionSummary[], total: number }`
- [ ] Each summary includes `id`, `createdAt`, `author.name`, and `contentLength` (not full content)
- [ ] Results are ordered by `createdAt` descending

---

**US-REV-02 — View a specific revision**  
_As a viewer, I want to read the full content of a past revision._

**Acceptance Criteria:**
- [ ] GET `/api/articles/:id/revisions/:revId` returns `{ item: Revision }` with full `content`
- [ ] Returns 404 if revision does not belong to the article

---

### 1.6 Admin — User Management

---

**US-ADM-01 — List users**  
_As an admin, I want to see all registered users so that I can manage the team._

**Acceptance Criteria:**
- [ ] GET `/api/admin/users` returns `{ items: User[], total: number }` (no password fields)
- [ ] Returns 403 for non-admin callers

---

**US-ADM-02 — Change a user's role**  
_As an admin, I want to promote a viewer to editor (or demote) so that I can control access._

**Acceptance Criteria:**
- [ ] PATCH `/api/admin/users/:id` accepts `{ role: 'viewer' | 'editor' | 'admin' }`
- [ ] Returns `{ item: User }` with updated role
- [ ] An admin cannot demote themselves (returns 400)
- [ ] Returns 403 for non-admin callers

---

## 2. Technical Design

### 2.1 Data Model

```
┌─────────────────────────────────┐
│ User                            │
│─────────────────────────────────│
│ id          String  @id @cuid() │
│ name        String               │
│ email       String  @unique      │
│ password    String               │
│ role        Role    @default(viewer)│
│ createdAt   DateTime             │
│                                 │
│ articles    Article[]           │
│ revisions   Revision[]          │
└─────────────────────────────────┘
         │ 1
         │ authorId
         │ *
┌─────────────────────────────────┐
│ Article                         │
│─────────────────────────────────│
│ id          String  @id @cuid() │
│ title       String               │
│ slug        String  @unique      │
│ content     String               │
│ searchVector tsvector (generated)│  ← GIN index
│ authorId    String  → User.id   │
│ createdAt   DateTime             │
│ updatedAt   DateTime @updatedAt  │
│                                 │
│ tags        ArticleTag[]        │
│ revisions   Revision[]          │
└─────────────────────────────────┘
    │ 1                    │ 1
    │ articleId            │ articleId
    │ *                    │ *
┌──────────────┐   ┌───────────────────────────────┐
│ ArticleTag   │   │ Revision                       │
│──────────────│   │───────────────────────────────│
│ articleId    │   │ id        String @id @cuid()  │
│ tagId        │   │ content   String               │
│ @@id([...])  │   │ articleId String → Article.id │
└──────┬───────┘   │ authorId  String → User.id    │
       │ tagId     │ createdAt DateTime             │
       │ *         └───────────────────────────────┘
┌──────────────┐
│ Tag          │
│──────────────│
│ id     @cuid │
│ name   unique│
│ slug   unique│
└──────────────┘

enum Role { viewer  editor  admin }
```

**Key constraints:**
- `Article.slug` unique, derived from `title` at creation (not editable by client)
- `Revision` rows are append-only; no UPDATE or DELETE except via cascade when the parent Article is deleted
- `User.password` is never returned in any API response
- `User.role` can only be changed via `PATCH /api/admin/users/:id`

---

### 2.2 API Contracts

All routes require a valid session cookie unless noted. Error responses always use `{ "error": "..." }`. Success shapes follow the root `CLAUDE.md` response table.

#### Auth

| Method | Path | Role | Request body | Success |
|--------|------|------|--------------|---------|
| POST | `/api/auth/register` | public | `{ name, email, password }` | 201 `{ item: User }` |
| POST | `/api/auth/login` | public | `{ email, password }` | 200 `{ item: User }` + Set-Cookie |
| GET | `/api/auth/me` | any | — | 200 `{ item: User }` |

#### Articles

| Method | Path | Role | Notes |
|--------|------|------|-------|
| GET | `/api/articles` | viewer+ | List, ordered by `updatedAt` desc |
| POST | `/api/articles` | editor+ | Creates revision 0 implicitly |
| GET | `/api/articles/:id` | viewer+ | Full content |
| PUT | `/api/articles/:id` | editor+ (own) / admin (any) | Atomic with new Revision |
| DELETE | `/api/articles/:id` | admin | Cascades |

#### Search

| Method | Path | Role | Query params |
|--------|------|------|-------------|
| GET | `/api/search` | viewer+ | `q` (required), `limit` (default 20), `offset` (default 0) |

#### Tags

| Method | Path | Role |
|--------|------|------|
| GET | `/api/tags` | viewer+ |
| POST | `/api/tags` | editor+ |
| PUT | `/api/tags/:id` | editor+ |
| DELETE | `/api/tags/:id` | admin |

#### Revisions

| Method | Path | Role | Response |
|--------|------|------|---------|
| GET | `/api/articles/:id/revisions` | viewer+ | Summary list (no full content) |
| GET | `/api/articles/:id/revisions/:revId` | viewer+ | Full content |

#### Admin

| Method | Path | Role | Request body |
|--------|------|------|-------------|
| GET | `/api/admin/users` | admin | — |
| PATCH | `/api/admin/users/:id` | admin | `{ role }` |

---

### 2.3 Component Tree

```
app/layout.tsx  (root — provides session context, Tailwind globals)
│
├── app/(auth)/layout.tsx  (centered card, no sidebar)
│   └── app/(auth)/login/page.tsx
│       └── <LoginForm />          [client] email+password form, calls /api/auth/login
│
├── app/(wiki)/layout.tsx  (sidebar + main content area)
│   ├── <Sidebar />                [server] tag list, navigation links
│   │
│   ├── app/(wiki)/articles/page.tsx  [server] fetches article list
│   │   ├── <SearchBar />          [client] debounced input, calls /api/search
│   │   └── <ArticleCard />        [server] title, author, date, tags — repeated
│   │       └── <TagBadge />       [server] pill label
│   │
│   ├── app/(wiki)/articles/new/page.tsx  [server] role guard (editor+)
│   │   └── <ArticleForm />        [client] title input + MarkdownEditor + tag picker
│   │       ├── <MarkdownEditor /> [client] textarea with live preview side-by-side
│   │       └── <MarkdownPreview />[client] renders sanitized HTML from content state
│   │
│   ├── app/(wiki)/articles/[id]/page.tsx  [server] fetches article + tags
│   │   ├── <MarkdownPreview />    [server] static render of saved content
│   │   └── <TagBadge />           [server] repeated
│   │
│   ├── app/(wiki)/articles/[id]/edit/page.tsx  [server] role guard
│   │   └── <ArticleForm />        [client] pre-populated with existing content
│   │
│   ├── app/(wiki)/articles/[id]/revisions/page.tsx  [server] fetches revision summaries
│   │   └── <RevisionList />       [client] lists summaries; clicking fetches full content
│   │
│   └── app/(wiki)/tags/[slug]/page.tsx  [server] articles filtered by tag
│       └── <ArticleCard />        [server] repeated
│
└── app/admin/layout.tsx  (role guard: admin only)
    └── app/admin/users/page.tsx  [server] user list
        └── <UserRoleSelect />    [client] dropdown to change role, calls PATCH /api/admin/users/:id
```

**Rendering strategy summary:**

| Component | Rendering | Reason |
|---|---|---|
| `Sidebar`, `ArticleCard`, article detail | Server | Static data, no interactivity needed |
| `SearchBar`, `MarkdownEditor`, `ArticleForm` | Client | User input / real-time state |
| `RevisionList` | Client | On-demand content fetch per row |
| `LoginForm`, `UserRoleSelect` | Client | Form submission with feedback |

---

### 2.4 Security Design

#### Authentication flow

```
Client                          Server
  │── POST /api/auth/login ────▶│
  │   { email, password }       │  1. Lookup User by email
  │                             │  2. bcrypt.compare(password, user.password)
  │                             │  3. On match: seal session → iron-session cookie
  │◀── 200 { item: User } ──────│     HttpOnly: true, Secure: true (prod), SameSite: Lax
  │   Set-Cookie: session=...   │
```

Every subsequent request attaches the cookie automatically. `lib/auth.ts#getSession()` unseals it on the server.

#### RBAC enforcement points

| Layer | Mechanism | What it guards |
|---|---|---|
| API route | `requireRole('editor')` at top of handler | Mutating endpoints |
| API route | `session.id === article.authorId` check | Editor updating others' articles |
| Server component | `getSession()` → redirect to `/login` if null | All wiki pages |
| Layout | `getSession()` → redirect if role < required | `app/admin/layout.tsx` |

`User.role` can only be written by `PATCH /api/admin/users/:id` — never accepted from a registration or article body.

#### SQL injection prevention

The search endpoint is the only route using raw SQL. It must use Prisma's tagged-template form:

```typescript
// CORRECT — parameterised
const results = await prisma.$queryRaw`
  SELECT id, title, slug
  FROM "Article"
  WHERE "searchVector" @@ plainto_tsquery('english', ${query})
  ORDER BY ts_rank("searchVector", plainto_tsquery('english', ${query})) DESC
`

// WRONG — never do this
const results = await prisma.$queryRawUnsafe(`... '${query}'`)
```

#### Security headers

Add to `next.config.ts`:

```typescript
headers: async () => [{
  source: '/(.*)',
  headers: [
    { key: 'X-Frame-Options', value: 'DENY' },
    { key: 'X-Content-Type-Options', value: 'nosniff' },
    { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
  ]
}]
```

#### Dependency audit

`npm audit --audit-level=high` runs as the final CI step. The build fails on any high or critical finding. Run locally with `npm audit` before submitting for grading.

---

### 2.5 Test Coverage

Target: **≥ 80% line coverage** across `lib/` and `app/api/` (the units with business logic). Page components and layout files are excluded from the coverage threshold — they are covered by E2E.

#### Tooling

```bash
npm install --save-dev @vitest/coverage-v8
```

```typescript
// vitest.config.ts
coverage: {
  provider: 'v8',
  reporter: ['text', 'lcov'],
  include: ['lib/**/*.ts', 'app/api/**/*.ts'],
  exclude: ['**/*.test.ts', '**/node_modules/**'],
  thresholds: {
    lines: 80,
    functions: 80,
    branches: 80,
  },
}
```

```bash
# Local
npm test -- --coverage

# CI (fail the job if threshold not met)
npx vitest run --coverage
```

#### Coverage targets by module

| Module | Minimum coverage | Rationale |
|---|---|---|
| `lib/auth.ts` | 90% | Core security logic — every branch must be tested |
| `lib/markdown.ts` | 85% | Pure functions — straightforward to cover fully |
| `app/api/articles/` | 80% | Happy path + all error branches from §1 AC |
| `app/api/search/` | 80% | Happy path + empty query + SQL injection guard |
| `app/api/auth/` | 85% | Registration, login, wrong password, no session |
| `app/api/tags/` | 80% | CRUD + duplicate name conflict |
| `app/api/admin/` | 80% | Role changes + self-demotion guard |

Coverage report (`coverage/lcov.info`) is uploaded as a CI artefact for every green run.

---

### 2.6 MCP Integration

#### Purpose

The **Filesystem MCP server** enables bulk import of existing Markdown documents from a local directory into TeamWiki. This covers the case where a team migrating from a file-based wiki (e.g., Notion export, Obsidian vault) wants to seed the database without manual copy-paste.

This feature is used **during development and data migration only** — it is triggered from Claude Code via the MCP tool, not from the TeamWiki UI.

#### MCP server

```json
// .claude/settings.local.json
{
  "mcpServers": {
    "filesystem": {
      "command": "npx",
      "args": ["-y", "@modelcontextprotocol/server-filesystem", "/path/to/import/dir"],
      "disabled": false
    }
  }
}
```

Replace `/path/to/import/dir` with the absolute path to the directory containing Markdown files to import.

#### Tools exposed

| Tool | What it does in this context |
|---|---|
| `read_file` | Read a single `.md` file's contents |
| `list_directory` | List all `.md` files in the import directory |

#### Import flow

```
Claude Code (MCP client)
  │
  ├─ list_directory(importDir)        → [file1.md, file2.md, ...]
  ├─ read_file(file1.md)              → { content: "# Title\n..." }
  │
  └─ POST /api/import                 → { item: Article }
       { title, content, authorEmail }
```

#### API route

`POST /api/import` — admin-only endpoint used exclusively by the MCP import flow:

```typescript
// app/api/import/route.ts
// Accepts: { title: string, content: string, authorEmail: string }
// Auth: requireRole('admin')
// Creates Article + initial Revision in $transaction
// Skips duplicate titles (returns existing article id)
// Returns: 201 { item: Article } or 200 { item: Article, skipped: true }
```

#### User story

**US-MCP-01 — Bulk import from filesystem**  
_As an admin using Claude Code, I want to import a folder of Markdown files into TeamWiki so that the team's existing docs are searchable without manual entry._

**Acceptance Criteria:**
- [ ] `list_directory` returns `.md` files from the configured import directory
- [ ] Each file is posted to `POST /api/import` with the filename (minus `.md`) as the title
- [ ] Successfully imported files appear in the article list and are searchable
- [ ] Files with a title matching an existing article are skipped (no duplicate created)
- [ ] The import run is idempotent — running twice produces the same result

---

## 3. Implementation Plan

Phases are ordered by dependency. Time estimates assume solo development using Claude Code.

### Phase 1 — Project Bootstrap *(~2 hours)*

- [ ] `npm create next-app@latest . --typescript --tailwind --app --src-dir=false --import-alias="@/*"`
- [ ] Install deps: `prisma`, `@prisma/client`, `bcryptjs`, `@types/bcryptjs`, `iron-session` (or `jose` for cookies)
- [ ] Install dev deps: `vitest`, `@vitest/coverage-v8`, `@vitejs/plugin-react`, `@testing-library/react`, `happy-dom`, `playwright`
- [ ] Write `prisma/schema.prisma` with all five models (User, Article, ArticleTag, Tag, Revision)
- [ ] `npx prisma migrate dev --name init`
- [ ] Write `lib/prisma.ts` (singleton with global cache for HMR)
- [ ] Write `lib/auth.ts` (`getSession`, `requireRole`)
- [ ] Write `.env.example`
- [ ] Configure `vitest.config.ts` with `environmentMatchGlobs` and coverage thresholds (see §2.5)
- [ ] Add `.env` to `.gitignore`

**Gate:** `npx tsc --noEmit` passes; `npx prisma studio` opens with correct schema.

---

### Phase 2 — Auth API + Login UI *(~3 hours)*

- [ ] `app/api/auth/register/route.ts` — POST handler
- [ ] `app/api/auth/login/route.ts` — POST handler, sets session cookie
- [ ] `app/api/auth/me/route.ts` — GET handler
- [ ] `app/(auth)/login/page.tsx` + `<LoginForm />` client component
- [ ] Redirect `/` → `/articles` in `app/page.tsx`
- [ ] Integration tests: `__tests__/api/auth.test.ts` (register, login, me, wrong password)

**Gate:** Can register, log in, and see the `/articles` redirect in browser.

---

### Phase 3 — Articles CRUD *(~4 hours)*

- [ ] `app/api/articles/route.ts` — GET (list) + POST (create)
- [ ] `app/api/articles/[id]/route.ts` — GET, PUT (with `$transaction` + Revision), DELETE
- [ ] `lib/markdown.ts` — slug generation from title
- [ ] `app/(wiki)/layout.tsx` — sidebar scaffold + auth guard (redirect to `/login` if no session)
- [ ] `app/(wiki)/articles/page.tsx` — server component, article list
- [ ] `app/(wiki)/articles/[id]/page.tsx` — server component, article detail
- [ ] `app/(wiki)/articles/new/page.tsx` + `<ArticleForm />` + `<MarkdownEditor />`
- [ ] `app/(wiki)/articles/[id]/edit/page.tsx` — pre-populated form
- [ ] `<ArticleCard />`, `<MarkdownPreview />` components
- [ ] Integration tests: `__tests__/api/articles.test.ts`
- [ ] Component tests: `__tests__/components/MarkdownEditor.test.tsx`

**Gate:** Logged-in editor can create, read, and edit an article end-to-end in the browser.

---

### Phase 4 — Tags *(~2 hours)*

- [ ] `app/api/tags/route.ts` — GET, POST
- [ ] `app/api/tags/[id]/route.ts` — PUT, DELETE
- [ ] `<TagBadge />` component
- [ ] Tag picker in `<ArticleForm />` (multi-select from existing tags)
- [ ] `app/(wiki)/tags/[slug]/page.tsx` — filtered article list
- [ ] `<Sidebar />` — tag navigation list (server component)
- [ ] Integration tests: `__tests__/api/tags.test.ts`

**Gate:** Tags appear in sidebar; clicking a tag filters articles; editor can create tags.

---

### Phase 5 — Full-Text Search *(~2 hours)*

- [ ] Write Prisma migration with raw SQL to add `searchVector` generated column + GIN index
- [ ] `app/api/search/route.ts` — GET with `prisma.$queryRaw` (parameterised)
- [ ] `<SearchBar />` client component — debounced fetch to `/api/search`
- [ ] Wire `<SearchBar />` into `app/(wiki)/articles/page.tsx`
- [ ] Integration tests: `__tests__/api/search.test.ts`
- [ ] Component tests: `__tests__/components/SearchBar.test.tsx`

**Gate:** Typing in the search bar returns matching articles within 500 ms.

---

### Phase 6 — Revision History *(~1.5 hours)*

- [ ] `app/api/articles/[id]/revisions/route.ts` — GET (summaries list + single full revision)
- [ ] `app/(wiki)/articles/[id]/revisions/page.tsx` + `<RevisionList />` client component
- [ ] Verify Phase 3 `PUT` handler already writes `Revision` row in transaction

**Gate:** Editing an article twice produces two entries in the revision history page; clicking one shows its full content.

---

### Phase 7 — Admin Panel + MCP Import *(~2 hours)*

- [ ] `app/api/admin/users/route.ts` — GET (list) + `[id]/route.ts` — PATCH (role change)
- [ ] `app/admin/layout.tsx` — admin role guard
- [ ] `app/admin/users/page.tsx` + `<UserRoleSelect />` client component
- [ ] `app/api/import/route.ts` — admin-only bulk import endpoint (see §2.6)
- [ ] Update `.claude/settings.local.json` with Filesystem MCP server config (see §2.6)
- [ ] Verify MCP import flow end-to-end: `list_directory` → `read_file` → `POST /api/import`

**Gate:** Admin can promote a viewer to editor; MCP import of a sample Markdown folder creates articles visible in the list.

---

### Phase 8 — CI/CD + Polish *(~2 hours)*

- [ ] `.github/workflows/ci.yml` — `tsc` → `eslint` → `vitest run --coverage` → `next build` → `npm audit --audit-level=high`
- [ ] `prisma/seed.ts` — seed two users (admin + editor), 5 articles, 3 tags, revisions
- [ ] E2E tests: `login.spec.ts`, `create-article.spec.ts`, `search.spec.ts`
- [ ] `playwright.config.ts` with `webServer` pointing to `npm run dev`
- [ ] `README.md` — setup and run instructions

**Gate:** CI passes green on a clean branch; `npm run test:e2e` completes all three flows.

---

**Total estimated time: ~18 hours**

---

## 4. Scope Boundaries

The following are explicitly out of scope for this capstone. Do not implement, stub, or design data models for them.

| Feature | Reason excluded |
|---|---|
| Real-time collaborative editing | Requires WebSockets / CRDT infrastructure — out of proportion for a capstone |
| File or image uploads | Adds storage layer complexity; Markdown text only |
| Comments / discussion threads | Separate data model; no requirement from users |
| Public-facing (unauthenticated) pages | Internal tool — all routes require a session |
| Email notifications | Requires external SMTP service; no requirement |
| Mobile app | Responsive Tailwind web UI is sufficient |
| AI-generated content | No LLM integration in scope; would require API keys and cost management |
| OAuth / external auth providers | Phase 2 concern; username+password covers the capstone |
| Elasticsearch / Meilisearch | PostgreSQL FTS covers the corpus size; external search adds infra overhead |
| Diff rendering between revisions | Full snapshots are simpler; diff engine is a Phase 2 enhancement |
| Article locking / draft states | Single `published` state only — drafts add workflow complexity |
| Pagination (Phase 1) | `limit`/`offset` params on list endpoints are implemented, but UI pagination widget is deferred |

---

## 5. Success Criteria

The project is complete when **all** of the following are true.

### 5.1 Functional

- [ ] Unauthenticated users are redirected to `/login` from any protected page
- [ ] A viewer can browse articles, search by keyword, and read revision history — but cannot create or edit
- [ ] An editor can create articles, edit their own articles, and create tags
- [ ] An admin can edit/delete any article and change any user's role
- [ ] Every edit to an article creates a new Revision row (verified by inspecting DB or revision history page)
- [ ] Search returns results ranked by relevance within 500 ms

### 5.2 Quality Gates

- [ ] `npx tsc --noEmit` — zero errors
- [ ] `npm run lint` — zero ESLint errors or warnings
- [ ] `npm test -- --coverage` — all tests pass **and** coverage thresholds met (≥80% lines/functions/branches across `lib/` and `app/api/`)
- [ ] `npm run test:e2e` — all three Playwright flows pass (login, create-article, search)
- [ ] `npm run build` — production build completes without errors
- [ ] `npm audit --audit-level=high` — zero high/critical vulnerabilities

### 5.3 Security Checklist

- [ ] Passwords are hashed with bcrypt; plaintext never appears in logs or responses
- [ ] `User.role` cannot be set via any public POST/PUT endpoint
- [ ] `User.password` is never selected in any API response projection
- [ ] Session cookie is `HttpOnly` and `Secure` in production
- [ ] Search query is passed as a Prisma `$queryRaw` parameter, not string-interpolated
- [ ] Admin routes return 403 (not 404) for non-admin callers

### 5.4 Code Structure

- [ ] No `PrismaClient` instantiation outside `lib/prisma.ts`
- [ ] All multi-step DB writes use `prisma.$transaction`
- [ ] All API routes follow the auth-first → validate → try/catch pattern from `CLAUDE.md`
- [ ] Component files follow the imports → interface → named function → default export order
- [ ] No TypeScript `any` types (enforced by `"strict": true`)

### 5.5 Documentation

All of the following files must be present, non-empty, and up-to-date before the project is submitted for grading:

- [ ] `CLAUDE.md` — project-specific guidance for Claude Code (architecture, conventions, commands)
- [ ] `docs/SPEC.md` — this formal specification; all rubric items show ✓ in the coverage summary
- [ ] `README.md` — human-readable setup guide (install, env vars, run, test, build)
- [ ] `.env.example` — all required environment variable keys with placeholder values (no secrets)
- [ ] `prisma/schema.prisma` — schema comments explain non-obvious fields (`searchVector`, `Role` enum)
- [ ] `.github/workflows/ci.yml` — CI pipeline with inline comments for each job step
- [ ] `docs/` directory committed to the repository (not git-ignored)

---

## 6. Certification Rubric Cross-Reference

No standalone rubric file is present in the repository. The table below maps each certification module skill to the TeamWiki feature where it is demonstrated.

| Module | Skill Demonstrated | TeamWiki Feature |
|---|---|---|
| **Module 0** — Zero to Running | Scaffold a new TypeScript project, run a dev server | Phase 1: Next.js bootstrap, `prisma/schema.prisma`, `npm run dev` |
| **Module 1** — AI-Powered Features | CRISP prompting, iterating on AI-generated code | Used throughout — all implementation phases driven via Claude Code |
| **Module 2** — Navigate, Debug & Understand | Read unfamiliar code, trace a bug to root cause | Phase 2–3: debugging auth cookie flow, Prisma query errors |
| **Module 3** — Build with Confidence (TDD) | Red-Green-Refactor, Vitest | `__tests__/api/`, `__tests__/lib/` — integration tests written before implementation |
| **Module 4** — Real-World Complexity | Handle multi-file changes, refactor safely | Phase 5: PostgreSQL migration + `$queryRaw` search; Phase 6: transaction in PUT handler |
| **Module 5** — Plan Before You Build | Plan Mode, formal spec before code | This `docs/SPEC.md`; `CLAUDE.md` authored before implementation begins |
| **Module 6** — Multiply Your Power | `.claude/` commands, MCP, AI Toolkit patterns | Filesystem MCP for doc import; `.claude/settings.local.json` already present |
| **Module 7** — Next.js Blog | Next.js App Router, Prisma, server vs. client components | Entire project: RSC data fetching, `lib/prisma.ts` singleton, `router.refresh()` pattern |
| **Capstone** | Integrate all skills in an original project | TeamWiki end-to-end: auth, CRUD, search, revisions, RBAC, CI/CD, tests |

### Grading Dimensions (inferred from module goals)

Based on the skills each module targets, assessors are likely to evaluate:

| Dimension | Evidence in TeamWiki |
|---|---|
| **Working software** | `npm run build` passes; E2E tests pass |
| **AI collaboration quality** | Commit history shows iterative Claude Code sessions; Plan Mode used before build |
| **Test coverage** | `@vitest/coverage-v8` enforces ≥80% lines/functions/branches on `lib/` + `app/api/`; CI fails below threshold (§2.5, §5.2) |
| **Security posture** | Security checklist in §5.3 all green |
| **Code quality** | Zero TypeScript errors; zero lint warnings; conventions from `CLAUDE.md` followed |
| **Documentation** | All 7 artefacts verified present and non-empty via §5.5 checklist |
| **CI/CD** | GitHub Actions pipeline green on main branch |
