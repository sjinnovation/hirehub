# Draft reply to Amol (Assessment 4 closeout)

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
