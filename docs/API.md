# TeamWiki API Reference

All endpoints are under `/api/`. Authentication uses an HTTP-only session cookie (`teamwiki-session`) set by `POST /api/auth/login`. Every protected endpoint calls `requireRole` as its first statement and returns 401 or 403 before touching the database.

**Base URL (development):** `http://localhost:3000`

---

## Contents

- [Authentication](#authentication)
- [Articles](#articles)
- [Search](#search)
- [Tags](#tags)
- [Admin](#admin)
- [Import (MCP)](#import-mcp)
- [Error responses](#error-responses)
- [Role reference](#role-reference)

---

## Authentication

### POST /api/auth/register

Create a new account. New users receive the `viewer` role.

**Rate limit:** 5 attempts per 10 minutes per IP.

**Request body:**

```json
{
  "name": "Jane Smith",
  "email": "jane@example.com",
  "password": "supersecret"
}
```

| Field | Required | Constraints |
|---|---|---|
| `name` | yes | 1–100 characters |
| `email` | yes | valid email format |
| `password` | yes | 8–100 characters |

**201 Created**

```json
{
  "item": {
    "id": "clxyz123",
    "name": "Jane Smith",
    "email": "jane@example.com",
    "role": "viewer",
    "createdAt": "2026-05-26T10:00:00.000Z"
  }
}
```

**400** — validation failure (missing/invalid field)
**409** — email already in use
**429** — rate limit exceeded

---

### POST /api/auth/login

Exchange credentials for a session cookie.

**Rate limit:** 10 attempts per minute per IP.

**Request body:**

```json
{
  "email": "alice@example.com",
  "password": "password123"
}
```

**200 OK** — sets `teamwiki-session` HTTP-only cookie

```json
{
  "item": {
    "id": "clxyz123",
    "name": "Alice",
    "email": "alice@example.com",
    "role": "admin"
  }
}
```

**400** — validation failure
**401** — invalid credentials
**429** — rate limit exceeded

---

### GET /api/auth/me

Return the currently authenticated user. Useful for bootstrapping client-side session state.

**Minimum role:** any authenticated user

**200 OK**

```json
{
  "item": {
    "id": "clxyz123",
    "name": "Alice",
    "email": "alice@example.com",
    "role": "admin"
  }
}
```

**401** — not authenticated

---

### POST /api/auth/logout

Destroy the session cookie.

**200 OK**

```json
{ "message": "logged out" }
```

---

## Articles

### GET /api/articles

List all articles ordered by most recently updated.

**Minimum role:** `viewer`

**200 OK**

```json
{
  "items": [
    {
      "id": "clxyz123",
      "title": "Git Best Practices",
      "slug": "git-best-practices",
      "content": "# Git Best Practices\n\n...",
      "authorId": "cluser1",
      "createdAt": "2026-05-26T10:00:00.000Z",
      "updatedAt": "2026-05-26T12:00:00.000Z",
      "author": { "id": "cluser1", "name": "Alice" },
      "tags": [
        { "articleId": "clxyz123", "tagId": "cltag1", "tag": { "id": "cltag1", "name": "git", "slug": "git" } }
      ]
    }
  ],
  "total": 1
}
```

**401** — not authenticated

---

### POST /api/articles

Create a new article. The slug is auto-generated from the title and is not editable by the client. An initial revision is created atomically in the same transaction.

**Minimum role:** `editor`

**Request body:**

```json
{
  "title": "Git Best Practices",
  "content": "# Git Best Practices\n\nAlways write clear commit messages.",
  "tagIds": ["cltag1", "cltag2"]
}
```

| Field | Required | Constraints |
|---|---|---|
| `title` | yes | 1–200 characters |
| `content` | yes | 1–50,000 characters |
| `tagIds` | no | array of existing tag IDs (defaults to `[]`) |

**201 Created**

```json
{
  "item": {
    "id": "clxyz456",
    "title": "Git Best Practices",
    "slug": "git-best-practices",
    "content": "# Git Best Practices\n\n...",
    "authorId": "cluser1",
    "createdAt": "2026-05-26T10:00:00.000Z",
    "updatedAt": "2026-05-26T10:00:00.000Z",
    "author": { "id": "cluser1", "name": "Alice" },
    "tags": []
  }
}
```

**400** — validation failure
**401** — not authenticated
**403** — insufficient role (viewer)
**409** — title already exists (slug collision)

---

### GET /api/articles/[id]

Fetch a single article by ID.

**Minimum role:** `viewer`

**200 OK** — same shape as a single item in the list response

**401** — not authenticated
**404** — article not found

---

### PUT /api/articles/[id]

Update an article. All fields are optional — only provided fields are changed. When `content` is updated, the previous content is snapshot-ed as a new Revision before the update is applied. Tag replacement is atomic: providing `tagIds` replaces the full tag set.

**Minimum role:** `editor` (own articles); `admin` (any article)

**Request body (all fields optional, at least one required):**

```json
{
  "title": "Updated Title",
  "content": "Updated content here.",
  "tagIds": ["cltag3"]
}
```

**200 OK** — updated article in `{ item }` shape

**400** — validation failure (empty update body, empty title string)
**401** — not authenticated
**403** — editor attempting to edit another user's article
**404** — article not found

---

### DELETE /api/articles/[id]

Delete an article and all its revisions (cascade). This is destructive and irreversible.

**Minimum role:** `admin`

**200 OK**

```json
{ "message": "deleted", "item": { "id": "clxyz456" } }
```

**401** — not authenticated
**403** — non-admin
**404** — article not found

---

### GET /api/articles/[id]/revisions

List the revision history for an article. Returns metadata only (id, createdAt, author name, content length). The full `content` field is intentionally omitted to keep list payloads small — fetch the article directly to get current content.

**Minimum role:** `viewer`

**200 OK**

```json
{
  "items": [
    {
      "id": "clrev1",
      "createdAt": "2026-05-26T11:00:00.000Z",
      "authorId": "cluser1",
      "author": { "id": "cluser1", "name": "Alice" },
      "contentLength": 1420
    }
  ],
  "total": 1
}
```

**401** — not authenticated
**404** — article not found

---

## Search

### GET /api/search?q=\<query\>

Full-text search across article titles and content. Uses a PostgreSQL `tsvector` GIN index with `plainto_tsquery`. Results are ranked by relevance. Returns up to 20 results.

**Minimum role:** `viewer`

**Query parameters:**

| Parameter | Required | Description |
|---|---|---|
| `q` | yes | Search query string |

**Example:** `GET /api/search?q=git+commit`

**200 OK**

```json
{
  "items": [
    {
      "id": "clxyz123",
      "title": "Git Best Practices",
      "slug": "git-best-practices",
      "authorName": "Alice",
      "rank": 0.0759906
    }
  ],
  "total": 1
}
```

**400** — `q` parameter missing or empty
**401** — not authenticated

---

## Tags

### GET /api/tags

List all tags.

**Minimum role:** `viewer`

**200 OK**

```json
{
  "items": [
    { "id": "cltag1", "name": "git", "slug": "git" },
    { "id": "cltag2", "name": "api-design", "slug": "api-design" }
  ],
  "total": 2
}
```

**401** — not authenticated

---

### POST /api/tags

Create a new tag. The slug is auto-generated from the name.

**Minimum role:** `editor`

**Request body:**

```json
{ "name": "devops" }
```

| Field | Required | Constraints |
|---|---|---|
| `name` | yes | 1–50 characters |

**201 Created**

```json
{
  "item": { "id": "cltag3", "name": "devops", "slug": "devops" }
}
```

**400** — validation failure
**401** — not authenticated
**403** — insufficient role
**409** — tag name already exists

---

### PUT /api/tags/[id]

Rename a tag.

**Minimum role:** `admin`

**Request body:**

```json
{ "name": "dev-ops" }
```

**200 OK**

```json
{
  "item": { "id": "cltag3", "name": "dev-ops", "slug": "dev-ops" }
}
```

**400** — validation failure
**401** — not authenticated
**403** — non-admin
**404** — tag not found

---

### DELETE /api/tags/[id]

Delete a tag. All `ArticleTag` join rows referencing this tag are cascade-deleted.

**Minimum role:** `admin`

**200 OK**

```json
{ "message": "deleted", "item": { "id": "cltag3" } }
```

**401** — not authenticated
**403** — non-admin
**404** — tag not found

---

## Admin

### GET /api/admin/users

List all users (excludes password hash).

**Minimum role:** `admin`

**200 OK**

```json
{
  "items": [
    {
      "id": "cluser1",
      "name": "Alice",
      "email": "alice@example.com",
      "role": "admin",
      "createdAt": "2026-05-26T09:00:00.000Z"
    }
  ],
  "total": 3
}
```

**401** — not authenticated
**403** — non-admin

---

### PATCH /api/admin/users/[id]

Update a user's role. The only field accepted is `role` — other fields are ignored to prevent mass-assignment.

**Minimum role:** `admin`

**Request body:**

```json
{ "role": "editor" }
```

| Field | Required | Constraints |
|---|---|---|
| `role` | yes | one of `viewer`, `editor`, `admin` |

**200 OK**

```json
{
  "item": {
    "id": "cluser2",
    "name": "Bob",
    "email": "bob@example.com",
    "role": "editor",
    "createdAt": "2026-05-26T09:00:00.000Z"
  }
}
```

**400** — invalid role value
**401** — not authenticated
**403** — non-admin
**404** — user not found

---

## Import (MCP)

### POST /api/import

Bulk-import a Markdown document. Designed for the Filesystem MCP workflow — invoked by Claude Code, not the UI. The operation is idempotent: importing the same title twice returns the existing article with `"skipped": true`.

**Minimum role:** `admin`

**Request body:**

```json
{
  "title": "Git Best Practices",
  "content": "# Git Best Practices\n\nAlways write descriptive commit messages...",
  "authorEmail": "alice@example.com"
}
```

| Field | Required | Description |
|---|---|---|
| `title` | yes | Article title; also used as the idempotency key |
| `content` | yes | Full Markdown body |
| `authorEmail` | no | Resolved to a User; falls back to the session admin if omitted or unknown |

**201 Created** — new article

```json
{
  "item": {
    "id": "clxyz789",
    "title": "Git Best Practices",
    "slug": "git-best-practices",
    "content": "# Git Best Practices\n\n...",
    "author": { "id": "cluser1", "name": "Alice" },
    "tags": [],
    "createdAt": "2026-05-26T10:00:00.000Z",
    "updatedAt": "2026-05-26T10:00:00.000Z"
  }
}
```

**200 OK** — article already existed (skipped)

```json
{
  "item": { /* existing article */ },
  "skipped": true
}
```

**400** — title or content missing
**401** — not authenticated
**403** — non-admin

---

## Error responses

All error responses follow the same shape:

```json
{ "error": "Human-readable description" }
```

| Status | Meaning |
|---|---|
| 400 | Validation failure — check `error` for the specific field/constraint |
| 401 | Not authenticated — no valid session cookie |
| 403 | Forbidden — authenticated but role is insufficient or not the resource owner |
| 404 | Resource not found |
| 409 | Conflict — duplicate title (articles/tags) or duplicate email (register) |
| 429 | Rate limit exceeded |
| 500 | Internal server error — details are logged server-side, not exposed to client |

---

## Role reference

| Role | GET articles | POST article | PUT own article | PUT any article | DELETE article | Admin routes |
|---|:---:|:---:|:---:|:---:|:---:|:---:|
| `viewer` | ✅ | ❌ | ❌ | ❌ | ❌ | ❌ |
| `editor` | ✅ | ✅ | ✅ | ❌ | ❌ | ❌ |
| `admin` | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ |
