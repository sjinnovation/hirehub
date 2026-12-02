#!/usr/bin/env node
/**
 * Assessment 4 — reproducible memory before/after eval using REAL modules.
 * Run: npm run a4:memory-eval  (node --import tsx)
 * Writes: scripts/rag/out/a4-memory-eval.json
 */

import { createHash } from "node:crypto";
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

import {
  compactAgentSessionPayload,
  droppedTurnFidelityCheck,
  estimatePayloadTokens,
  extractDroppedTurnFacts,
} from "../src/lib/ai/memory/compaction.ts";
import { extractSemanticFactsFromText } from "../src/lib/ai/memory/fact-extract.ts";
import { redactPii } from "../src/lib/ai/guardrails/pii.ts";
import {
  createInMemorySemanticStore,
  formatRecalledMemoryBlock,
  persistFactsFromUserTurn,
} from "../src/lib/ai/memory/semantic-memory.ts";
import { createInMemoryEpisodicStore } from "../src/lib/ai/memory/episodic-memory.ts";
import { MEMORY_WRITE_POLICY } from "../src/lib/ai/memory/memory-write-policy.ts";
import {
  getMemoryMetricSnapshot,
  resetMemoryMetrics,
} from "../src/lib/ai/memory/memory-metrics.ts";

resetMemoryMetrics();

const __dirname = dirname(fileURLToPath(import.meta.url));
const outDir = join(__dirname, "rag", "out");
mkdirSync(outDir, { recursive: true });

function fakeEmbed(texts) {
  return Promise.resolve(
    texts.map((t) => {
      const dims = 384;
      const out = new Array(dims);
      let sumSq = 0;
      const seed = t.length + (t.charCodeAt(0) || 1);
      for (let i = 0; i < dims; i++) {
        const v = Math.sin(seed * (i + 1) * 12.9898) * 10000;
        out[i] = v - Math.floor(v);
        sumSq += out[i] * out[i];
      }
      const norm = Math.sqrt(sumSq) || 1;
      return out.map((n) => n / norm);
    }),
  );
}

function overlapScore(a, b) {
  const ta = new Set(a.toLowerCase().split(/\W+/).filter(Boolean));
  const tb = new Set(b.toLowerCase().split(/\W+/).filter(Boolean));
  let hit = 0;
  for (const t of ta) if (tb.has(t)) hit++;
  return ta.size ? hit / ta.size : 0;
}

function countClarifyingQuestions(answer) {
  const q = (answer.match(/\?/g) || []).length;
  const askish = /\b(what|which|tell me|where)\b/i.test(answer) ? 1 : 0;
  return q + askish;
}

function answerFromRecall(memories) {
  if (!memories.length) {
    return "What role and location are you targeting? Tell me your skills so I can search.";
  }
  const block = formatRecalledMemoryBlock(memories);
  return `Based on what I remember:\n${block}\nSearching matching developer jobs without re-asking.`;
}

const userId = "a4-eval-user";

// --- Fixture 1: learn ---
const session1 =
  "I am strongest in React and TypeScript. Looking for a frontend role in Dhaka. My email is leak@example.com";
const redacted1 = redactPii(session1).text;
const learnedFacts = extractSemanticFactsFromText(redacted1);

const semantic = createInMemorySemanticStore();
const episodic = createInMemoryEpisodicStore();

await persistFactsFromUserTurn({
  store: semantic,
  userId,
  redactedText: redacted1,
  embedImpl: fakeEmbed,
});
await episodic.append({
  userId,
  conversationId: "sess-1",
  eventType: "fact_learned",
  summaryText: redacted1.slice(0, 200),
});

// --- Cold vs warm (real recall) ---
const coldMemories = [];
const warmMemories = await semantic.recall({
  userId,
  query: "find jobs for me",
  queryEmbedding: (await fakeEmbed(["find jobs for me React Dhaka"]))[0],
});
const coldAnswer = answerFromRecall(coldMemories);
const warmAnswer = answerFromRecall(warmMemories);
const coldQs = countClarifyingQuestions(coldAnswer);
const warmQs = countClarifyingQuestions(warmAnswer);
const personalizationLift =
  Math.round((1 - warmQs / Math.max(coldQs, 1)) * 1000) / 10;

// --- Location replace (singleton) ---
await persistFactsFromUserTurn({
  store: semantic,
  userId,
  redactedText: "I moved — looking for roles in Chittagong now",
  embedImpl: fakeEmbed,
});
const locationRows = [...semantic._rows.values()].filter(
  (r) => r.userId === userId && r.kind === "location",
);
const locationReplaced =
  locationRows.length === 1 && /chittagong/i.test(locationRows[0]?.content ?? "");

// --- Compaction + dropped-turn fidelity (real compactAgentSessionPayload) ---
const turns = [];
turns.push({
  role: "user",
  text: "I am open to relocate to Sylhet. UNIQUE_FACT_EVAL_OK for the record.",
  at: new Date(2026, 0, 1).toISOString(),
});
for (let i = 0; i < 18; i++) {
  turns.push({
    role: i % 2 === 0 ? "assistant" : "user",
    text:
      i % 2 === 0
        ? `Showing some roles turn ${i}`
        : `Later chat about process turn ${i}. Contact leak@example.com`,
    at: new Date(2026, 0, 1, 0, i + 1).toISOString(),
  });
}
const beforePayload = {
  v: 1,
  turns: turns.map((t) => ({ ...t, text: redactPii(t.text).text })),
  skills: [],
  preferences: { locations: [], remotePreferred: false, keywords: [] },
  recentJobs: [],
};
const beforeTokens = estimatePayloadTokens(beforePayload);
const droppedBefore = extractDroppedTurnFacts(
  beforePayload.turns,
  MEMORY_WRITE_POLICY.keepTurnsAfterCompact,
);
const { payload: afterPayload, metrics: compactMetrics } = compactAgentSessionPayload(
  beforePayload,
  { force: true },
);
const afterTokens = compactMetrics.afterTokens;
const droppedCheck = droppedTurnFidelityCheck(beforePayload, afterPayload);

// --- Forget measured (not hard-coded) ---
const beforeForgetRecall = await semantic.recall({
  userId,
  query: "jobs",
  queryEmbedding: (await fakeEmbed(["React Chittagong"]))[0],
});
const semDeleted = await semantic.deleteAllForUser(userId);
const epiDeleted = await episodic.deleteAllForUser(userId);
const afterForgetRecall = await semantic.recall({
  userId,
  query: "jobs",
  queryEmbedding: (await fakeEmbed(["React Chittagong"]))[0],
});
const forgetMeClearsRecall =
  beforeForgetRecall.length > 0 &&
  semDeleted.ok &&
  semDeleted.deleted > 0 &&
  afterForgetRecall.length === 0;

const report = {
  generatedAt: new Date().toISOString(),
  path: "memory",
  harness: "real-modules",
  modules: [
    "compaction.ts",
    "fact-extract.ts",
    "semantic-memory.ts",
    "episodic-memory.ts",
    "memory-write-policy.ts",
  ],
  session1to2: {
    learnedFacts,
    coldStartAnswer: coldAnswer,
    warmMemoryAnswer: warmAnswer,
    coldClarifyingSignals: coldQs,
    warmClarifyingSignals: warmQs,
    personalizationLiftPct: personalizationLift,
    overlapColdVsIdeal: overlapScore(coldAnswer, "React TypeScript frontend Dhaka"),
    overlapWarmVsIdeal: overlapScore(warmAnswer, "React TypeScript frontend Dhaka"),
    warmRecallCount: warmMemories.length,
  },
  replace: {
    locationReplaced,
    locationContents: locationRows.map((r) => r.content),
  },
  compaction: {
    beforeTokens,
    afterTokens,
    tokenReductionPct: Math.round((1 - afterTokens / Math.max(beforeTokens, 1)) * 1000) / 10,
    beforeTurns: beforePayload.turns.length,
    afterTurns: afterPayload.turns.length,
    droppedFactsChecked: droppedBefore,
    fidelityOk: droppedCheck.ok,
    fidelityKept: droppedCheck.kept,
    fidelityMissing: droppedCheck.missing,
    summaryHash: createHash("sha256")
      .update(afterPayload.summary ?? "")
      .digest("hex")
      .slice(0, 12),
  },
  governance: {
    piiRedactedOnWrite: !/leak@example.com/i.test(redacted1),
    writePolicyKinds: [...MEMORY_WRITE_POLICY.allowedSemanticKinds],
    singletonKinds: [...MEMORY_WRITE_POLICY.singletonKinds],
    semanticTtlDays: MEMORY_WRITE_POLICY.semanticTtlDays,
    forgetMeClearsRecall,
    forgetDeleted: {
      semantic: semDeleted.deleted,
      episodic: epiDeleted.deleted,
    },
  },
  metrics: getMemoryMetricSnapshot(),
};

const tableLines = [
  "| Metric | Before (cold / raw) | After (warm / compact) |",
  "|--------|--------------------:|-----------------------:|",
  `| Clarifying signals | ${coldQs} | ${warmQs} |`,
  `| Personalization lift | — | ${personalizationLift}% fewer clarify signals |`,
  `| Context tokens (session blob) | ${beforeTokens} | ${afterTokens} (${report.compaction.tokenReductionPct}%↓) |`,
  `| Fact fidelity after compact | — | ${droppedCheck.ok ? "pass" : "fail"} (${droppedCheck.kept.length}/${droppedCheck.checked.length} dropped-turn facts) |`,
  `| Ideal-term overlap (role/skills/location) | ${report.session1to2.overlapColdVsIdeal.toFixed(2)} | ${report.session1to2.overlapWarmVsIdeal.toFixed(2)} |`,
  `| Location replace (Dhaka→Chittagong) | — | ${locationReplaced ? "pass" : "fail"} |`,
  `| Forget clears recall | — | ${forgetMeClearsRecall ? "pass" : "fail"} |`,
];

const outPath = join(outDir, "a4-memory-eval.json");
const mdPath = join(outDir, "a4-memory-eval.md");
writeFileSync(outPath, JSON.stringify(report, null, 2));
writeFileSync(
  mdPath,
  [
    "# Assessment 4 — Memory eval",
    "",
    `Generated: ${report.generatedAt}`,
    "",
    "Harness: **real-modules** (`compaction.ts` / `fact-extract.ts` / semantic + episodic stores).",
    "",
    ...tableLines,
    "",
    "## Counters (no PII)",
    "",
    "| Counter | Value |",
    "|---------|------:|",
    `| upserted | ${report.metrics.upserted} |`,
    `| superseded | ${report.metrics.superseded} |`,
    `| expiredFiltered | ${report.metrics.expiredFiltered} |`,
    `| compactRuns | ${report.metrics.compactRuns} |`,
    `| factsDeleted | ${report.metrics.factsDeleted} |`,
    `| touchedOnRecall | ${report.metrics.touchedOnRecall} |`,
    "",
    "_Process-local only (reset on cold start). No user text or PII._",
    "",
  ].join("\n"),
);

console.log("A4 Memory eval written:", outPath);
console.log("A4 Memory eval markdown:", mdPath);
console.log("Harness: real-modules (compaction / fact-extract / semantic / episodic)");
console.log("");
for (const line of tableLines) console.log(line);

const failed =
  !droppedCheck.ok || !forgetMeClearsRecall || !locationReplaced || !report.governance.piiRedactedOnWrite;
if (failed) {
  console.error("\nA4 memory eval FAILED gate checks.");
  process.exit(1);
}
