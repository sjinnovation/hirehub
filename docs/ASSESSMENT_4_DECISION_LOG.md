# Assessment 4 — Decision Log

**Intern:** Priya Das · **Product:** HireHub · **Date:** 2026-11-30

## Chosen: Memory (not Orchestration)

HireHub’s Assessment 3 stack already pointed at durable Path B (`agent_sessions`) beside ephemeral Path A, with PII redaction and gte-small/pgvector in-repo. The A4 brief titles **The Memory Layer** and scores recall, compaction, and forget-me — so finishing working + episodic + semantic memory is the path that fits this product and the one-week depth bar. Orchestration (DAG planner, crash-resume executor, parallel hiring pipeline) would be a separate greenfield layer; Memory is also the foundation any future orchestrator would need. Capstone rule: one layer deep — we chose Memory.

## Design: hard trade-off — recall quality vs context budget

We retrieve **top-k=5** semantic memories (similarity × recency × importance), inject a compact “Known about this user” block into Supervisor context, and **roll up** long transcripts into a redacted session `summary` instead of dumping full turn history. That keeps personalization high without blowing the session JSON / prompt budget. Full-history dumps and unlimited semantic hits were refused. Singleton kinds (`location`, `target_role`) supersede older values; semantic recall TTL is 90 days on `last_seen_at`. README before/after (real-module harness): context tokens **519 → 277**, dropped-turn fidelity **3/3**.

## Cut & reflect

- **Scoped out (by design):** LangGraph/Temporal hiring DAG; paid embedding APIs; rebuilding Path A; a second depth layer.
- **Delivered:** Supervisor-only writes across Path B + episodic + semantic, forget-me that clears recall (with cold-start proof), and measured before/after numbers in the README.
- **Mentor closeout (Amol 1–6):** Real eval harness, dropped-turn fidelity, singleton replace + 90-day TTL, APPLIED migration header on live, episodic append-only, cleanup — all **done** (see `ASSESSMENT_4_AMOL_CLOSEOUT_REPLY.md` / submission §7).
- **Still out of A4 scope:** Orchestration DAG; paid embedding APIs; admin UX / agent monolith split.

## Post-closeout polish (shipped)

- Settings **What HireHub remembers** + per-fact delete; Forget all unchanged
- CI runs `a4:memory-eval` (real modules) after unit tests; markdown artifact beside JSON
- Demo recall chip via `?memoryDebug=1` on seeker assistant
- Stronger location/role change extract; `recruiter_rubric` singleton; touch-on-recall; age decay on ranking
- Process-local memory counters (no PII) in eval output
- Still **Memory layer only** — no Orchestration scope creep
