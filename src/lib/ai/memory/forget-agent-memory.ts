/**
 * A4 "forget me" — delete durable agent memory for the signed-in user.
 */

import { createServerFn } from "@tanstack/react-start";
import type { SupabaseClient } from "@supabase/supabase-js";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { createSupabaseEpisodicStore } from "@/lib/ai/memory/episodic-memory";
import {
  createSupabaseSemanticStore,
  type ListedSemanticMemory,
} from "@/lib/ai/memory/semantic-memory";
import { defaultServerAgentMemory } from "@/lib/ai/memory/server-memory";
import { z } from "zod";

export type ForgetAgentMemoryResult =
  | {
      ok: true;
      deleted: { sessions: number; events: number; semantic: number };
    }
  | { ok: false; message: string };

export async function forgetAgentMemoryForUser(
  supabase: SupabaseClient,
  userId: string,
): Promise<ForgetAgentMemoryResult> {
  if (!userId.trim()) {
    return { ok: false, message: "Not signed in." };
  }

  const db = supabase as SupabaseClient;
  let sessions = 0;

  const sessionDelete = await db
    .from("agent_sessions")
    .delete()
    .eq("user_id", userId)
    .select("id");
  if (!sessionDelete.error && Array.isArray(sessionDelete.data)) {
    sessions = sessionDelete.data.length;
  } else if (sessionDelete.error) {
    const msg = `${sessionDelete.error.message ?? ""}`.toLowerCase();
    if (!/does not exist|pgrst205|42p01/.test(msg)) {
      return { ok: false, message: "Could not clear conversation memory." };
    }
  }

  const events = (await createSupabaseEpisodicStore(supabase).deleteAllForUser(userId)).deleted;
  const semantic = (await createSupabaseSemanticStore(supabase).deleteAllForUser(userId)).deleted;

  // Clear Path A process cache so recall cannot revive forgotten facts in this Node process.
  defaultServerAgentMemory.clearAllForUser(userId);

  return {
    ok: true,
    deleted: { sessions, events, semantic },
  };
}

export const forgetMyAgentMemory = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }): Promise<ForgetAgentMemoryResult> => {
    return forgetAgentMemoryForUser(context.supabase as SupabaseClient, context.userId);
  });

export type ListMyAgentSemanticMemoriesResult =
  | { ok: true; memories: ListedSemanticMemory[] }
  | { ok: false; message: string };

export const listMyAgentSemanticMemories = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }): Promise<ListMyAgentSemanticMemoriesResult> => {
    try {
      const memories = await createSupabaseSemanticStore(
        context.supabase as SupabaseClient,
      ).listForUser(context.userId, 50);
      return { ok: true, memories };
    } catch {
      return { ok: false, message: "Could not load remembered preferences." };
    }
  });

export type DeleteMyAgentSemanticMemoryResult =
  | { ok: true; deleted: number }
  | { ok: false; message: string };

const deleteFactSchema = z.object({
  id: z.string().uuid(),
});

export const deleteMyAgentSemanticMemory = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((data: unknown) => deleteFactSchema.parse(data))
  .handler(async ({ data, context }): Promise<DeleteMyAgentSemanticMemoryResult> => {
    const result = await createSupabaseSemanticStore(
      context.supabase as SupabaseClient,
    ).deleteFact({ userId: context.userId, id: data.id });
    if (!result.ok) return { ok: false, message: "Could not delete that memory." };
    if (result.deleted < 1) return { ok: false, message: "Memory not found." };
    return { ok: true, deleted: result.deleted };
  });
