# Assessment 4 — post-closeout backlog (impressive follow-ups)

Amol points 1–6 are the closeout bar. Ship these **after** closeout verification as a separate tranche (do not block Thursday reply).

| # | Idea | Status |
|---|------|--------|
| 1 | Memory transparency UI (Settings / assistant drawer) — list kind/content/last_seen + per-fact forget | **Done** |
| 2 | CI gate: `a4:memory-eval` + `a4-memory-layer` tests on PR | **Done** |
| 3 | Demo recall trace chip (`?memoryDebug=1`) | **Done** (+ non-PII counter strip) |
| 4 | Importance decay + touch-on-recall (`last_seen_at` bump when injected) | **Done** |
| 5 | Stronger fact extract patterns + golden tests | **Done** (expanded phrases + table goldens) |
| 6 | Recruiter `recruiter_rubric` singleton replace parity | **Done** (role-gated extract → upsert replace test) |
| 7 | Auto markdown eval table beside JSON for DCT paste | **Done** (metrics table in eval `.md`) |
| 8 | Structured server counters (no PII) | **Done** (process-local; eval md + unit + memoryDebug) |

## Ops still on you

1. ~~`git push origin main`~~ — **Done** (PR #28 merged; `main` @ `3b31b9b` on GitHub + Vercel).
2. Send Amol closeout reply (`docs/ASSESSMENT_4_AMOL_CLOSEOUT_REPLY.md`) if not already sent.
3. Optional: commit updated Assessment 4 submission docs (§7 Amol closeout) when you ask the agent to commit.

## Local E2E (never commit secrets)

See `docs/ASSESSMENT_4_LOCAL_E2E.md`. Do **not** add `E2E_*` to CI.

## Constraint

Keep HireHub intact — no rewrite, no auth/RLS weakening, no secret exposure. Prefer minimal targeted PRs per item.

**Deferred:** Admin UX polish; recruiter agent monolith split; orchestration/paid APIs; Drizzle dual-tree.
