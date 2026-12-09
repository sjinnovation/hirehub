# HireHub: Assessment 4 submission write-up

**SJ Innovation** · Priya Das · Mentor: Amol — Tech Manager  
**Assessment:** Level 4 Capstone — **Memory Layer** (not Orchestration)  
**Report date:** 2026-12-02  
**Repo visibility:** Public — https://github.com/sjinnovation/hirehub  
**Code on `main`:** PR #28 merged (`3b31b9b`); Assessment 4 write-up updates on `main`  


Printable A3-style report: [`ASSESSMENT_4_SUBMISSION_REPORT.html`](./ASSESSMENT_4_SUBMISSION_REPORT.html).

HireHub’s Assessment 4 is a **finished** depth build on one advanced layer: durable multi-layer agent memory on the live product. The assistant learns seeker preferences across sessions, recalls them with semantic search, compacts long history without dropping key facts, and supports an explicit **forget me** path. Memory is written only through the Supervisor (never the browser). Free tools only (gte-small / pgvector). **Mentor closeout (Amol points 1–6) is complete** — see §7 and [`ASSESSMENT_4_AMOL_CLOSEOUT_REPLY.md`](./ASSESSMENT_4_AMOL_CLOSEOUT_REPLY.md).

| Link | URL |
|------|-----|
| Live app | https://hirehub-dev.vercel.app/ |
| Public repo | https://github.com/sjinnovation/hirehub |
| Release tag | [`assessment-4`](https://github.com/sjinnovation/hirehub/tree/assessment-4) |
| Demo video (3–5 min) | [Google Drive — A4 Memory demo](https://drive.google.com/drive/folders/1NyMryAISqh5_BIRth_D_L6TnXsQqLPnI?usp=drive_link) — Session1 → Session2 → forget-me → cold start |
| Decision Log | [`ASSESSMENT_4_DECISION_LOG.md`](./ASSESSMENT_4_DECISION_LOG.md) |
| Amol closeout reply | [`ASSESSMENT_4_AMOL_CLOSEOUT_REPLY.md`](./ASSESSMENT_4_AMOL_CLOSEOUT_REPLY.md) |
| Live evidence | [`ASSESSMENT_4_LIVE_UI_FULFILLMENT.md`](./ASSESSMENT_4_LIVE_UI_FULFILLMENT.md) · [`docs/evidence/a4-memory-smoke/`](./evidence/a4-memory-smoke/) |
| Before/after metrics | [`README.md`](../README.md#assessment-4--memory-layer-before--after) |
| Supabase project | `munqgybiuqpncxbgfvdp` |

### Submission checklist (DCT + brief)

| # | DCT / brief item | Status | Where |
|---|------------------|--------|--------|
| 1 | Live URL + **public** repo | **Delivered** | Table above |
| 2 | Memory layer end-to-end on live app | **Delivered** | §2 screenshots |
| 3 | Technical depth (recall, compaction, governance) | **Delivered** | §1 · §3 · §4 |
| 4 | Before/after numbers in README | **Delivered** | README A4 table · §3 |
| 5 | Memory governance & safety | **Delivered** | §4 · forget/cold SS |
| 6 | Decision Log | **Delivered** | Linked above |
| 7 | Write-up + 3–5 min demo | **Delivered** | This doc · Drive folder |
| 8 | `assessment-4` tag | **Delivered** | Table above |
| 9 | Mentor closeout (Amol 1–6) | **Delivered** | §7 · closeout reply |

---

## Brief requirements map (all five Memory Layer items)

| # | Brief requirement | Evidence in this pack |
|---|-------------------|------------------------|
| 1 | Durable multi-layer memory (working + episodic + semantic); Supervisor-only writes; Session1→Session2 trace | §1 schema + §2 Session1/Session2 screenshots |
| 2 | Semantic recall into context; side-by-side warm vs cold | §2 Session2 (warm) vs cold-after-forget screenshots |
| 3 | Compaction; token reduction + fact fidelity | §3 table · README · `npm run a4:memory-eval` |
| 4 | PII-on-write, RLS, write policy, forget-me delete that clears recall | §4 · forget confirm/success SS · cold SS proves recall cleared |
| 5 | Product better with numbers in README | §3 · README Assessment 4 section |

---

## 1. What shipped (Memory Layer)

- **Working / Path B:** durable `agent_sessions` hydrate/persist (JWT + RLS)
- **Episodic:** `agent_memory_events` per-user event log
- **Semantic:** `agent_semantic_memories` + `match_agent_semantic_memories` (gte-small 384-d), top-k=5 inject into Supervisor
- **Compaction:** rolling redacted summary when session blob exceeds budget
- **Governance:** PII redaction on write, write-policy allow-list, own-row RLS, Settings **Forget my agent memory**, account-delete also clears memory tables
- **Discovery polish:** location broaden when no local matches; vague “find jobs” clarifies when memory is empty; forget-me also clears browser chat History
- **Proof harness:** `npm run a4:memory-eval`, `npm run a4:recall-trace`, `src/test/a4-memory-layer.test.ts`

**Schema (migrations):**

- Path B sessions: [`supabase/migrations/20261106120000_proposed_0027_agent_sessions.sql`](../supabase/migrations/20261106120000_proposed_0027_agent_sessions.sql)
- Episodic + semantic + RLS + `match_agent_semantic_memories`: [`supabase/migrations/20261123180000_a4_agent_memory_layers.sql`](../supabase/migrations/20261123180000_a4_agent_memory_layers.sql) (header marked **APPLIED** on live `munqgybiuqpncxbgfvdp`)
- Semantic TTL (90-day): [`supabase/migrations/20261202120000_a4_semantic_ttl_filter.sql`](../supabase/migrations/20261202120000_a4_semantic_ttl_filter.sql)
- Episodic append-only (no UPDATE): [`supabase/migrations/20261202121000_a4_episodic_append_only.sql`](../supabase/migrations/20261202121000_a4_episodic_append_only.sql)
- Semantic age decay on ranking: [`supabase/migrations/20261202140000_a4_semantic_age_decay.sql`](../supabase/migrations/20261202140000_a4_semantic_age_decay.sql)

Decision Log (why Memory, trade-off, cut & reflect): [`ASSESSMENT_4_DECISION_LOG.md`](./ASSESSMENT_4_DECISION_LOG.md).

Capstone scope is **one layer deep (Memory)** on the live HireHub seeker assistant. Both roles share Settings **Forget my agent memory**.

---

## 2. Live proof — Session1 → Session2 → forget-me → cold

**App:** https://hirehub-dev.vercel.app/ · **Primary demo role:** Job Seeker  

| Step | Action | Result |
|------|--------|--------|
| Auth gate | `/settings` while logged out | Redirects to `/auth` |
| Session 1 | `/seeker/assistant` — “I know React. Find suitable jobs for me” | Preferences learned; **2** React-matched jobs; durable memory written |
| Session 2 | New chat — “finds jobs for me” (no skills re-stated) | Recalled React; **2** jobs with **Matches your React skills** |
| Forget me | Settings → **Forget my agent memory** | Live toast: removed **2** sessions / **7** events / **2** facts; local threads cleared |
| Cold start | New chat — “find jobs for me” | No React personalization; clarify for role / skill / location |
| Recruiter Settings | Forget-me control as recruiter | Present and available |

### Demo screenshots (live)

**Session 1 — learn**

![Session 1 learn — I know React. Find suitable jobs for me](./evidence/a4-memory-smoke/10-demo-session1-learn-react.png)

**Session 2 — durable recall** (new chat; vague ask; React from server memory)

![Session 2 recall — finds jobs for me with Matches your React skills](./evidence/a4-memory-smoke/11-demo-session2-recall-finds.png)

**Forget me — confirm**

![Forget confirm dialog](./evidence/a4-memory-smoke/12-demo-forget-confirm.png)

**Forget me — success** (server delete counts + local History cleared)

![Forget success toast](./evidence/a4-memory-smoke/13-demo-forget-success.png)

**Cold start — after forget** (same vague ask; memory cleared)

![Cold start after forget](./evidence/a4-memory-smoke/14-demo-cold-after-forget.png)

Evidence folder: [`docs/evidence/a4-memory-smoke/`](./evidence/a4-memory-smoke/) · narrative: [`ASSESSMENT_4_LIVE_UI_FULFILLMENT.md`](./ASSESSMENT_4_LIVE_UI_FULFILLMENT.md).

---

## 3. Measured before/after (README)

Reproducible offline harness (also surfaced in README — brief item 5):

| Metric | Before (cold / raw) | After (warm / compact) |
|--------|--------------------:|-----------------------:|
| Clarifying signals | 2 | 1 |
| Personalization lift | — | **50%** fewer clarify signals |
| Context tokens (session blob) | 519 | 277 (**46.6%↓**) |
| Fact fidelity after compact | — | **pass** (3/3 dropped-turn facts) |
| Ideal-term overlap | 0.00 | 0.13 |
| Location replace / forget measured | — | **pass** |

```sh
npm run a4:memory-eval
npm run a4:recall-trace
npm test -- src/test/a4-memory-layer.test.ts
```

---

## 4. Governance & safety

| Control | Evidence |
|---------|----------|
| Supervisor-only writes | `supervisor-memory-layer` + seeker/recruiter entrypoints |
| PII on write | Redaction in semantic/episodic upsert + session payload · covered in `a4-memory-layer` tests |
| Own-row RLS | Live policies on three memory tables · schema migration above |
| Write policy | Allow-list kinds/events · [`ASSESSMENT_4_PHASE4_GOVERNANCE.md`](./ASSESSMENT_4_PHASE4_GOVERNANCE.md) |
| Forget me | Settings UI → `forgetMyAgentMemory` · screenshots in §2 (delete counts + cold recall) |
| Account delete | Clears `agent_sessions` / `agent_memory_events` / `agent_semantic_memories` |

Notes: [`ASSESSMENT_4_PHASE4_GOVERNANCE.md`](./ASSESSMENT_4_PHASE4_GOVERNANCE.md), [`ASSESSMENT_4_PHASE3_COMPACTION.md`](./ASSESSMENT_4_PHASE3_COMPACTION.md).

---

## 5. Demo and credentials

| Item | Detail |
|------|--------|
| Live app | https://hirehub-dev.vercel.app/ |
| Demo video | [Google Drive — A4 Memory demo](https://drive.google.com/drive/folders/1NyMryAISqh5_BIRth_D_L6TnXsQqLPnI?usp=drive_link) — 3–5 min walkthrough |
| Tag | [`assessment-4`](https://github.com/sjinnovation/hirehub/tree/assessment-4) |
| Admin / Recruiter / Job Seeker | Shared via Dev Control Tower / DM only |

Emails and passwords are **not** published in this report.

---

## 6. How to reproduce

```sh
npm test -- src/test/a4-memory-layer.test.ts
npm run a4:memory-eval
npm run a4:recall-trace
```

Live: open https://hirehub-dev.vercel.app/ as Job Seeker — Session1 learn → Session2 recall → Forget me → cold start.

---

## 7. Mentor closeout (Amol feedback) — all six done

Shipped on `main` via PR #28 (`3b31b9b`). Same reply also in [`ASSESSMENT_4_AMOL_CLOSEOUT_REPLY.md`](./ASSESSMENT_4_AMOL_CLOSEOUT_REPLY.md).

### 7.1 Reply to Amol (full text)

Hi Amol — all six fixes are done. Summary:

**1. Real eval harness**  
`npm run a4:memory-eval` now runs via `node --import tsx` and imports real `compaction.ts`, `fact-extract.ts`, and in-memory semantic/episodic stores. README numbers regenerated from that run. `forgetMeClearsRecall` is measured from `deleteAllForUser` + empty recall (not hard-coded).

**2. Dropped-turn fidelity**  
Compaction folds facts from turns that will be dropped into the summary. New `droppedTurnFidelityCheck` asserts those facts without relying on structured skills/locations. Tests cover pass + intentional fail.

**3. Replace + expiry**  
`location` / `target_role` are singleton kinds (newer value supersedes). Session primary location is latest-wins. Semantic recall TTL = 90 days on `last_seen_at` (in-memory filter + migration `20261202120000_a4_semantic_ttl_filter.sql` for `match_agent_semantic_memories`).

**4. Migration header**  
`20261123180000_a4_agent_memory_layers.sql` header marked **APPLIED** on live `munqgybiuqpncxbgfvdp` (confirmed via forget counts + live Session1→Session2 recall). Docs aligned in governance notes.

**5. Episodic append-only**  
Migration `20261202121000_a4_episodic_append_only.sql` drops UPDATE policy and revokes UPDATE for authenticated; SELECT/INSERT/DELETE kept for forget. Docs updated.

**6. Cleanup**  
Removed root `Untitled`; package name renamed to `hirehub`.

**Live SQL (applied on `munqgybiuqpncxbgfvdp`):**  
- `20261202120000_a4_semantic_ttl_filter.sql` (90-day TTL)  
- `20261202121000_a4_episodic_append_only.sql` (no UPDATE)  
- `20261202140000_a4_semantic_age_decay.sql` (age decay ranking)  

Reproduce: `npm test -- src/test/a4-memory-layer.test.ts` · `npm run a4:memory-eval`

### 7.2 Status table

| # | Mentor ask | Status | Evidence |
|---|------------|--------|----------|
| 1 | Real eval harness (not hard-coded metrics) | **Done** | §7.1 · `npm run a4:memory-eval` |
| 2 | Dropped-turn fidelity | **Done** | §7.1 · `droppedTurnFidelityCheck` + tests |
| 3 | Replace + expiry | **Done** | §7.1 · singleton kinds + TTL migration |
| 4 | Migration header APPLIED on live | **Done** | §7.1 · live `munqgybiuqpncxbgfvdp` |
| 5 | Episodic append-only | **Done** | §7.1 · `20261202121000_a4_episodic_append_only.sql` |
| 6 | Cleanup | **Done** | §7.1 · no `Untitled`; package `hirehub` |

**Also shipped (beyond mentor closeout):** memory transparency UI, CI `a4:memory-eval` gate, `?memoryDebug=1` chip, age decay / touch-on-recall, stronger fact-extract goldens, `recruiter_rubric` singleton parity, non-PII memory counters — see [`ASSESSMENT_4_POST_CLOSEOUT_BACKLOG.md`](./ASSESSMENT_4_POST_CLOSEOUT_BACKLOG.md) and [`ASSESSMENT_4_DECISION_LOG.md`](./ASSESSMENT_4_DECISION_LOG.md).
