-- Assessment 4 polish — age decay on semantic recall ranking (Amol follow-up F).
-- Keeps 90-day hard TTL filter; multiplies score by decay so fresher facts rank higher.
-- Does not weaken RLS; SECURITY INVOKER + auth.uid() unchanged.

CREATE OR REPLACE FUNCTION public.match_agent_semantic_memories(
  query_embedding extensions.vector(384),
  match_count integer DEFAULT 5
)
RETURNS TABLE (
  id uuid,
  kind text,
  content text,
  importance real,
  last_seen_at timestamptz,
  similarity double precision,
  score double precision
)
LANGUAGE sql
STABLE
SECURITY INVOKER
SET search_path = public, extensions
AS $$
  SELECT
    m.id,
    m.kind,
    m.content,
    m.importance,
    m.last_seen_at,
    (1 - (m.embedding_gte <=> query_embedding))::double precision AS similarity,
    (
      (
        (1 - (m.embedding_gte <=> query_embedding)) * 0.75
        + m.importance * 0.25
      )
      * GREATEST(
          0.5,
          1.0 - (
            EXTRACT(EPOCH FROM (now() - m.last_seen_at))
            / (90.0 * 86400.0)
          ) * 0.5
        )
    )::double precision AS score
  FROM public.agent_semantic_memories m
  WHERE m.user_id = auth.uid()
    AND m.embedding_gte IS NOT NULL
    AND m.last_seen_at >= (now() - interval '90 days')
  ORDER BY score DESC, m.last_seen_at DESC
  LIMIT GREATEST(1, LEAST(COALESCE(match_count, 5), 20));
$$;

COMMENT ON FUNCTION public.match_agent_semantic_memories(extensions.vector, integer) IS
  'A4 semantic recall: similarity + importance with age decay (0.5–1.0 over 90d); excludes rows older than 90 days. SECURITY INVOKER.';
