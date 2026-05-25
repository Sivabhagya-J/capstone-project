Scaffold a new TeamWiki feature end-to-end. The feature name and optional resource path are in: $ARGUMENTS

Parse $ARGUMENTS as: `<resource-name> [parent-resource]`

Examples:
- `comments` → standalone resource at `/api/comments`
- `comments article` → nested resource at `/api/articles/[id]/comments`
- `bookmarks` → standalone resource at `/api/bookmarks`

Work through every step below. Create all files. Do not skip steps.

---

## Step 1 — Confirm the plan

Before writing any files, print a one-paragraph summary:
- The resource name and URL path
- Which HTTP methods will be implemented (GET list, POST, GET single, PUT, DELETE)
- The minimum required role for each method (based on TeamWiki's RBAC: viewer=read, editor=create/edit-own, admin=edit-any/delete)
- The files that will be created

Wait for user confirmation only if $ARGUMENTS is ambiguous. Otherwise proceed immediately.

---

## Step 2 — Prisma schema

Open `prisma/schema.prisma` and add a new model for the resource. Follow these conventions:

```prisma
model ResourceName {
  id        String   @id @default(cuid())
  // ... resource fields
  createdAt DateTime @default(now())
  updatedAt DateTime @updatedAt

  // Relations — always explicit foreign keys + relation fields
  authorId  String
  author    User     @relation(fields: [authorId], references: [id])
}
```

Rules:
- String IDs via `@id @default(cuid())`
- Always include `createdAt` and `updatedAt`
- Never select `password` from `User` in any `include`
- Add cascade delete (`onDelete: Cascade`) on child records when the parent is deleted
- If this resource is nested under `Article`, add `articleId String` + relation

After editing the schema, run:

```bash
npx prisma migrate dev --name add-<resource-name>
```

If Prisma is not available or migration is skipped (e.g. the user is just prototyping), note that the migration step must be run before the feature can be used.

---

## Step 3 — Zod validators

Open `lib/validators.ts` and append two schemas:

```typescript
export const <ResourceName>CreateSchema = z.object({
  // required fields with sensible min/max constraints
  // optional fields use .optional()
  // never accept: id, createdAt, updatedAt, authorId, role
})

export const <ResourceName>UpdateSchema = z.object({
  // same fields as Create but all .optional()
  // must have at least one field defined — reject empty updates
}).refine(data => Object.keys(data).length > 0, {
  message: 'At least one field must be provided',
})
```

---

## Step 4 — API route: collection (`route.ts`)

Create `app/api/<resource-path>/route.ts`:

```typescript
import { NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getSession, requireRole } from '@/lib/auth'
import { <ResourceName>CreateSchema } from '@/lib/validators'

export async function GET(_req: Request) {
  const authError = await requireRole('viewer')
  if (authError) return authError

  try {
    const [items, total] = await Promise.all([
      prisma.<resourceName>.findMany({
        orderBy: { createdAt: 'desc' },
        include: { author: { select: { id: true, name: true } } },
      }),
      prisma.<resourceName>.count(),
    ])
    return NextResponse.json({ items, total })
  } catch {
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
}

export async function POST(req: Request) {
  const authError = await requireRole('editor')
  if (authError) return authError

  const session = await getSession()
  const body = await req.json().catch(() => null)
  const parsed = <ResourceName>CreateSchema.safeParse(body)
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? 'Validation error' },
      { status: 400 }
    )
  }

  try {
    const item = await prisma.<resourceName>.create({
      data: { ...parsed.data, authorId: session.user!.id },
      include: { author: { select: { id: true, name: true } } },
    })
    return NextResponse.json({ item }, { status: 201 })
  } catch {
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
}
```

Adapt method set and role as needed for the specific resource.

---

## Step 5 — API route: single item (`[id]/route.ts`)

Create `app/api/<resource-path>/[id]/route.ts`:

```typescript
import { NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getSession, requireRole } from '@/lib/auth'
import { <ResourceName>UpdateSchema } from '@/lib/validators'

type Ctx = { params: Promise<{ id: string }> }

export async function GET(req: Request, { params }: Ctx) {
  const authError = await requireRole('viewer')
  if (authError) return authError

  const { id } = await params
  const item = await prisma.<resourceName>.findUnique({
    where: { id },
    include: { author: { select: { id: true, name: true } } },
  })
  if (!item) return NextResponse.json({ error: '<ResourceName> not found' }, { status: 404 })
  return NextResponse.json({ item })
}

export async function PUT(req: Request, { params }: Ctx) {
  const authError = await requireRole('editor')
  if (authError) return authError

  const session = await getSession()
  const { id } = await params

  const existing = await prisma.<resourceName>.findUnique({ where: { id } })
  if (!existing) return NextResponse.json({ error: '<ResourceName> not found' }, { status: 404 })

  const isAdmin = session.user!.role === 'admin'
  const isOwner = existing.authorId === session.user!.id
  if (!isAdmin && !isOwner) {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
  }

  const body = await req.json().catch(() => null)
  const parsed = <ResourceName>UpdateSchema.safeParse(body)
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? 'Validation error' },
      { status: 400 }
    )
  }

  try {
    const item = await prisma.<resourceName>.update({
      where: { id },
      data: parsed.data,
      include: { author: { select: { id: true, name: true } } },
    })
    return NextResponse.json({ item })
  } catch {
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
}

export async function DELETE(req: Request, { params }: Ctx) {
  const authError = await requireRole('admin')
  if (authError) return authError

  const { id } = await params
  const existing = await prisma.<resourceName>.findUnique({ where: { id } })
  if (!existing) return NextResponse.json({ error: '<ResourceName> not found' }, { status: 404 })

  try {
    await prisma.<resourceName>.delete({ where: { id } })
    return NextResponse.json({ message: 'deleted', item: { id } })
  } catch {
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
}
```

---

## Step 6 — Integration tests

Create `__tests__/api/<resourceName>.test.ts` with full coverage of the new routes. Use the exact mock structure from existing test files:

```typescript
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { NextResponse } from 'next/server'

vi.mock('@/lib/auth', () => ({ getSession: vi.fn(), requireRole: vi.fn() }))
vi.mock('@/lib/prisma', () => ({
  prisma: {
    <resourceName>: {
      findMany: vi.fn(), findUnique: vi.fn(),
      create: vi.fn(), update: vi.fn(), delete: vi.fn(), count: vi.fn(),
    },
  },
}))

// Import handlers
// import { GET as list, POST as create } from '@/app/api/<resource-path>/route'
// import { GET as get, PUT as update, DELETE as del } from '@/app/api/<resource-path>/[id]/route'
```

Required test cases per handler:
| Handler | Required cases |
|---------|---------------|
| GET (list) | 200 happy path; 401 unauthenticated; 500 DB error |
| POST | 201 created; 400 missing required field; 403 wrong role; 500 DB error |
| GET (single) | 200 found; 404 not found |
| PUT | 200 updated; 400 invalid body; 403 non-owner non-admin; 404 not found; 500 DB error |
| DELETE | 200 deleted; 403 non-admin; 404 not found; 500 DB error |

Include at least 2 edge cases (e.g. empty string fields, Unicode input, boundary values).

---

## Step 7 — React component (optional, skip if backend-only)

If the feature needs a UI, create `app/components/<ResourceName>Card.tsx`:

```typescript
// 1. Imports
// 2. Props interface
// 3. Named function component
// 4. Default export at bottom

interface Props {
  item: {
    id: string
    // ... resource fields
    author: { id: string; name: string }
    createdAt: string
  }
}

function <ResourceName>Card({ item }: Props) {
  return (
    // Tailwind-styled card matching ArticleCard.tsx visual style
  )
}

export default <ResourceName>Card
```

---

## Step 8 — Final checklist

After creating all files, run:

```bash
npx tsc --noEmit && npm test
```

Report:
- Any TypeScript errors (must be zero before the scaffold is considered complete)
- Test results (all new tests must pass)
- Whether the new route is accessible via the middleware (it will be, since `/api/*` routes pass through and are guarded by `requireRole`)

Print a summary of every file created with its path.
