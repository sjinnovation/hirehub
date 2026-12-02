import { useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/lib/auth";
import { clearAssistantLiveAfterForget } from "@/lib/ai/assistant-live-store";
import { clearRecruiterAgentHistory } from "@/lib/ai/recruiter-agent-history";
import { forgetMyAgentMemory } from "@/lib/ai/memory/forget-agent-memory";

/** A4 — clear durable agent memory without deleting the account. Matches Settings card pattern (Delete profile). */
export function ForgetAgentMemorySection() {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const forgetMemory = useServerFn(forgetMyAgentMemory);
  const [confirmOpen, setConfirmOpen] = useState(false);

  const mutation = useMutation({
    mutationFn: async () => {
      const result = await forgetMemory();
      if (!result.ok) throw new Error(result.message);
      return result;
    },
    onSuccess: (result) => {
      if (user?.id) {
        clearAssistantLiveAfterForget(user.id);
        clearRecruiterAgentHistory(user.id);
      }
      void queryClient.invalidateQueries({ queryKey: ["a4-agent-semantic-memories"] });
      setConfirmOpen(false);
      window.setTimeout(() => {
        toast.success("Agent memory cleared", {
          id: "a4-forget-agent-memory",
          duration: 6000,
          description: `Removed ${result.deleted.sessions} sessions, ${result.deleted.events} events, ${result.deleted.semantic} facts. Local chat threads were cleared too.`,
        });
      }, 50);
    },
    onError: (e: Error) => {
      toast.error("Could not clear memory", {
        id: "a4-forget-agent-memory-error",
        duration: 6000,
        description: e.message,
      });
    },
  });

  return (
    <section className="surface-card max-w-xl space-y-3 p-5 sm:p-6">
      <h2 className="text-lg font-semibold tracking-tight">Forget my agent memory</h2>
      <p className="text-sm text-muted-foreground">
        Deletes HireHub assistant memory for your account (sessions, events, learned prefs) and
        clears this browser&apos;s chat thread list. Profile, applications, and jobs are not
        deleted.
      </p>

      <AlertDialog open={confirmOpen} onOpenChange={setConfirmOpen}>
        <AlertDialogTrigger asChild>
          <Button type="button" variant="outline" disabled={mutation.isPending}>
            {mutation.isPending ? <Loader2 className="animate-spin" /> : null}
            Forget agent memory
          </Button>
        </AlertDialogTrigger>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Clear assistant memory?</AlertDialogTitle>
            <AlertDialogDescription>
              The assistant will forget target roles, locations, skills, and past chat context on
              the server. This browser&apos;s chat History list will also be cleared. Your account
              stays active.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={mutation.isPending}>Cancel</AlertDialogCancel>
            <Button
              type="button"
              variant="default"
              disabled={mutation.isPending}
              onClick={() => mutation.mutate()}
            >
              {mutation.isPending ? "Clearing…" : "Yes, forget me"}
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </section>
  );
}
