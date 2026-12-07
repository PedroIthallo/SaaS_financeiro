import { useChat } from "@ai-sdk/react";
import { useQueryClient } from "@tanstack/react-query";
import { DefaultChatTransport, type UIMessage } from "ai";
import { useEffect, useMemo, useRef } from "react";
import { PiggyBank } from "lucide-react";
import { toast } from "sonner";

import {
  Conversation,
  ConversationContent,
  ConversationEmptyState,
  ConversationScrollButton,
} from "@/components/ai-elements/conversation";
import { Message, MessageContent, MessageResponse } from "@/components/ai-elements/message";
import {
  PromptInput,
  PromptInputFooter,
  PromptInputSubmit,
  PromptInputTextarea,
} from "@/components/ai-elements/prompt-input";
import { Shimmer } from "@/components/ai-elements/shimmer";
import {
  Tool,
  ToolContent,
  ToolHeader,
  ToolInput,
  ToolOutput,
} from "@/components/ai-elements/tool";
import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";
import { assistantKeys, maybeRenameThread, saveAssistantMessage } from "@/lib/api/assistant";

const SUGGESTIONS = [
  "Como está minha situação financeira este mês?",
  "Onde eu gastei mais e onde posso cortar?",
  "Consigo guardar dinheiro para minhas metas?",
  "Como estão meus cartões e o orçamento?",
];

export function AssistantChat({
  threadId,
  initialMessages,
}: {
  threadId: string;
  initialMessages: UIMessage[];
}) {
  const queryClient = useQueryClient();
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);

  const transport = useMemo(
    () =>
      new DefaultChatTransport({
        api: "/api/chat",
        prepareSendMessagesRequest: async ({ messages, body }) => {
          const { data } = await supabase.auth.getSession();
          return {
            headers: { Authorization: `Bearer ${data.session?.access_token ?? ""}` },
            body: { ...body, messages },
          };
        },
      }),
    [],
  );

  const { messages, sendMessage, status, error } = useChat({
    id: threadId,
    messages: initialMessages,
    transport,
    onFinish: ({ message }) => {
      void saveAssistantMessage(threadId, message);
      void queryClient.invalidateQueries({ queryKey: assistantKeys.threads });
    },
    onError: (err) => toast.error(err.message || "Não consegui responder agora."),
  });

  const busy = status === "submitted" || status === "streaming";

  useEffect(() => {
    textareaRef.current?.focus();
  }, [threadId]);

  useEffect(() => {
    if (!busy) textareaRef.current?.focus();
  }, [busy]);

  async function send(text: string) {
    const value = text.trim();
    if (!value || busy) return;
    const message: UIMessage = {
      id: crypto.randomUUID(),
      role: "user",
      parts: [{ type: "text", text: value }],
    };
    await saveAssistantMessage(threadId, message);
    await maybeRenameThread(threadId, value);
    void queryClient.invalidateQueries({ queryKey: assistantKeys.threads });
    sendMessage(message);
  }

  return (
    <div className="flex h-[calc(100dvh-15rem)] min-h-[26rem] flex-col rounded-xl border border-border bg-card shadow-card lg:h-[calc(100dvh-13rem)]">
      <Conversation className="flex-1">
        <ConversationContent className="mx-auto w-full max-w-3xl">
          {messages.length === 0 ? (
            <div className="space-y-6 py-10">
              <ConversationEmptyState
                icon={<PiggyBank className="size-8 text-brand" />}
                title="Seu assistente financeiro"
                description="Pergunte sobre gastos, sobras, metas, cartões e orçamento. Eu leio seus dados do SaasFin."
              />
              <div className="mx-auto flex max-w-xl flex-wrap justify-center gap-2">
                {SUGGESTIONS.map((suggestion) => (
                  <Button
                    key={suggestion}
                    variant="outline"
                    size="sm"
                    className="h-auto rounded-full py-2 whitespace-normal"
                    onClick={() => void send(suggestion)}
                  >
                    {suggestion}
                  </Button>
                ))}
              </div>
            </div>
          ) : null}

          {messages.map((message) => (
            <Message key={message.id} from={message.role}>
              <MessageContent>
                {message.parts.map((part, index) => {
                  if (part.type === "text") {
                    return (
                      <MessageResponse key={`${message.id}-t-${index}`}>
                        {part.text}
                      </MessageResponse>
                    );
                  }
                  if (part.type === "tool-dados_financeiros") {
                    return (
                      <Tool key={`${message.id}-tool-${index}`} defaultOpen={false}>
                        <ToolHeader
                          title="Consultando suas finanças"
                          type={part.type}
                          state={part.state}
                        />
                        <ToolContent>
                          <ToolInput input={part.input} />
                          <ToolOutput output={part.output} errorText={part.errorText} />
                        </ToolContent>
                      </Tool>
                    );
                  }
                  return null;
                })}
              </MessageContent>
            </Message>
          ))}

          {status === "submitted" ? <Shimmer>Pensando...</Shimmer> : null}
          {error ? (
            <p className="text-sm text-destructive">{error.message || "Erro ao responder."}</p>
          ) : null}
        </ConversationContent>
        <ConversationScrollButton />
      </Conversation>

      <div className="border-t border-border p-3">
        <div className="mx-auto w-full max-w-3xl">
          <PromptInput
            onSubmit={(payload, event) => {
              event.preventDefault();
              const text = payload.text ?? "";
              void send(text);
            }}
          >
            <PromptInputTextarea
              ref={textareaRef}
              placeholder="Pergunte sobre seus gastos, metas, cartões..."
            />
            <PromptInputFooter className="justify-end">
              <PromptInputSubmit status={status} disabled={busy} />
            </PromptInputFooter>
          </PromptInput>
        </div>
      </div>
    </div>
  );
}
