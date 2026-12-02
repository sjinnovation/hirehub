/**
 * Assessment 4 — Memory Layer unit evidence.
 */

import { describe, expect, it } from "vitest";
import { redactPii } from "@/lib/ai/guardrails/pii";
import {
  compactAgentSessionPayload,
  droppedTurnFidelityCheck,
  estimatePayloadTokens,
  extractDroppedTurnFacts,
  fidelityCheck,
  extractFidelityFacts,
} from "@/lib/ai/memory/compaction";
import { extractSemanticFactsFromText } from "@/lib/ai/memory/fact-extract";
import { MEMORY_WRITE_POLICY } from "@/lib/ai/memory/memory-write-policy";
import {
  getMemoryMetricSnapshot,
  resetMemoryMetrics,
} from "@/lib/ai/memory/memory-metrics";
import { createInMemoryEpisodicStore } from "@/lib/ai/memory/episodic-memory";
import {
  createInMemorySemanticStore,
  formatRecalledMemoryBlock,
  persistFactsFromUserTurn,
  recalledMemoriesToDiscoveryEnrichment,
} from "@/lib/ai/memory/semantic-memory";
import { createSupervisorMemoryLayer } from "@/lib/ai/memory/supervisor-memory-layer";
import { createServerAgentMemory } from "@/lib/ai/memory/server-memory";
import { runSupervisor } from "@/lib/ai/agents/supervisor";
import type { AgentSessionMemoryPayload } from "@/lib/ai/memory/agent-session-payload";
import { parseAgentSessionPayload } from "@/lib/ai/memory/agent-session-payload";

function fakeEmbed(texts: string[]): Promise<number[][]> {
  return Promise.resolve(
    texts.map((t) => {
      const dims = 384;
      const out = new Array<number>(dims);
      let sumSq = 0;
      const seed = t.length + t.charCodeAt(0);
      for (let i = 0; i < dims; i++) {
        const v = Math.sin(seed * (i + 1) * 12.9898) * 10000;
        out[i] = v - Math.floor(v);
        sumSq += out[i]! * out[i]!;
      }
      const norm = Math.sqrt(sumSq) || 1;
      return out.map((n) => n / norm);
    }),
  );
}

describe("A4 write policy + fact extract", () => {
  it("extracts location, skills, and target role from redacted seeker text", () => {
    const facts = extractSemanticFactsFromText(
      "I am strongest in React and TypeScript. Looking for a frontend role in Dhaka.",
    );
    expect(facts.some((f) => f.kind === "location" && /dhaka/i.test(f.content))).toBe(true);
    expect(facts.some((f) => f.kind === "skill")).toBe(true);
    expect(facts.some((f) => f.kind === "target_role" || f.kind === "preference")).toBe(true);
  });

  it("extracts relocated location and switching target role", () => {
    const moved = extractSemanticFactsFromText("I moved to Chittagong last month.");
    expect(moved.some((f) => f.kind === "location" && /chittagong/i.test(f.content))).toBe(true);
    const switched = extractSemanticFactsFromText("I am switching to backend engineer roles.");
    expect(switched.some((f) => f.kind === "target_role" && /backend/i.test(f.content))).toBe(
      true,
    );
  });

  it("golden table: location moves and role focus phrases", () => {
    const cases: Array<{
      input: string;
      kind: "location" | "target_role";
      match: RegExp;
    }> = [
      { input: "I've relocated to Sylhet this year.", kind: "location", match: /sylhet/i },
      { input: "I am now based in Rajshahi.", kind: "location", match: /rajshahi/i },
      { input: "I am focusing on backend work.", kind: "target_role", match: /backend/i },
      { input: "I've been preferring a data role lately.", kind: "target_role", match: /data/i },
    ];
    for (const c of cases) {
      const facts = extractSemanticFactsFromText(c.input);
      expect(
        facts.some((f) => f.kind === c.kind && c.match.test(f.content)),
        `expected ${c.kind} from: ${c.input}`,
      ).toBe(true);
    }
  });

  it("recruiter_rubric extracts for recruiter role only, then singleton upsert replaces", async () => {
    const text = "Screening criteria: Must have TypeScript and system design";
    const asSeeker = extractSemanticFactsFromText(text, { role: "seeker" });
    expect(asSeeker.some((f) => f.kind === "recruiter_rubric")).toBe(false);

    const asRecruiter = extractSemanticFactsFromText(text, { role: "recruiter" });
    expect(asRecruiter.some((f) => f.kind === "recruiter_rubric")).toBe(true);

    const store = createInMemorySemanticStore();
    const userId = "rubric-extract-user";
    const first = extractSemanticFactsFromText("Candidates must have React experience", {
      role: "recruiter",
    }).find((f) => f.kind === "recruiter_rubric");
    const second = extractSemanticFactsFromText("Candidates must have GraphQL experience", {
      role: "recruiter",
    }).find((f) => f.kind === "recruiter_rubric");
    expect(first && second).toBeTruthy();
    await store.upsertFact({
      userId,
      kind: "recruiter_rubric",
      content: first!.content,
      embedding: (await fakeEmbed([first!.content]))[0],
    });
    await store.upsertFact({
      userId,
      kind: "recruiter_rubric",
      content: second!.content,
      embedding: (await fakeEmbed([second!.content]))[0],
    });
    const rows = [...store._rows.values()].filter(
      (r) => r.userId === userId && r.kind === "recruiter_rubric",
    );
    expect(rows).toHaveLength(1);
    expect(rows[0]?.content).toMatch(/graphql/i);
  });

  it("redacts PII before semantic content is considered durable", () => {
    const scrubbed = redactPii(
      "Call me at 01712345678 or email priya@example.com — I want React jobs in Dhaka",
    ).text;
    expect(scrubbed).not.toMatch(/01712345678/);
    expect(scrubbed).not.toMatch(/priya@example.com/i);
    for (const f of extractSemanticFactsFromText(scrubbed)) {
      expect(f.content).not.toMatch(/@/);
      expect(f.content).not.toMatch(/\d{8,}/);
    }
  });

  it("exposes explicit allow-lists for kinds and events", () => {
    expect(MEMORY_WRITE_POLICY.allowedSemanticKinds).toContain("target_role");
    expect(MEMORY_WRITE_POLICY.neverPersist).toContain("passwords");
    expect(MEMORY_WRITE_POLICY.recallTopK).toBe(5);
  });

  it("rejects semantic upserts outside the write policy", async () => {
    const store = createInMemorySemanticStore();
    const rejected = await store.upsertFact({
      userId: "u1",
      kind: "password" as never,
      content: "secret-password-value",
      embedding: (await fakeEmbed(["secret"]))[0],
    });
    expect(rejected.ok).toBe(false);
    expect(rejected.reason).toBe("policy");
  });

  it("isolates semantic recall by user_id (RLS-shaped own-row behavior)", async () => {
    const store = createInMemorySemanticStore();
    await persistFactsFromUserTurn({
      store,
      userId: "user-a",
      redactedText: "React jobs in Dhaka",
      embedImpl: fakeEmbed,
    });
    await persistFactsFromUserTurn({
      store,
      userId: "user-b",
      redactedText: "Python jobs in Sylhet",
      embedImpl: fakeEmbed,
    });
    const forA = await store.recall({
      userId: "user-a",
      query: "jobs",
      queryEmbedding: (await fakeEmbed(["React Dhaka"]))[0],
    });
    expect(forA.every((m) => !/sylhet|python/i.test(m.content))).toBe(true);
    expect(forA.some((m) => /dhaka|react/i.test(m.content))).toBe(true);
  });
});

describe("A4 semantic recall session1 → session2", () => {
  it("recalls a fact learned in session 1 during session 2 query", async () => {
    const store = createInMemorySemanticStore();
    const userId = "user-a4-1";
    await persistFactsFromUserTurn({
      store,
      userId,
      redactedText: "I want Frontend developer roles in Dhaka with React",
      embedImpl: fakeEmbed,
    });
    const recalled = await store.recall({
      userId,
      query: "What jobs fit me?",
      queryEmbedding: (await fakeEmbed(["Frontend React Dhaka"]))[0],
      topK: 5,
    });
    expect(recalled.length).toBeGreaterThan(0);
    expect(formatRecalledMemoryBlock(recalled).toLowerCase()).toMatch(/dhaka|react|frontend/);
  });

  it("enriches Discovery searchHints from recalled semantic facts", () => {
    const enrichment = recalledMemoriesToDiscoveryEnrichment([
      {
        id: "1",
        kind: "location",
        content: "Dhaka",
        similarity: 0.9,
        score: 0.9,
        lastSeenAt: new Date().toISOString(),
      },
      {
        id: "2",
        kind: "skill",
        content: "React",
        similarity: 0.88,
        score: 0.88,
        lastSeenAt: new Date().toISOString(),
      },
    ]);
    expect(enrichment.skills).toContain("React");
    expect(enrichment.searchHints.toLowerCase()).toMatch(/dhaka/);
  });

  it("side-by-side: warm memory block is non-empty vs cold start empty", async () => {
    const store = createInMemorySemanticStore();
    const userId = "user-a4-side";
    const cold = await store.recall({
      userId,
      query: "show me jobs",
      queryEmbedding: (await fakeEmbed(["show me jobs"]))[0],
    });
    expect(cold).toHaveLength(0);

    await persistFactsFromUserTurn({
      store,
      userId,
      redactedText: "Target role: Backend engineer. Location: Sylhet. Skill: Node",
      embedImpl: fakeEmbed,
    });
    const warm = await store.recall({
      userId,
      query: "show me jobs",
      queryEmbedding: (await fakeEmbed(["Backend Node Sylhet"]))[0],
    });
    expect(warm.length).toBeGreaterThan(0);
    expect(formatRecalledMemoryBlock(warm)).toMatch(/Known about this user/);
  });

  it("forget-me clears semantic recall", async () => {
    const store = createInMemorySemanticStore();
    const userId = "user-forget";
    await persistFactsFromUserTurn({
      store,
      userId,
      redactedText: "React jobs in Dhaka",
      embedImpl: fakeEmbed,
    });
    expect(
      (
        await store.recall({
          userId,
          query: "jobs",
          queryEmbedding: (await fakeEmbed(["React Dhaka"]))[0],
        })
      ).length,
    ).toBeGreaterThan(0);
    const deleted = await store.deleteAllForUser(userId);
    expect(deleted.ok).toBe(true);
    expect(
      await store.recall({
        userId,
        query: "jobs",
        queryEmbedding: (await fakeEmbed(["React Dhaka"]))[0],
      }),
    ).toHaveLength(0);
  });

  it("forget-me clears Path A process cache for the user", () => {
    const memory = createServerAgentMemory({ isolated: true });
    const userId = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb2";
    memory.mergeSkills(userId, "c1", ["React"]);
    memory.mergeSkills("other-user", "c1", ["Go"]);
    expect(memory.clearAllForUser(userId)).toBeGreaterThan(0);
    expect(memory.get(userId, "c1")).toBeNull();
    expect(memory.get("other-user", "c1")?.skills).toContain("Go");
  });

  it("forget-me clears episodic events for the user", async () => {
    const episodic = createInMemoryEpisodicStore();
    await episodic.append({
      userId: "ep-user",
      conversationId: "c1",
      eventType: "user_turn",
      summaryText: "Looking for React in Dhaka",
    });
    await episodic.append({
      userId: "ep-other",
      conversationId: "c1",
      eventType: "user_turn",
      summaryText: "Looking for Go",
    });
    const cleared = await episodic.deleteAllForUser("ep-user");
    expect(cleared.deleted).toBe(1);
    expect(await episodic.listRecent("ep-user")).toHaveLength(0);
    expect(await episodic.listRecent("ep-other")).toHaveLength(1);
  });

  it("singleton location: Chittagong replaces Dhaka (does not sit beside it)", async () => {
    const store = createInMemorySemanticStore();
    const userId = "user-replace-loc";
    await store.upsertFact({
      userId,
      kind: "location",
      content: "Dhaka",
      importance: 0.8,
      embedding: (await fakeEmbed(["Dhaka"]))[0],
    });
    await store.upsertFact({
      userId,
      kind: "location",
      content: "Chittagong",
      importance: 0.8,
      embedding: (await fakeEmbed(["Chittagong"]))[0],
    });
    await store.upsertFact({
      userId,
      kind: "skill",
      content: "React",
      importance: 0.85,
      embedding: (await fakeEmbed(["React"]))[0],
    });
    await store.upsertFact({
      userId,
      kind: "skill",
      content: "TypeScript",
      importance: 0.85,
      embedding: (await fakeEmbed(["TypeScript"]))[0],
    });
    const locations = [...store._rows.values()].filter(
      (r) => r.userId === userId && r.kind === "location",
    );
    expect(locations).toHaveLength(1);
    expect(locations[0]?.content).toMatch(/chittagong/i);
    const skills = [...store._rows.values()].filter(
      (r) => r.userId === userId && r.kind === "skill",
    );
    expect(skills).toHaveLength(2);
  });

  it("listForUser and deleteFact isolate by user", async () => {
    const store = createInMemorySemanticStore();
    await store.upsertFact({
      userId: "list-a",
      kind: "skill",
      content: "React",
      embedding: (await fakeEmbed(["React"]))[0],
    });
    await store.upsertFact({
      userId: "list-b",
      kind: "skill",
      content: "Go",
      embedding: (await fakeEmbed(["Go"]))[0],
    });
    const listed = await store.listForUser("list-a");
    expect(listed).toHaveLength(1);
    expect(listed[0]?.content).toMatch(/react/i);
    const id = listed[0]!.id;
    await store.deleteFact({ userId: "list-a", id });
    expect(await store.listForUser("list-a")).toHaveLength(0);
    expect(await store.listForUser("list-b")).toHaveLength(1);
  });

  it("recruiter_rubric singleton replaces prior rubric", async () => {
    const store = createInMemorySemanticStore();
    const userId = "rubric-user";
    await store.upsertFact({
      userId,
      kind: "recruiter_rubric",
      content: "Must have React",
      embedding: (await fakeEmbed(["Must have React"]))[0],
    });
    await store.upsertFact({
      userId,
      kind: "recruiter_rubric",
      content: "Must have TypeScript",
      embedding: (await fakeEmbed(["Must have TypeScript"]))[0],
    });
    const rows = [...store._rows.values()].filter(
      (r) => r.userId === userId && r.kind === "recruiter_rubric",
    );
    expect(rows).toHaveLength(1);
    expect(rows[0]?.content).toMatch(/typescript/i);
  });

  it("bumps non-PII memory counters on upsert and singleton replace", async () => {
    resetMemoryMetrics();
    const store = createInMemorySemanticStore();
    const userId = "metrics-user";
    await store.upsertFact({
      userId,
      kind: "location",
      content: "Dhaka",
      embedding: (await fakeEmbed(["Dhaka"]))[0],
    });
    await store.upsertFact({
      userId,
      kind: "location",
      content: "Chittagong",
      embedding: (await fakeEmbed(["Chittagong"]))[0],
    });
    const snap = getMemoryMetricSnapshot();
    expect(snap.upserted).toBeGreaterThanOrEqual(2);
    expect(snap.superseded).toBeGreaterThanOrEqual(1);
    expect(Object.values(snap).every((n) => typeof n === "number" && n >= 0)).toBe(true);
  });

  it("touch-on-recall refreshes last_seen_at", async () => {
    const store = createInMemorySemanticStore();
    const userId = "touch-user";
    await store.upsertFact({
      userId,
      kind: "location",
      content: "Dhaka",
      embedding: (await fakeEmbed(["Dhaka"]))[0],
    });
    const key = [...store._rows.keys()].find((k) => k.startsWith(`${userId}::location::`))!;
    const old = new Date(Date.now() - 3 * 24 * 60 * 60 * 1000).toISOString();
    store._rows.get(key)!.lastSeenAt = old;
    await store.recall({
      userId,
      query: "jobs Dhaka",
      queryEmbedding: (await fakeEmbed(["Dhaka"]))[0],
    });
    expect(Date.parse(store._rows.get(key)!.lastSeenAt)).toBeGreaterThan(Date.parse(old));
  });

  it("expired semantic memories are filtered from recall", async () => {
    const store = createInMemorySemanticStore();
    const userId = "user-ttl";
    await store.upsertFact({
      userId,
      kind: "location",
      content: "Dhaka",
      importance: 0.8,
      embedding: (await fakeEmbed(["Dhaka"]))[0],
    });
    const key = [...store._rows.keys()].find((k) => k.startsWith(`${userId}::location::`));
    expect(key).toBeTruthy();
    const row = store._rows.get(key!);
    expect(row).toBeTruthy();
    row!.lastSeenAt = new Date(Date.now() - 100 * 24 * 60 * 60 * 1000).toISOString();
    const recalled = await store.recall({
      userId,
      query: "jobs in Dhaka",
      queryEmbedding: (await fakeEmbed(["Dhaka"]))[0],
    });
    expect(recalled).toHaveLength(0);
  });
});

describe("A4 compaction + fidelity", () => {
  it("reduces tokens and keeps key facts", () => {
    const turns = Array.from({ length: 20 }, (_, i) => ({
      role: (i % 2 === 0 ? "user" : "assistant") as "user" | "assistant",
      text:
        i % 2 === 0
          ? `I am a React developer in Dhaka looking for frontend work turn ${i}`
          : `Here are some jobs for you turn ${i}`,
      at: new Date(2026, 0, 1, 0, i).toISOString(),
    }));
    const payload: AgentSessionMemoryPayload = {
      v: 1,
      turns,
      skills: ["React", "TypeScript"],
      preferences: {
        locations: ["Dhaka"],
        remotePreferred: false,
        keywords: ["frontend", "React"],
      },
      recentJobs: [],
    };
    const beforeFacts = extractFidelityFacts(payload);
    const beforeTokens = estimatePayloadTokens(payload);
    const { payload: after, metrics } = compactAgentSessionPayload(payload, { force: true });
    expect(metrics.compacted).toBe(true);
    expect(metrics.afterTokens).toBeLessThan(beforeTokens);
    expect(fidelityCheck(beforeFacts, after).ok).toBe(true);
  });

  it("preserves facts that only existed in dropped turns via summary", () => {
    const earlyUser = {
      role: "user" as const,
      text: "I am open to relocate to Sylhet. UNIQUE_FACT_SYLHET_OK noted.",
      at: new Date(2026, 0, 1, 0, 0).toISOString(),
    };
    const filler = Array.from({ length: 14 }, (_, i) => ({
      role: (i % 2 === 0 ? "assistant" : "user") as "user" | "assistant",
      text: i % 2 === 0 ? `Ack turn ${i}` : `Later chat turn ${i} about weather`,
      at: new Date(2026, 0, 1, 0, i + 1).toISOString(),
    }));
    const payload: AgentSessionMemoryPayload = {
      v: 1,
      turns: [earlyUser, ...filler],
      skills: [],
      preferences: { locations: [], remotePreferred: false, keywords: [] },
      recentJobs: [],
    };
    const dropped = extractDroppedTurnFacts(payload.turns, 6);
    expect(dropped.some((f) => /sylhet/i.test(f))).toBe(true);
    expect(dropped.some((f) => /unique:sylhet_ok/i.test(f))).toBe(true);

    const { payload: after, metrics } = compactAgentSessionPayload(payload, {
      force: true,
      keepTurns: 6,
    });
    expect(metrics.compacted).toBe(true);
    expect(after.turns.some((t) => /UNIQUE_FACT_SYLHET_OK/i.test(t.text))).toBe(false);
    expect(after.skills).toHaveLength(0);
    expect(after.preferences.locations).toHaveLength(0);
    const check = droppedTurnFidelityCheck(payload, after, 6);
    expect(check.checked.length).toBeGreaterThan(0);
    expect(check.ok).toBe(true);
    expect(after.summary?.toLowerCase()).toMatch(/sylhet/);
  });

  it("dropped-turn fidelity fails when summary omits the fact", () => {
    const before: AgentSessionMemoryPayload = {
      v: 1,
      turns: [
        {
          role: "user",
          text: "UNIQUE_FACT_MUST_KEEP please remember",
          at: new Date(2026, 0, 1).toISOString(),
        },
        ...Array.from({ length: 10 }, (_, i) => ({
          role: (i % 2 === 0 ? "assistant" : "user") as "user" | "assistant",
          text: `noise ${i}`,
          at: new Date(2026, 0, 1, 0, i + 1).toISOString(),
        })),
      ],
      skills: ["React"],
      preferences: { locations: ["Dhaka"], remotePreferred: false, keywords: [] },
      recentJobs: [],
    };
    const after: AgentSessionMemoryPayload = {
      ...before,
      summary: "Skills: React. Locations: Dhaka",
      turns: before.turns.slice(-6),
    };
    // Soft structured fidelity would still pass — dropped-turn check must fail.
    expect(fidelityCheck(extractFidelityFacts(before), after).ok).toBe(true);
    const hard = droppedTurnFidelityCheck(before, after, 6);
    expect(hard.checked.some((f) => /unique:must_keep/i.test(f))).toBe(true);
    expect(hard.ok).toBe(false);
  });

  it("parseAgentSessionPayload re-redacts summary on read", () => {
    const parsed = parseAgentSessionPayload({
      v: 1,
      turns: [],
      skills: [],
      preferences: { locations: [], remotePreferred: false, keywords: [] },
      recentJobs: [],
      summary: "Candidate email is leak@example.com in Dhaka",
    });
    expect(parsed?.summary).toBeTruthy();
    expect(parsed?.summary).not.toMatch(/leak@example.com/i);
  });
});

describe("A4 supervisor memory layer inject", () => {
  it("injects recalled memory into discovery conversation context", async () => {
    const semantic = createInMemorySemanticStore();
    const episodic = createInMemoryEpisodicStore();
    const memoryLayer = createSupervisorMemoryLayer({
      semantic,
      episodic,
      embedImpl: fakeEmbed,
    });
    const memory = createServerAgentMemory({ isolated: true });
    const userId = "aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeee1";

    await persistFactsFromUserTurn({
      store: semantic,
      userId,
      redactedText: "Frontend React Dhaka",
      embedImpl: fakeEmbed,
    });

    const result = await runSupervisor(
      { question: "Find developer jobs for me" },
      {
        role: "seeker",
        userId,
        conversationId: "conv-a4",
        memory,
        memoryLayer,
        listLiveJobs: async () => ({
          ok: true as const,
          jobs: [
            {
              id: "job-1",
              title: "React Developer",
              location: "Dhaka",
              company_name: "Acme",
              company_id: "co-1",
              job_type: "full_time",
              description: "React TypeScript",
              status: "approved",
              created_at: new Date().toISOString(),
            },
          ],
        }),
        retrieveCorpus: async () => ({ ok: true as const, matches: [] }),
        runLegacyPipeline: async () => ({
          ok: true as const,
          answer: "legacy",
          insufficientContext: false,
          ragAvailable: false,
          liveJobsAvailable: false,
          soughtLiveJobs: false,
          corpusCitations: [],
          liveCitations: [],
          model: "test",
        }),
      },
    );

    expect(result).toMatchObject({ ok: true });
    const events = await episodic.listRecent(userId, 20);
    expect(events.some((e) => e.eventType === "user_turn")).toBe(true);
    expect(result.supervisor?.semanticRecall?.count).toBeGreaterThan(0);
  });
});
