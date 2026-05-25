Run a focused security audit of the TeamWiki codebase. Examine every category below. For each finding report: **file**, **line**, **severity** (critical / high / medium / low), **category**, **description**, and **recommended fix**. Produce a summary table at the end sorted by severity descending.

Severity definitions:
- **critical** — directly exploitable; auth bypass, data exfiltration, or RCE
- **high** — significant impact under realistic conditions; fix before any deployment
- **medium** — requires specific conditions; fix before production
- **low** — defence-in-depth; fix when convenient

---

## Category 1 — API route authentication and authorisation

Read every file under `app/api/`. For each exported HTTP handler:

1. Verify the first executed statement is `await requireRole(...)`. The only exempt paths are `/api/auth/login` and `/api/auth/register`.
2. Verify that `requireRole` is called with the **minimum** correct role:
   - Read-only data → `'viewer'`
   - Create / edit own content → `'editor'`
   - Admin operations (user management, bulk import, delete any) → `'admin'`
3. For `PUT /api/articles/[id]`: verify the ownership check — editors may only edit their own articles. Look for `isAdmin || isOwner` logic; flag if missing.
4. For admin routes under `app/api/admin/`: verify every handler calls `requireRole('admin')`.

Severity: **critical** for missing auth on mutation routes; **high** for wrong minimum role.

---

## Category 2 — Password and sensitive field exposure

For every `NextResponse.json(...)` call in API routes, check that the object does **not** include:
- `password` field on any `User` object
- The full session object

Look for patterns where a Prisma `user.findUnique` result is returned without stripping `password`. TeamWiki's correct pattern is to use `select: { id, name, email, role, createdAt }` (never `password`) in Prisma queries, or to destructure: `const { password: _pw, ...safe } = created`.

Severity: **critical** if raw `password` hash appears in any API response.

---

## Category 3 — Input validation

For every POST, PUT, and PATCH handler, verify:
1. Input is parsed through a **Zod schema** (`lib/validators.ts`) via `.safeParse()` before use.
2. On parse failure, the handler returns `400` with `{ error: string }` immediately.
3. The `role` field is **never** accepted from request body in any route except `PATCH /api/admin/users/[id]` (where it is explicitly validated against the `Role` enum).
4. No route spreads `req.body` or `body` directly into a Prisma `create` or `update` call.

Severity: **high** for role/privilege escalation; **medium** for missing required-field validation.

---

## Category 4 — Injection vulnerabilities

**SQL injection:**
Search for raw SQL strings that include user input:

```bash
grep -rn "\$queryRaw\|\$executeRaw" \
  --include="*.ts" \
  --exclude-dir=node_modules \
  app/ lib/
```

For each `$queryRaw` call, verify:
- The query uses **tagged template literals** (Prisma parameterises these automatically): `` prisma.$queryRaw`...${userInput}...` ``
- No string concatenation like `prisma.$queryRaw("SELECT ... WHERE id = " + id)`

**XSS in Markdown rendering:**
Read `lib/markdown.ts`. Verify that `renderMarkdown()`:
- Calls `esc()` to HTML-encode `<`, `>`, `&` before processing inline content
- Validates link `href` values — only `http://`, `https://`, `/`, and `#` are rendered as `<a>` tags; `javascript:`, `data:`, and other schemes must be stripped to plain text
- Encodes `"` in href values to `&quot;` to prevent attribute injection

Severity: **critical** for SQL injection; **high** for XSS.

---

## Category 5 — Session and secret management

1. Read `lib/auth.ts`. Verify:
   - `NEXTAUTH_SECRET` is read from `process.env`, not hardcoded
   - The module throws an error in production if `NEXTAUTH_SECRET` is absent (not silently uses a fallback)
   - Cookie options set `httpOnly: true` and `secure: true` in production

2. Read `.env.example`. Verify it documents `DATABASE_URL`, `TEST_DATABASE_URL`, and `NEXTAUTH_SECRET` with placeholder values (not real secrets).

3. Search source for any hardcoded secret-like values:

```bash
grep -rn \
  -e "secret.*['\"][a-zA-Z0-9+/=]\{16,\}['\"]" \
  -e "password.*['\"][^'\"]\{6,\}['\"]" \
  --include="*.ts" --include="*.tsx" \
  --exclude-dir=node_modules --exclude-dir=__tests__ \
  lib/ app/api/
```

Flag any literal that is not a Bcrypt test hash or a `?? 'dev-...'` fallback that throws in production.

Severity: **critical** for production secrets in source; **high** for missing production guard.

---

## Category 6 — Rate limiting

Verify that `lib/rateLimit.ts` exists and is imported in both `app/api/auth/login/route.ts` and `app/api/auth/register/route.ts`. Confirm:
- Login: limit ≤ 10 attempts per minute per IP
- Register: limit ≤ 5 attempts per 10 minutes per IP
- Both return **429** on limit exceeded

Check that no other high-value endpoint (e.g. `/api/import`) is exposed to uncontrolled request rates by non-admin callers. (`/api/import` is admin-only, so rate limiting there is less critical.)

Severity: **high** for missing rate limiting on login; **medium** for register.

---

## Category 7 — Open redirect

Read `app/(auth)/login/page.tsx`. Verify the `from` query parameter redirect is sanitised:
- `from` must start with `/`
- `from` must **not** start with `//` (protocol-relative URL)
- Any value that fails these checks must fall back to `/articles`

Severity: **medium** if redirect is unvalidated.

---

## Category 8 — HTTP security headers

Read `next.config.ts`. Verify all six headers are set for `source: '/(.*)'`:

| Header | Minimum acceptable value |
|--------|--------------------------|
| `X-Frame-Options` | `DENY` |
| `X-Content-Type-Options` | `nosniff` |
| `Referrer-Policy` | `strict-origin-when-cross-origin` |
| `Content-Security-Policy` | Any value containing `default-src 'self'` |
| `Strict-Transport-Security` | Any value with `max-age` ≥ 31536000 |
| `Permissions-Policy` | Any value restricting `camera`, `microphone`, `geolocation` |

Severity: **high** if CSP is missing; **medium** if HSTS is missing; **low** for the others.

---

## Category 9 — Middleware route protection

Read `middleware.ts`. Verify:
1. The matcher pattern covers all pages except `_next/static`, `_next/image`, and `favicon.ico`
2. Public pages list is limited to `/login` and `/register`
3. The middleware redirects unauthenticated users to `/login?from=<path>` for page routes
4. API routes pass through (auth is handled by `requireRole` inside each handler)

Note any page route that is reachable without authentication because it was accidentally added to `PUBLIC_PAGES`.

Severity: **high** for any protected page accessible without auth.

---

## Category 10 — Dependency vulnerabilities

```bash
npm audit --audit-level=moderate
```

Report every finding. For each HIGH or CRITICAL issue, include the package, affected range, CVE, and the upgrade path. Note accepted risks with justification (e.g. transitive deps locked by a framework version).

---

## Final report

Output all findings as a markdown table:

| # | Severity | Category | File | Line | Description | Fix |
|---|----------|----------|------|------|-------------|-----|

After the table:
1. **Blockers** — list every critical and high finding that must be fixed before deployment.
2. **Recommended** — list medium findings.
3. **Optional hardening** — list low findings.

If no findings above low severity exist, state: "No critical or high severity vulnerabilities found."
