import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { Skeleton } from "@/components/ui/skeleton";
import { useEffect } from "react";

import { useAssistantThreads, useCreateThread } from "@/lib/api/assistant";

export const Route = createFileRoute("/_authenticated/assistente/")({
  head: () => ({
    meta: [
      { title: "Assistente financeiro | SaasFin" },
      {
        name: "description",
        content:
          "Converse com o assistente financeiro do SaasFin e receba orientações com base nos seus lançamentos, metas e orçamento.",
      },
      { property: "og:title", content: "Assistente financeiro | SaasFin" },
      {
        property: "og:description",
        content: "Orientação financeira personalizada com base nos seus próprios números.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: AssistantIndex,
});

function AssistantIndex() {
  const navigate = useNavigate();
  const threads = useAssistantThreads();
  const createThread = useCreateThread();

  useEffect(() => {
    if (threads.isLoading || createThread.isPending) return;
    const first = threads.data?.[0];
    if (first) {
      void navigate({ to: "/assistente/$threadId", params: { threadId: first.id }, replace: true });
      return;
    }
    if (threads.data && threads.data.length === 0) {
      createThread.mutate(undefined, {
        onSuccess: (id) =>
          void navigate({ to: "/assistente/$threadId", params: { threadId: id }, replace: true }),
      });
    }
  }, [threads.data, threads.isLoading, createThread, navigate]);

  return (
    <div className="mx-auto max-w-md space-y-3 py-16" aria-busy="true">
      <Skeleton className="mx-auto h-5 w-48" />
      <Skeleton className="h-24 w-full" />
    </div>
  );
}
