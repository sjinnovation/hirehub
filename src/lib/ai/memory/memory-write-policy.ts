/**
 * A4 explicit write policy — what Supervisor may persist into durable memory.
 * Browser never writes these tables directly.
 */

export const MEMORY_WRITE_POLICY = {
  allowedSemanticKinds: [
    "target_role",
    "location",
    "skill",
    "preference",
    "recruiter_rubric",
    "summary_fact",
  ] as const,
  /** Kinds where a newer value replaces older ones (primary truth). Skills stay multi-value. */
  singletonKinds: ["location", "target_role", "recruiter_rubric"] as const,
  /** Hard expiry for semantic recall: rows older than this (by last_seen_at) are filtered out. */
  semanticTtlDays: 90,
  allowedEventTypes: [
    "user_turn",
    "assistant_turn",
    "fact_learned",
    "session_summary",
    "forget",
  ] as const,
  neverPersist: [
    "raw_pii",
    "passwords",
    "tokens",
    "api_keys",
    "full_resume_text",
    "payment_data",
  ] as const,
  maxSemanticContentChars: 500,
  maxEpisodicSummaryChars: 1000,
  recallTopK: 5,
  compactTurnThreshold: 12,
  keepTurnsAfterCompact: 6,
} as const;

export type SemanticMemoryKind = (typeof MEMORY_WRITE_POLICY.allowedSemanticKinds)[number];
export type EpisodicEventType = (typeof MEMORY_WRITE_POLICY.allowedEventTypes)[number];
export type SingletonSemanticKind = (typeof MEMORY_WRITE_POLICY.singletonKinds)[number];

export function isAllowedSemanticKind(kind: string): kind is SemanticMemoryKind {
  return (MEMORY_WRITE_POLICY.allowedSemanticKinds as readonly string[]).includes(kind);
}

export function isAllowedEventType(type: string): type is EpisodicEventType {
  return (MEMORY_WRITE_POLICY.allowedEventTypes as readonly string[]).includes(type);
}

export function isSingletonSemanticKind(kind: string): kind is SingletonSemanticKind {
  return (MEMORY_WRITE_POLICY.singletonKinds as readonly string[]).includes(kind);
}

/** True when last_seen_at is older than semanticTtlDays (invalid dates treated as expired). */
export function isSemanticMemoryExpired(
  lastSeenAt: string,
  nowMs: number = Date.now(),
  ttlDays: number = MEMORY_WRITE_POLICY.semanticTtlDays,
): boolean {
  const seen = Date.parse(lastSeenAt);
  if (!Number.isFinite(seen)) return true;
  const ttlMs = Math.max(0, ttlDays) * 24 * 60 * 60 * 1000;
  return nowMs - seen > ttlMs;
}

/**
 * Age decay for recall ranking: 1.0 when fresh → 0.5 at TTL boundary.
 * Applied as a multiplier on (similarity/importance blend).
 */
export function ageDecayMultiplier(
  lastSeenAt: string,
  nowMs: number = Date.now(),
  ttlDays: number = MEMORY_WRITE_POLICY.semanticTtlDays,
): number {
  const seen = Date.parse(lastSeenAt);
  if (!Number.isFinite(seen)) return 0.5;
  const ageDays = Math.max(0, (nowMs - seen) / (24 * 60 * 60 * 1000));
  const ttl = Math.max(1, ttlDays);
  return Math.max(0.5, 1 - (ageDays / ttl) * 0.5);
}
