-- Assessment 4 closeout — episodic append-only (Amol point 5).
-- Removes UPDATE RLS so agent_memory_events matches append-only docs.
-- DELETE remains for forget-me / account-delete. Does not weaken SELECT/INSERT.

DROP POLICY IF EXISTS "own memory events update" ON public.agent_memory_events;

REVOKE UPDATE ON TABLE public.agent_memory_events FROM authenticated;
GRANT SELECT, INSERT, DELETE ON TABLE public.agent_memory_events TO authenticated;

COMMENT ON TABLE public.agent_memory_events IS
  'A4 episodic memory: append-only redacted per-user event log. INSERT/SELECT/DELETE only (no UPDATE). Written by Supervisor; cleared by forget-me / account-delete.';
