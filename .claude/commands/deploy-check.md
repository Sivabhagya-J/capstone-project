Run a pre-deployment verification of the TeamWiki capstone. Work through every step below in order. Report a pass/fail summary table at the end. A single ❌ means the project is NOT ready to deploy.

---

## Step 1 — Dependencies

```bash
npm install
```

Fail if `npm install` exits non-zero. Report any peer-dependency warnings.

---

## Step 2 — Prisma client generation

```bash
npx prisma generate
```

Fail if generation fails (indicates schema errors). Then check migration status:

```bash
npx prisma migrate status
```

Report whether all migrations are applied. Warn (do not fail) if migrations are pending — they must be applied to the target database before the app starts.

---

## Step 3 — TypeScript type check

```bash
npx tsc --noEmit
```

Fail if any type errors are reported. Zero errors is the only acceptable outcome.

---

## Step 4 — Lint

```bash
npm run lint
```

Fail on any ESLint errors. Warnings are acceptable.

---

## Step 5 — Unit and integration tests with coverage

```bash
npm run test:coverage
```

Fail if any test fails OR if any coverage threshold is not met. The thresholds are enforced in `vitest.config.ts`:
- Lines ≥ 80%
- Functions ≥ 80%
- Branches ≥ 80%

Report the full coverage summary table.

---

## Step 6 — Production build

```bash
npm run build
```

Fail if `next build` exits non-zero. Confirm the `.next/` output directory exists after the build.

---

## Step 7 — Dependency security audit

```bash
npm audit --audit-level=high
```

Fail if any HIGH or CRITICAL vulnerability is found. List each finding with package name, severity, CVE, and recommended fix.

---

## Step 8 — Secret scan

Search source files for hardcoded credentials or fallback secrets:

```bash
grep -rn \
  -e "secret.*=.*['\"][^'\"]\{8,\}['\"]" \
  -e "password.*=.*['\"][^'\"]\{6,\}['\"]" \
  -e "apikey\|api_key" \
  --include="*.ts" --include="*.tsx" \
  --exclude-dir=node_modules --exclude-dir=.next \
  .
```

Flag any hardcoded credential that is not:
- A fallback that throws in production (like `lib/auth.ts`)
- A Prisma seed file hash
- A test fixture

Severity: **FAIL** for any real secret in source code.

---

## Step 9 — Environment variables

Check that every `process.env.*` reference in the codebase has a corresponding entry in `.env.example`:

```bash
grep -rh "process\.env\." \
  --include="*.ts" --include="*.tsx" \
  --exclude-dir=node_modules --exclude-dir=.next \
  . | grep -oP "process\.env\.\K[A-Z_]+" | sort -u
```

Required variables for TeamWiki:
- `DATABASE_URL` — PostgreSQL connection string
- `TEST_DATABASE_URL` — Separate test database
- `NEXTAUTH_SECRET` — Session signing secret, ≥ 32 characters

Warn for any variable read in source code that is not documented in `.env.example`.

---

## Step 10 — Security headers

Read `next.config.ts` and verify all six security headers are present:
- `X-Frame-Options`
- `X-Content-Type-Options`
- `Referrer-Policy`
- `Content-Security-Policy`
- `Strict-Transport-Security`
- `Permissions-Policy`

Fail if any of the first three are missing. Warn for any of the last three.

---

## Step 11 — Auth coverage on API routes

Read every file under `app/api/`. For each exported HTTP handler (`GET`, `POST`, `PUT`, `PATCH`, `DELETE`), verify:
1. The first statement calls `requireRole(...)` or `getSession()` (only `/api/auth/login` and `/api/auth/register` are exempt)
2. The handler returns immediately if the auth check returns a non-null response

Fail if any handler outside the auth exemption list skips the auth check.

---

## Step 12 — No debug artifacts

```bash
grep -rn "console\.log\|debugger;" \
  --include="*.ts" --include="*.tsx" \
  --exclude-dir=node_modules --exclude-dir=__tests__ \
  app/ lib/
```

Flag any `console.log` or `debugger` in production code (outside tests) as a warning.

---

## Step 13 — Demo credentials hidden in production

Read `app/(auth)/login/page.tsx` and verify the demo credentials hint is gated behind `process.env.NODE_ENV !== 'production'`. Fail if the credentials are rendered unconditionally.

---

## Final summary

Print this table:

| Check | Result | Notes |
|-------|--------|-------|
| Dependencies | ✅ / ❌ | |
| Prisma generate | ✅ / ❌ | |
| Prisma migrations | ✅ / ⚠️ | pending count |
| TypeScript | ✅ / ❌ | error count |
| Lint | ✅ / ❌ | error count |
| Tests | ✅ / ❌ | X/Y passing |
| Coverage | ✅ / ❌ | lowest metric % |
| Build | ✅ / ❌ | |
| npm audit | ✅ / ❌ | high/critical count |
| Secret scan | ✅ / ⚠️ | |
| Env vars | ✅ / ⚠️ | undocumented vars |
| Security headers | ✅ / ⚠️ | missing headers |
| API auth coverage | ✅ / ❌ | unguarded routes |
| Debug artifacts | ✅ / ⚠️ | count |
| Demo credentials | ✅ / ❌ | |

**READY TO DEPLOY** only if every row shows ✅. List every ❌ as a blocking issue with the file and line number that must be resolved before deployment.
