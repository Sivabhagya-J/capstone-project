# TeamWiki

An internal knowledge-base for small engineering teams. Authenticated users create, edit, tag, and search Markdown articles. Every save is tracked as a revision. Access is role-gated: admins manage users, editors author content, viewers read.

Built with Next.js 15 App Router, PostgreSQL, Prisma, iron-session, and Zod.

---

## Quick Start

Get running in under 5 minutes:

```bash
# 1. Copy environment template and fill in your values
cp .env.example .env

# 2. Install dependencies
npm install

# 3. Generate Prisma client and apply schema
npx prisma migrate dev --name init

# 4. Seed the database with demo accounts and sample articles
npx prisma db seed

# 5. Start the dev server
npm run dev
```

Open http://localhost:3000 — you will be redirected to the login page.

**Demo accounts (dev/test only):**

| Email | Password | Role |
|---|---|---|
| alice@example.com | password123 | admin |
| bob@example.com | password123 | editor |
| carol@example.com | password123 | viewer |

---

## Prerequisites

- Node.js 20+
- PostgreSQL 15+ running locally (or a connection string to a remote instance)
- `npm` (comes with Node)

---

## Environment Variables

Create `.env` in the project root (copy from `.env.example`):

```
DATABASE_URL=postgresql://postgres:password@localhost:5432/teamwiki_dev
TEST_DATABASE_URL=postgresql://postgres:password@localhost:5432/teamwiki_test
NEXTAUTH_SECRET=<random-string-32-chars-minimum>
```

- `DATABASE_URL` — main development database
- `TEST_DATABASE_URL` — isolated test database (never shares data with dev)
- `NEXTAUTH_SECRET` — signs iron-session cookies; must be at least 32 characters; the server will refuse to start in production if this is absent

---

## Development Commands

```bash
# Dev server (hot reload, port 3000)
npm run dev

# Type-check without building
npx tsc --noEmit

# Lint
npm run lint

# Run unit and integration tests
npm test

# Watch mode
npm run test:watch

# Tests with coverage report (enforces 80% threshold)
npm run test:coverage

# E2E tests (requires dev server running)
npm run test:e2e

# Production build
npm run build
npm run start
```

### Database commands

```bash
# Create and apply a new migration (development)
npx prisma migrate dev --name <migration-name>

# Apply pending migrations (CI / production)
npx prisma migrate deploy

# Drop, recreate, and reseed (development only — destroys data)
npx prisma migrate reset

# Seed demo data
npx prisma db seed

# Open Prisma Studio (GUI browser for the DB)
npx prisma studio
```

---

## Architecture

```
Browser
  └── Next.js 15 App Router
        ├── Server Components  → lib/prisma.ts → PostgreSQL (no HTTP hop)
        ├── Client Components  → /api/* routes via fetch + router.refresh()
        └── /api/* route handlers
              ├── lib/auth.ts (requireRole, getSession)
              └── lib/prisma.ts (singleton PrismaClient)
```

### Folder structure

```
my-capstone/
├── app/
│   ├── (auth)/login/page.tsx          # login form
│   ├── (wiki)/
│   │   ├── articles/                  # list, new, detail, edit, revisions
│   │   └── tags/[slug]/page.tsx       # articles filtered by tag
│   ├── admin/users/page.tsx           # user management (admin only)
│   ├── api/                           # 18 route handlers (see docs/API.md)
│   └── components/                    # ArticleCard, MarkdownEditor, SearchBar, …
├── lib/
│   ├── prisma.ts                      # singleton PrismaClient (global cache)
│   ├── auth.ts                        # getSession(), requireRole()
│   ├── markdown.ts                    # Markdown → HTML with XSS prevention
│   ├── validators.ts                  # Zod schemas for all inputs
│   └── rateLimit.ts                   # sliding-window rate limiter
├── prisma/
│   ├── schema.prisma
│   ├── migrations/
│   └── seed.ts
├── __tests__/                         # api/, components/, lib/, e2e/
├── docs/
│   ├── API.md                         # full endpoint reference
│   ├── SPEC.md                        # formal specification
│   └── SECURITY-AUDIT.md              # audit findings and fixes
├── .claude/commands/                  # Claude Code slash commands
│   ├── add-feature.md                 # /add-feature
│   ├── deploy-check.md                # /deploy-check
│   └── security-scan.md               # /security-scan
├── .github/workflows/ci.yml           # CI pipeline
├── .env.example
├── next.config.ts                     # security headers
├── vitest.config.ts                   # coverage thresholds (≥80%)
└── CLAUDE.md                          # project-specific guidance for Claude Code
```

### Data model

```
User ──── Article (author)
             ├── ArticleTag (join table) ── Tag
             └── Revision (full-body snapshot per save, authorId → User)
```

- **User** — `id`, `name`, `email`, `password` (bcrypt, never returned in API responses), `role` (viewer / editor / admin)
- **Article** — `id`, `title`, `slug` (URL-safe, auto-generated, unique), `content` (Markdown), `authorId`, `createdAt`, `updatedAt`
- **Tag** — `id`, `name`, `slug`
- **ArticleTag** — composite PK `(articleId, tagId)`, cascade-deletes on both sides
- **Revision** — full `content` snapshot appended on every save; never updated or deleted except when the parent article is deleted

### Role model

| Role | Permissions |
|---|---|
| `viewer` | Read articles, search, browse tags and revision history |
| `editor` | viewer + create articles, edit own articles, manage own tags |
| `admin` | editor + edit/delete any article, manage users, assign roles |

Roles are stored on `User` and default to `viewer` on registration. Only an admin can promote another user.

### Full-text search

PostgreSQL `tsvector` generated column with a GIN index over `title + content`. Queried via `prisma.$queryRaw` with parameterised tagged template literals — no string concatenation, no injection surface.

---

## Testing

132 tests across unit, integration, and component layers.

```
__tests__/
├── api/          # route handler tests (mocked Prisma + auth)
├── components/   # React Testing Library (happy-dom)
├── lib/          # pure-function unit tests
└── e2e/          # Playwright flows (login, create-article, search)
```

Coverage thresholds enforced in `vitest.config.ts`: lines ≥ 80%, functions ≥ 80%, branches ≥ 80%.

---

## Security

Key mitigations applied (full detail in `docs/SECURITY-AUDIT.md`):

- **XSS** — `renderMarkdown` whitelists link protocols (`http://`, `https://`, `/`, `#`); all other schemes stripped to plain text; double quotes in hrefs entity-encoded
- **Session secret** — server throws at startup in production if `NEXTAUTH_SECRET` is absent
- **Rate limiting** — login: 10 attempts/min/IP; register: 5 attempts/10min/IP → 429
- **Open redirect** — `?from=` must start with `/` and not `//`
- **Security headers** — CSP, HSTS (1 year), X-Frame-Options DENY, X-Content-Type-Options nosniff, Referrer-Policy, Permissions-Policy
- **Password exposure** — `password` field never selected in Prisma queries that feed API responses
- **Demo credentials** — hidden behind `process.env.NODE_ENV !== 'production'`

---

## Claude Code Slash Commands

Three custom commands are available when working in this project with Claude Code:

```
/deploy-check          pre-deployment checklist (13 steps, pass/fail table)
/security-scan         full security audit (10 categories, severity-sorted table)
/add-feature <name>    scaffold a new resource end-to-end (schema → validators → routes → tests)
```

---

## CI/CD

GitHub Actions pipeline at `.github/workflows/ci.yml`:

| Job | Steps | Triggers |
|---|---|---|
| `test` | tsc, lint, vitest coverage | push to main, PR to main |
| `build` | next build | after test passes |
| `security` | npm audit --audit-level=high | push to main, PR to main |

---

## MCP Integration

TeamWiki ships with a Filesystem MCP server configuration for bulk-importing existing Markdown documents. See `CLAUDE.md` Section 8 for setup and usage.

---

## API Reference

Full endpoint documentation with request/response examples: [`docs/API.md`](docs/API.md)
