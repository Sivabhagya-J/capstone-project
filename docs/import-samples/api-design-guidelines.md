# API Design Guidelines

Standards for all HTTP APIs in this project.

## Response shapes

Every endpoint returns one of these shapes:

| Situation | Status | Body |
|-----------|--------|------|
| Single resource | 200 | `{ item: T }` |
| Collection | 200 | `{ items: T[], total: number }` |
| Created | 201 | `{ item: T }` |
| Error | 4xx/5xx | `{ error: string }` |

Never mix shapes. Never return `{ message }` for errors.

## Authentication

All endpoints (except `/api/auth/login` and `/api/auth/register`) require a valid session cookie. Return `401` for missing sessions, `403` for insufficient role.

## Validation

Validate inputs at the route handler using Zod. Return `400` with a human-readable `error` string for any validation failure.

## Idempotency

`PUT` and `DELETE` endpoints must be idempotent. Calling them twice with the same input produces the same result.
