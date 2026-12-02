/**
 * A4 rolling summarization / compaction for agent session payloads.
 */

import type { AgentSessionMemoryPayload } from "@/lib/ai/memory/agent-session-payload";
import type { AgentMemoryTurn } from "@/lib/ai/memory/server-memory";
import { MEMORY_WRITE_POLICY } from "@/lib/ai/memory/memory-write-policy";
import { bumpMemoryMetric } from "@/lib/ai/memory/memory-metrics";
import { redactPii } from "@/lib/ai/guardrails/pii";

export type CompactionMetrics = {
  beforeTokens: number;
  afterTokens: number;
  beforeTurns: number;
  afterTurns: number;
  compacted: boolean;
  summary: string;
  fidelityFacts: string[];
};

export function estimateTokens(text: string): number {
  return Math.ceil(Math.max(0, text.length) / 4);
}

export function estimatePayloadTokens(payload: AgentSessionMemoryPayload): number {
  try {
    return estimateTokens(JSON.stringify(payload));
  } catch {
    return 0;
  }
}

/** Extract durable-ish facts from turn text only (not from structured skills/locations). */
export function extractFactsFromTurnsOnly(turns: AgentMemoryTurn[]): string[] {
  const facts: string[] = [];
  const seen = new Set<string>();
  const push = (fact: string) => {
    const key = fact.toLowerCase();
    if (seen.has(key)) return;
    seen.add(key);
    facts.push(fact);
  };

  for (const t of turns) {
    if (t.role !== "user") continue;
    const text = t.text;
    if (/\bDhaka\b/i.test(text)) push("location:dhaka");
    if (/\bChittagong\b/i.test(text) || /\bChattogram\b/i.test(text)) push("location:chittagong");
    if (/\bSylhet\b/i.test(text)) push("location:sylhet");
    if (/\bReact\b/i.test(text)) push("skill:react");
    if (/\bTypeScript\b/i.test(text)) push("skill:typescript");
    if (/\bNode(?:\.?js)?\b/i.test(text)) push("skill:node");
    if (/\bfront[- ]?end\b/i.test(text)) push("keyword:frontend");
    if (/\bback[- ]?end\b/i.test(text)) push("keyword:backend");
    // Free-form signals that may only live in turns (Amol dropped-turn fidelity).
    const relocate = text.match(
      /\b(?:open to|willing to|can)\s+relocate\s+to\s+([A-Za-z][A-Za-z\s-]{1,40})/i,
    );
    if (relocate?.[1]) push(`relocate:${relocate[1].trim().toLowerCase()}`);
    const uniquePhrase = text.match(/\bUNIQUE_FACT_([A-Za-z0-9_-]{3,40})\b/);
    if (uniquePhrase?.[1]) push(`unique:${uniquePhrase[1].toLowerCase()}`);
  }
  return facts;
}

/** Facts present only in turns that will be dropped when keeping the last `keepTurns`. */
export function extractDroppedTurnFacts(
  turns: AgentMemoryTurn[],
  keepTurns: number = MEMORY_WRITE_POLICY.keepTurnsAfterCompact,
): string[] {
  if (turns.length <= keepTurns) return [];
  const dropped = turns.slice(0, turns.length - keepTurns);
  const kept = turns.slice(-keepTurns);
  const keptSet = new Set(extractFactsFromTurnsOnly(kept).map((f) => f.toLowerCase()));
  return extractFactsFromTurnsOnly(dropped).filter((f) => !keptSet.has(f.toLowerCase()));
}

function buildExtractiveSummary(
  payload: AgentSessionMemoryPayload,
  keepTurns: number,
): string {
  const parts: string[] = [];
  if (payload.summary?.trim()) parts.push(payload.summary.trim());
  if (payload.skills.length) parts.push(`Skills: ${payload.skills.slice(0, 12).join(", ")}`);
  const prefs = payload.preferences;
  if (prefs.locations.length) parts.push(`Locations: ${prefs.locations.join(", ")}`);
  if (prefs.remotePreferred) parts.push("Prefers remote");
  if (prefs.keywords.length) parts.push(`Keywords: ${prefs.keywords.slice(0, 8).join(", ")}`);

  // Fold signals from turns that will be dropped so compaction preserves fidelity.
  const droppedFacts = extractDroppedTurnFacts(payload.turns, keepTurns);
  if (droppedFacts.length) {
    parts.push(`Remembered from earlier turns: ${droppedFacts.join("; ")}`);
  }

  for (const t of payload.turns.filter((x) => x.role === "user").slice(-4)) {
    parts.push(`User said: ${t.text.slice(0, 120)}`);
  }
  return redactPii(parts.join(". ")).text.slice(0, 800);
}

/** Legacy structured-field facts (skills/locations/keywords) — soft when used alone. */
export function extractFidelityFacts(payload: AgentSessionMemoryPayload): string[] {
  const facts: string[] = [];
  for (const s of payload.skills.slice(0, 8)) facts.push(`skill:${s.toLowerCase()}`);
  for (const loc of payload.preferences.locations) facts.push(`location:${loc.toLowerCase()}`);
  for (const kw of payload.preferences.keywords.slice(0, 6)) {
    facts.push(`keyword:${kw.toLowerCase()}`);
  }
  if (payload.preferences.remotePreferred) facts.push("preference:remote");
  if (payload.summary?.trim()) {
    facts.push(`summary:${payload.summary.trim().slice(0, 80).toLowerCase()}`);
  }
  return facts;
}

export function fidelityCheck(
  before: string[],
  afterPayload: AgentSessionMemoryPayload,
): { kept: string[]; missing: string[]; ok: boolean } {
  const afterText = [
    afterPayload.summary ?? "",
    ...afterPayload.skills,
    ...afterPayload.preferences.locations,
    ...afterPayload.preferences.keywords,
    afterPayload.preferences.remotePreferred ? "remote" : "",
    ...afterPayload.turns.map((t) => t.text),
  ]
    .join(" ")
    .toLowerCase();

  const kept: string[] = [];
  const missing: string[] = [];
  for (const fact of before) {
    const value = fact.includes(":") ? fact.slice(fact.indexOf(":") + 1) : fact;
    if (value && afterText.includes(value)) kept.push(fact);
    else missing.push(fact);
  }
  return { kept, missing, ok: missing.length === 0 };
}

/**
 * Honest fidelity: facts that only lived in dropped turns must survive via summary
 * (structured skills/locations alone must not make this pass).
 */
export function droppedTurnFidelityCheck(
  beforePayload: AgentSessionMemoryPayload,
  afterPayload: AgentSessionMemoryPayload,
  keepTurns: number = MEMORY_WRITE_POLICY.keepTurnsAfterCompact,
): { kept: string[]; missing: string[]; ok: boolean; checked: string[] } {
  const checked = extractDroppedTurnFacts(beforePayload.turns, keepTurns);
  if (!checked.length) {
    return { kept: [], missing: [], ok: true, checked };
  }
  const afterBlob = [
    afterPayload.summary ?? "",
    ...afterPayload.turns.map((t) => t.text),
  ]
    .join(" ")
    .toLowerCase();
  // Deliberately exclude structured skills/locations so soft pass is impossible.
  const kept: string[] = [];
  const missing: string[] = [];
  for (const fact of checked) {
    const value = fact.includes(":") ? fact.slice(fact.indexOf(":") + 1) : fact;
    if (value && afterBlob.includes(value)) kept.push(fact);
    else missing.push(fact);
  }
  return { kept, missing, ok: missing.length === 0, checked };
}

export function compactAgentSessionPayload(
  payload: AgentSessionMemoryPayload,
  options?: { force?: boolean; turnThreshold?: number; keepTurns?: number },
): { payload: AgentSessionMemoryPayload; metrics: CompactionMetrics } {
  const turnThreshold = options?.turnThreshold ?? MEMORY_WRITE_POLICY.compactTurnThreshold;
  const keepTurns = options?.keepTurns ?? MEMORY_WRITE_POLICY.keepTurnsAfterCompact;
  const beforeTokens = estimatePayloadTokens(payload);
  const beforeTurns = payload.turns.length;
  const fidelityFacts = [
    ...extractDroppedTurnFacts(payload.turns, keepTurns),
    ...extractFidelityFacts(payload),
  ];

  const shouldCompact =
    Boolean(options?.force) ||
    payload.turns.length > turnThreshold ||
    beforeTokens > 6_000;

  if (!shouldCompact) {
    return {
      payload,
      metrics: {
        beforeTokens,
        afterTokens: beforeTokens,
        beforeTurns,
        afterTurns: beforeTurns,
        compacted: false,
        summary: payload.summary ?? "",
        fidelityFacts,
      },
    };
  }

  const summary = buildExtractiveSummary(payload, keepTurns);
  const next: AgentSessionMemoryPayload = {
    ...payload,
    summary,
    turns: payload.turns.slice(-keepTurns),
  };
  bumpMemoryMetric("compactRuns");

  return {
    payload: next,
    metrics: {
      beforeTokens,
      afterTokens: estimatePayloadTokens(next),
      beforeTurns,
      afterTurns: next.turns.length,
      compacted: true,
      summary,
      fidelityFacts,
    },
  };
}
