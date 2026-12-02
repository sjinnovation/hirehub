import { beforeEach, describe, expect, it, vi } from "vitest";
import { invokeRecruiterAgentViaSupervisor } from "@/lib/ai/recruiter-via-supervisor";
import * as durable from "@/lib/ai/memory/durable-agent-memory";
import * as supervisorModule from "@/lib/ai/agents/supervisor";

const OWNER_ID = "11111111-1111-4111-8111-111111111111";

describe("Recruiter Path B durable conversation id", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it("passes active history conversationId into withDurableAgentMemory (not fixed recruiter-agent)", async () => {
    const spy = vi.spyOn(durable, "withDurableAgentMemory").mockImplementation(async (args) => {
      const result = await args.run();
      return {
        result,
        durable: {
          hydrate: { hydrated: true, persisted: false, fallback: false },
          persist: { hydrated: false, persisted: true, fallback: false },
        },
      };
    });

    vi.spyOn(supervisorModule, "runSupervisor").mockResolvedValue({
      ok: true,
      answer: "stub",
      insufficientContext: false,
      ragAvailable: false,
      liveJobsAvailable: false,
      soughtLiveJobs: false,
      corpusCitations: [],
      liveCitations: [],
      model: "recruiter-supervisor",
      supervisor: {
        routedTo: "legacy",
        piiRedacted: false,
        fairnessAction: "skipped",
        memoryWritten: false,
      },
    });

    await invokeRecruiterAgentViaSupervisor(
      { supabase: {} as never, userId: OWNER_ID, role: "recruiter" },
      {
        action: "supervised",
        question: "List my jobs please",
        conversationId: "hist-conv-abc",
      },
    );

    expect(spy).toHaveBeenCalledTimes(1);
    expect(spy.mock.calls[0]![0].conversationId).toBe("hist-conv-abc");
    expect(spy.mock.calls[0]![0].conversationId).not.toBe("recruiter-agent");
  });

  it("falls back to recruiter-agent when conversationId omitted", async () => {
    const spy = vi.spyOn(durable, "withDurableAgentMemory").mockImplementation(async (args) => {
      const result = await args.run();
      return {
        result,
        durable: {
          hydrate: { hydrated: false, persisted: false, fallback: true },
          persist: { hydrated: false, persisted: false, fallback: true },
        },
      };
    });

    vi.spyOn(supervisorModule, "runSupervisor").mockResolvedValue({
      ok: true,
      answer: "stub",
      insufficientContext: false,
      ragAvailable: false,
      liveJobsAvailable: false,
      soughtLiveJobs: false,
      corpusCitations: [],
      liveCitations: [],
      model: "recruiter-supervisor",
      supervisor: {
        routedTo: "legacy",
        piiRedacted: false,
        fairnessAction: "skipped",
        memoryWritten: false,
      },
    });

    await invokeRecruiterAgentViaSupervisor(
      { supabase: {} as never, userId: OWNER_ID, role: "recruiter" },
      { action: "supervised", question: "What can you help me with?" },
    );

    expect(spy.mock.calls[0]![0].conversationId).toBe("recruiter-agent");
  });
});
