# Git Best Practices

A shared set of conventions for the engineering team.

## Branch naming

Use the format `<type>/<short-description>`:

- `feat/user-auth`
- `fix/login-redirect`
- `chore/update-deps`

## Commit messages

Follow Conventional Commits:

```
feat: add article revision history
fix: prevent password from appearing in register response
chore: upgrade prisma to 6.19
```

## Pull request checklist

- [ ] All tests pass locally (`npm test`)
- [ ] TypeScript compiles without errors (`npx tsc --noEmit`)
- [ ] At least one reviewer approved
- [ ] Branch is up to date with `main`

## Merging

We use **squash-and-merge** for feature branches. This keeps the `main` history linear and each commit maps to one PR.
