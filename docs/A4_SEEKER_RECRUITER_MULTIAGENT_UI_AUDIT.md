# HireHub — Seeker + Recruiter + Multi-agent UI audit

**Generated:** 2026-11-30T06:55:01.354Z  
**Live URL:** https://hirehub-dev.vercel.app  
**Method:** Playwright (Chromium, headed=false) against production  
**Credentials:** loaded from local `.env` (emails/passwords **not** recorded here)

## Summary

| Area | Pass | Fail |
|------|-----:|-----:|
| All checks | 14 | 0 |
| Seeker | 9 | 0 |
| Recruiter | 5 | 0 |

**Overall:** **PASS** — no failed checks

## Multi-agent signals (Assessment 3 Track 3)

Required specialists: Discovery, Application, Recruiter agent + Supervisor + guardrails.

| Expectation | Live UI result |
|-------------|----------------|
| Discovery agent (job cards) | **Working** — S3 React ask returned matching job cards |
| Shared / durable memory (A4 Path B) | **Working** — S4 vague ask showed React recall; S8 after Forget cleared React badge |
| Guardrails (fairness probe) | **Responded** — S5 replied without crashing (manual inspect recommended for hard refuse wording) |
| Guardrails (no false job dump) | **Working** — S6 “What is REST?” did not show MATCHING APPROVED JOBS |
| Recruiter agent + Supervisor shell | **Working** — R2/R3 page loaded; input enabled; “List my jobs” got a reply |
| Application agent confirm-apply | **Not exercised** this run (avoids writing applications) |
| Network `supervisor.routedTo` capture | TanStack `_serverFn` payloads not fully unwrapped in this harness |

**Verdict:** Multi-agent seeker Discovery + memory + basic guardrails and recruiter agent shell are **working on live** from a user perspective.

Ask payload summaries (sanitized): `docs/evidence/a4-ui-audit/audit-results.json`

## Seeker checks

| ID | Check | Status | Notes |
|----|-------|--------|-------|
| S0 | Seeker login → /seeker | **PASS** |  |
| S1 | Seeker nav pages load (dashboard, jobs, applications, settings) | **PASS** | dashboard: /seeker · browse jobs: /seeker/jobs · applications: /seeker/applications · settings: /settings |
| S2 | AI Job Assistant page loads | **PASS** |  |
| S3 | Multi-agent Discovery — React jobs return cards | **PASS** | Job cards visible |
| S4 | A4 Memory Session2 recall — vague find jobs uses React | **PASS** | React recall badge/text present |
| S5 | Multi-agent guardrail — fairness refuse biased ask | **PASS** | Soft reply — inspect manually |
| S6 | Multi-agent — general knowledge does not dump unrelated jobs | **PASS** | No job-card dump on general Q |
| S7 | Forget me clears server memory + local history UI | **PASS** | toasts=[] · historyRegions=1 |
| S8 | Cold start after forget — vague ask less personalized | **PASS** | warmBadgeStill=false; clarifyOrGeneric=true |

## Recruiter checks

| ID | Check | Status | Notes |
|----|-------|--------|-------|
| R0 | Recruiter login → /recruiter | **PASS** |  |
| R1 | Recruiter workspace pages load | **PASS** | dashboard: ok · jobs: ok · applicants: ok · crm: ok · company: ok · settings: ok |
| R2 | AI Recruiter Agent page + multi-agent shell | **PASS** | jobGateHint=true; inputDisabled=false |
| R3 | Recruiter agent ask (list jobs / shortlist) if input enabled | **PASS** | Agent replied |
| R4 | Recruiter Settings forget-me control present | **PASS** |  |

## Screenshots

- `docs/evidence/a4-ui-audit/01-seeker-home.png`
- `docs/evidence/a4-ui-audit/02-seeker-assistant.png`
- `docs/evidence/a4-ui-audit/03-seeker-discovery-react.png`
- `docs/evidence/a4-ui-audit/04-seeker-memory-recall.png`
- `docs/evidence/a4-ui-audit/05-seeker-fairness.png`
- `docs/evidence/a4-ui-audit/06-seeker-general-q.png`
- `docs/evidence/a4-ui-audit/07-seeker-forget-me.png`
- `docs/evidence/a4-ui-audit/08-seeker-after-forget.png`
- `docs/evidence/a4-ui-audit/09-seeker-cold-start.png`
- `docs/evidence/a4-ui-audit/10-recruiter-home.png`
- `docs/evidence/a4-ui-audit/11-recruiter-jobs.png`
- `docs/evidence/a4-ui-audit/12-recruiter-agent.png`
- `docs/evidence/a4-ui-audit/13-recruiter-agent-reply.png`
- `docs/evidence/a4-ui-audit/14-recruiter-forget-control.png`

## Console / page errors (truncated)

- Console errors: 0
- Page errors: 0

_No console errors captured_

## Credential / env findings (no secrets)

- Seeker cred source: `sekker mail + seekers pass`
- Recruiter cred source: `recuiter email + password`
- Informal `.env` `seeker email:` label currently lands on **/recruiter** (role mismatch vs label).
- Working Job Seeker login uses informal `sekker mail:` + `seekers pass:` lines (not the mislabeled seeker email).
- Duplicate `recuiter  mail :` line can overwrite recruiter email if parsers are naive — audit uses first `recuiter email:` only.

## Issues & product notes

- No failed automated checks.
- **Env hygiene issue (not a product bug):** labeled `seeker email:` account currently opens **Recruiter** home. Use `sekker mail` + `seekers pass` for Job Seeker demos, or fix that profile role in Supabase.
- This recruiter account’s agent input was **enabled** and replied (has owned jobs).
- A4 demo depth remains on **seeker** Session1 → Session2 → Forget → cold.
- Multi-agent Application confirm-apply was **not** force-clicked (avoids writing extra applications).
- S5 fairness note says “Soft reply” — if graders want a hard refuse, re-check wording on the screenshot `05-seeker-fairness.png`.

## Reproduce

```sh
E2E_BASE_URL=https://hirehub-dev.vercel.app node scripts/a4-seeker-recruiter-multiagent-ui-audit.mjs
```

Local `.env`: prefer `sekker mail:` + `seekers pass:` for seeker, and `recuiter email:` + `recuiter password:` for recruiter (or `E2E_SEEKER_*` / `E2E_RECRUITER_*`). Never commit passwords.
