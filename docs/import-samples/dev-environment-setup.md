# Developer Environment Setup

Get the project running on your machine in under 10 minutes.

## Prerequisites

- Node.js 20+ (use `nvm` or `fnm`)
- PostgreSQL 15+ running locally
- Git

## First-time setup

```bash
# Clone the repo
git clone <repo-url>
cd my-capstone

# Copy environment config
cp .env.example .env
# Edit .env — set DATABASE_URL, TEST_DATABASE_URL, NEXTAUTH_SECRET

# Install dependencies
npm install

# Apply the database schema and seed sample data
npx prisma migrate dev --name init
npx prisma db seed

# Start the dev server
npm run dev
```

Open `http://localhost:3000`. You should be redirected to `/login`.

## Seed accounts

| Email | Password | Role |
|-------|----------|------|
| alice@example.com | password123 | admin |
| bob@example.com | password123 | editor |
| carol@example.com | password123 | viewer |

## Running tests

```bash
npm test               # unit + integration
npm run test:coverage  # with coverage report
npm run test:e2e       # Playwright end-to-end
```
