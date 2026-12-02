# Assessment 4 — post-closeout backlog (impressive follow-ups)

Amol points 1–6 are the closeout bar. Ship these **after** closeout verification as a separate tranche (do not block Thursday reply).

| # | Idea | Why impressive |
|---|------|----------------|
| 1 | Memory transparency UI (Settings / assistant drawer) — list kind/content/last_seen + per-fact forget | Governance wow + reviewer-visible honesty |
| 2 | CI gate: `a4:memory-eval` + `a4-memory-layer` tests on PR | Prevents fake harness regression |
| 3 | Demo recall trace chip (top-k similarity/score on Session2 warm) | Makes semantic layer visible in live demo |
| 4 | Importance decay + touch-on-recall (`last_seen_at` bump when injected) | Smarter than time-only TTL |
| 5 | Stronger fact extract patterns (“I moved to…”, “switching to backend”) + golden tests | Fewer missed preference changes |
| 6 | Recruiter `recruiter_rubric` singleton replace parity | Symmetric memory lifecycle |
| 7 | Auto markdown eval table beside JSON for DCT paste | Faster resubmission / re-score |
| 8 | Structured server counters (upserted / superseded / expired_filtered / compact_runs) — no PII | Production-grade observability |

## Constraint
Keep HireHub intact — no rewrite, no auth/RLS weakening, no secret exposure. Prefer minimal targeted PRs per item.
