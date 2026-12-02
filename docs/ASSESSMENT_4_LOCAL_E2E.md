# Assessment 4 — local Playwright smokes (no CI secrets)

Authenticated e2e specs live under `e2e/`. They **skip** when credentials are unset (safe for CI).

## Required (local only)

Set in your shell or a **gitignored** `.env` / `.env.local` (never commit values):

| Variable | Purpose |
|----------|---------|
| `E2E_SEEKER_EMAIL` | Seeker account email |
| `E2E_SEEKER_PASSWORD` | Seeker password |
| `E2E_RECRUITER_EMAIL` | Optional — recruiter polish smokes |
| `E2E_RECRUITER_PASSWORD` | Optional — recruiter polish smokes |
| `E2E_BASE_URL` | Optional — default `http://127.0.0.1:8080` |
| `E2E_AUTH_PUBLIC` | Set `1` to run public auth route checks without seeker creds |

## Run

1. Once per machine: `npx playwright install` (downloads Chromium; required before first run).
2. Start the app (`npm run dev` or your usual command) so `E2E_BASE_URL` responds.
3. From repo root:

```bash
npx playwright test
```

Projects: **Desktop Chrome** (all except mobile-smoke) and **Mobile Chrome** (`e2e/mobile-smoke.spec.ts` only).

## Specs

- `e2e/auth-smoke.spec.ts`
- `e2e/assistant-smoke.spec.ts`
- `e2e/polish-smoke.spec.ts`
- `e2e/mobile-smoke.spec.ts`

## CI policy

Do **not** inject production or personal `E2E_*` into `.github/workflows/ci.yml`. Unit tests + `a4:memory-eval` + `npm run build` remain the CI gates.
