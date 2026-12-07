import { createFileRoute, Link, useNavigate, useParams } from "@tanstack/react-router";
import { MessageSquare, Plus, Trash2 } from "lucide-react";

import { AssistantChat } from "@/components/assistant/assistant-chat";
import { ConfirmDialog } from "@/components/ui-kit/confirm-dialog";
import { Skeleton } from "@/components/ui/skeleton";
import { PageHeader } from "@/components/ui-kit/page-header";
import { Button } from "@/components/ui/button";
import {
  useAssistantMessages,
  useAssistantThreads,
  useCreateThread,
  useDeleteThread,
} from "@/lib/api/assistant";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/_authenticated/assistente/$threadId")({
  head: () => ({
    meta: [
      { title: "Conversa com o assistente | SaasFin" },
      {
        name: "description",
        content:
          "Tire dúvidas sobre gastos, sobras, cartões, metas e orçamento com o assistente financeiro do SaasFin.",
      },
      { property: "og:title", content: "Conversa com o assistente | SaasFin" },
      {
        property: "og:description",
        content: "Converse sobre suas finanças e receba sugestões práticas.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: AssistantThreadPage,
});

function AssistantThreadPage() {
  const { threadId } = useParams({ from: "/_authenticated/assistente/$threadId" });
  const navigate = useNavigate();
  const threads = useAssistantThreads();
  const messages = useAssistantMessages(threadId);
  const createThread = useCreateThread();
  const deleteThread = useDeleteThread();

  function newConversation() {
    createThread.mutate(undefined, {
      onSuccess: (id) => void navigate({ to: "/assistente/$threadId", params: { threadId: id } }),
    });
  }

  function remove(id: string) {
    deleteThread.mutate(id, {
      onSuccess: () => {
        if (id !== threadId) return;
        const next = threads.data?.find((thread) => thread.id !== id);
        void navigate(
          next
            ? { to: "/assistente/$threadId", params: { threadId: next.id } }
            : { to: "/assistente" },
        );
      },
    });
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Assistente financeiro"
        description="Pergunte qualquer coisa sobre suas finanças. O assistente usa seus lançamentos, contas, metas e orçamento."
        actions={
          <Button onClick={newConversation} disabled={createThread.isPending}>
            <Plus aria-hidden /> Nova conversa
          </Button>
        }
      />

      <div className="grid gap-4 lg:grid-cols-[16rem_1fr]">
        <aside className="hidden max-h-[calc(100vh-13rem)] overflow-y-auto rounded-xl border border-border bg-card p-2 lg:block">
          {(threads.data ?? []).map((thread) => (
            <div
              key={thread.id}
              className={cn(
                "group flex items-center gap-1 rounded-lg px-2 py-1.5 text-sm",
                thread.id === threadId ? "bg-accent text-accent-foreground" : "hover:bg-accent/50",
              )}
            >
              <Link
                to="/assistente/$threadId"
                params={{ threadId: thread.id }}
                className="flex min-w-0 flex-1 items-center gap-2"
              >
                <MessageSquare className="size-4 shrink-0 text-muted-foreground" />
                <span className="truncate">{thread.title}</span>
              </Link>
              <ConfirmDialog
                title="Excluir esta conversa?"
                description="O histórico dessa conversa será apagado."
                onConfirm={() => remove(thread.id)}
                trigger={
                  <button
                    aria-label={`Excluir conversa ${thread.title}`}
                    className="rounded p-1 text-muted-foreground opacity-0 transition-opacity group-hover:opacity-100 hover:text-destructive focus-visible:opacity-100"
                  >
                    <Trash2 className="size-4" />
                  </button>
                }
              />
            </div>
          ))}
          {threads.data?.length === 0 ? (
            <p className="px-2 py-3 text-xs text-muted-foreground">Nenhuma conversa ainda.</p>
          ) : null}
        </aside>

        {messages.isLoading ? (
          <div className="space-y-4 rounded-xl border border-border bg-card p-6" aria-busy="true">
            <Skeleton className="h-4 w-1/3" />
            <Skeleton className="h-16 w-2/3" />
            <Skeleton className="ml-auto h-10 w-1/2" />
          </div>
        ) : (
          <AssistantChat key={threadId} threadId={threadId} initialMessages={messages.data ?? []} />
        )}
      </div>
    </div>
  );
}
