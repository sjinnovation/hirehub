import { useCallback, useEffect, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Brain, Loader2, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { CardSkeleton, EmptyState, ErrorState } from "@/components/feedback/States";
import { Button } from "@/components/ui/button";
import {
  deleteMyAgentSemanticMemory,
  listMyAgentSemanticMemories,
} from "@/lib/ai/memory/forget-agent-memory";

function formatSeen(iso: string): string {
  const t = Date.parse(iso);
  if (!Number.isFinite(t)) return "—";
  try {
    return new Date(t).toLocaleString(undefined, {
      dateStyle: "medium",
      timeStyle: "short",
    });
  } catch {
    return iso.slice(0, 16);
  }
}

/** Settings card — list what HireHub remembers + per-fact delete. */
export function AgentMemoryTransparencySection() {
  const queryClient = useQueryClient();
  const listMemories = useServerFn(listMyAgentSemanticMemories);
  const deleteMemory = useServerFn(deleteMyAgentSemanticMemory);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const query = useQuery({
    queryKey: ["a4-agent-semantic-memories"],
    queryFn: async () => {
      const result = await listMemories();
      if (!result.ok) throw new Error(result.message);
      return result.memories;
    },
  });

  const refresh = useCallback(() => {
    void queryClient.invalidateQueries({ queryKey: ["a4-agent-semantic-memories"] });
  }, [queryClient]);

  useEffect(() => {
    const onFocus = () => refresh();
    window.addEventListener("focus", onFocus);
    return () => window.removeEventListener("focus", onFocus);
  }, [refresh]);

  const mutation = useMutation({
    mutationFn: async (id: string) => {
      setDeletingId(id);
      const result = await deleteMemory({ data: { id } });
      if (!result.ok) throw new Error(result.message);
      return result;
    },
    onSuccess: () => {
      toast.success("Memory removed", {
        id: "a4-delete-semantic-fact",
        duration: 4000,
        description: "That preference will no longer personalize answers.",
      });
      refresh();
    },
    onError: (e: Error) => {
      toast.error("Could not delete memory", {
        id: "a4-delete-semantic-fact-error",
        description: e.message,
      });
    },
    onSettled: () => setDeletingId(null),
  });

  const memories = query.data ?? [];

  return (
    <section className="surface-card max-w-xl space-y-3 p-5 sm:p-6">
      <h2 className="text-lg font-semibold tracking-tight">What HireHub remembers</h2>
      <p className="text-sm text-muted-foreground">
        Learned preferences from the AI assistants (roles, locations, skills). Delete one fact or
        use Forget all below to clear everything.
      </p>

      {query.isLoading ? (
        <CardSkeleton rows={3} />
      ) : query.isError ? (
        <ErrorState
          title="Could not load memory"
          description={(query.error as Error)?.message || "Please try again."}
          onRetry={() => void query.refetch()}
        />
      ) : memories.length === 0 ? (
        <EmptyState
          icon={Brain}
          title="Nothing stored yet"
          description="Chat with the AI Job Assistant and preferences will show up here."
          className="border-0 bg-transparent px-3 py-8 shadow-none"
        />
      ) : (
        <ul className="divide-y rounded-lg border">
          {memories.map((m) => (
            <li
              key={m.id}
              className="flex items-start justify-between gap-3 px-3 py-2.5 text-sm"
            >
              <div className="min-w-0 space-y-0.5">
                <p className="font-medium text-foreground">
                  <span className="text-muted-foreground">[{m.kind}]</span> {m.content}
                </p>
                <p className="text-xs text-muted-foreground">
                  Last seen {formatSeen(m.lastSeenAt)}
                </p>
              </div>
              <Button
                type="button"
                size="icon"
                variant="ghost"
                className="size-8 shrink-0"
                disabled={mutation.isPending}
                aria-label={`Delete memory ${m.kind}`}
                onClick={() => mutation.mutate(m.id)}
              >
                {deletingId === m.id ? (
                  <Loader2 className="size-4 animate-spin" />
                ) : (
                  <Trash2 className="size-4" />
                )}
              </Button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
