import { useChat } from "@ai-sdk/react";
import { useQueryClient } from "@tanstack/react-query";
import { useRouterState } from "@tanstack/react-router";
import { DefaultChatTransport, type UIMessage } from "ai";
import { Check, Loader2, MessageCircle, RotateCcw, Sparkle, X } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";

import {
  Conversation,
  ConversationContent,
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
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";
import { qk } from "@/lib/api/queries";
import { formatCurrency } from "@/lib/finance/money";
import { cn } from "@/lib/utils";

interface Proposal {
  kind: "INCOME" | "EXPENSE" | "TRANSFER";
  description: string;
  amount: number;
  date: string;
  category_id: string | null;
  category_label: string | null;
  account_id: string | null;
  account_label: string | null;
  to_account_id: string | null;
  to_account_label: string | null;
  card_id: string | null;
  card_label: string | null;
  payment_method: string;
  notes: string | null;
}

interface ProposalOutput {
  proposal: Proposal;
  warnings: string[];
}

const KIND_LABEL = { INCOME: "Receita", EXPENSE: "Despesa", TRANSFER: "Transferência" } as const;
const METHOD_LABEL: Record<string, string> = {
  CASH: "Dinheiro",
  DEBIT: "Débito",
  CREDIT: "Crédito",
  PIX: "Pix",
  TRANSFER: "Transferência",
  BOLETO: "Boleto",
  OTHER: "Outro",
};

const SUGGESTIONS = [
  "Almoço 38,90 hoje no débito",
  "Recebi 3000 de salário",
  "Quanto gastei este mês?",
];

function formatDate(iso: string) {
  const [y, m, d] = iso.split("-");
  return `${d}/${m}/${y}`;
}

type Decision = "saved" | "discarded";

function ProposalCard({
  output,
  decision,
  onDecide,
}: {
  output: ProposalOutput;
  decision: Decision | undefined;
  onDecide: (decision: Decision) => void;
}) {
  const queryClient = useQueryClient();
  const [saving, setSaving] = useState(false);
  const { proposal: p, warnings } = output;
  const isTransfer = p.kind === "TRANSFER";
  const blocked = isTransfer && (!p.account_id || !p.to_account_id);

  async function confirm() {
    setSaving(true);
    try {
      const { data: auth } = await supabase.auth.getUser();
      if (!auth.user) throw new Error("Sessão expirada. Entre novamente.");
      const { error } = await supabase.from("transactions").insert({
        user_id: auth.user.id,
        kind: p.kind,
        nature: "ONE_TIME",
        description: p.description,
        amount: p.amount,
        date: p.date,
        category_id: isTransfer ? null : p.category_id,
        account_id: p.account_id,
        to_account_id: isTransfer ? p.to_account_id : null,
        card_id: p.card_id,
        payment_method: p.payment_method as never,
        notes: p.notes,
        paid: true,
      });
      if (error) throw new Error(error.message);
      await queryClient.invalidateQueries({ queryKey: qk.transactions });
      toast.success("Lançamento salvo");
      onDecide("saved");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Não consegui salvar.");
    } finally {
      setSaving(false);
    }
  }

  const rows: Array<[string, string]> = [
    ["Data", formatDate(p.date)],
    [isTransfer ? "Origem" : "Conta", p.account_label ?? "—"],
    ...(isTransfer ? ([["Destino", p.to_account_label ?? "—"]] as Array<[string, string]>) : []),
    ...(!isTransfer ? ([["Categoria", p.category_label ?? "—"]] as Array<[string, string]>) : []),
    ...(p.card_label ? ([["Cartão", p.card_label]] as Array<[string, string]>) : []),
    ["Pagamento", METHOD_LABEL[p.payment_method] ?? p.payment_method],
  ];

  return (
    <div className="mt-2 w-full rounded-xl border border-border bg-card p-3 text-sm shadow-xs">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <Badge
            variant={p.kind === "INCOME" ? "success" : p.kind === "EXPENSE" ? "danger" : "info"}
          >
            {KIND_LABEL[p.kind]}
          </Badge>
          <p className="mt-1.5 truncate font-medium">{p.description}</p>
        </div>
        <p className="text-numeric shrink-0 font-heading text-base font-semibold">
          {formatCurrency(p.amount)}
        </p>
      </div>

      <dl className="mt-3 grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-xs">
        {rows.map(([label, value]) => (
          <div key={label} className="contents">
            <dt className="text-muted-foreground">{label}</dt>
            <dd className="text-right">{value}</dd>
          </div>
        ))}
      </dl>

      {warnings.length > 0 && !decision ? (
        <ul className="mt-2 space-y-0.5 text-xs text-warning-soft-foreground">
          {warnings.map((w) => (
            <li key={w}>• {w}</li>
          ))}
        </ul>
      ) : null}

      <div className="mt-3">
        {decision === "saved" ? (
          <p className="flex items-center gap-1.5 text-xs font-medium text-success">
            <Check className="size-4" aria-hidden /> Lançamento salvo
          </p>
        ) : decision === "discarded" ? (
          <p className="text-xs text-muted-foreground">Descartado</p>
        ) : (
          <div className="flex gap-2">
            <Button
              size="sm"
              className="flex-1"
              disabled={saving || blocked}
              onClick={() => void confirm()}
            >
              {saving ? <Loader2 className="animate-spin" aria-hidden /> : <Check aria-hidden />}
              Confirmar
            </Button>
            <Button
              size="sm"
              variant="outline"
              disabled={saving}
              onClick={() => onDecide("discarded")}
            >
              Descartar
            </Button>
          </div>
        )}
      </div>
    </div>
  );
}

function Panel({ onClose }: { onClose: () => void }) {
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const [decisions, setDecisions] = useState<Record<string, Decision>>({});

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

  const { messages, sendMessage, setMessages, status, error } = useChat({
    id: "floating-assistant",
    transport,
    onError: (err) => toast.error(err.message || "Não consegui responder agora."),
  });

  const busy = status === "submitted" || status === "streaming";

  useEffect(() => {
    textareaRef.current?.focus();
  }, [busy]);

  function send(text: string) {
    const value = text.trim();
    if (!value || busy) return;
    const message: UIMessage = {
      id: crypto.randomUUID(),
      role: "user",
      parts: [{ type: "text", text: value }],
    };
    sendMessage(message);
  }

  function reset() {
    setMessages([]);
    setDecisions({});
  }

  return (
    <div
      role="dialog"
      aria-label="Assistente SaasFin"
      className="flex h-full w-full flex-col overflow-hidden rounded-2xl border border-border bg-card shadow-pop"
    >
      <header className="flex items-center gap-2 border-b border-border px-4 py-3">
        <span className="grid size-8 place-items-center rounded-lg bg-primary text-primary-foreground">
          <Sparkle className="size-4" aria-hidden />
        </span>
        <div className="min-w-0 flex-1">
          <p className="font-heading text-sm font-semibold">Assistente SaasFin</p>
          <p className="text-xs text-muted-foreground">Descreva um gasto ou pergunte algo</p>
        </div>
        <Button variant="ghost" size="icon" aria-label="Nova conversa" onClick={reset}>
          <RotateCcw className="size-4" />
        </Button>
        <Button variant="ghost" size="icon" aria-label="Fechar assistente" onClick={onClose}>
          <X className="size-4" />
        </Button>
      </header>

      <Conversation className="flex-1">
        <ConversationContent className="gap-4 p-4">
          {messages.length === 0 ? (
            <div className="space-y-3 py-4 text-sm">
              <p className="text-muted-foreground">
                Escreva como falaria no dia a dia, que eu monto o lançamento para você confirmar.
              </p>
              <div className="flex flex-wrap gap-2">
                {SUGGESTIONS.map((suggestion) => (
                  <Button
                    key={suggestion}
                    variant="outline"
                    size="sm"
                    className="h-auto rounded-full py-1.5 text-xs whitespace-normal"
                    onClick={() => send(suggestion)}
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
                  if (part.type === "tool-propor_lancamento") {
                    if (part.state === "output-available") {
                      return (
                        <ProposalCard
                          key={part.toolCallId}
                          output={part.output as ProposalOutput}
                          decision={decisions[part.toolCallId]}
                          onDecide={(d) =>
                            setDecisions((prev) => ({ ...prev, [part.toolCallId]: d }))
                          }
                        />
                      );
                    }
                    if (part.state === "output-error") {
                      return (
                        <p key={part.toolCallId} className="text-xs text-destructive">
                          Não consegui montar o lançamento. Tente descrever de outro jeito.
                        </p>
                      );
                    }
                    return <Shimmer key={part.toolCallId}>Montando o lançamento...</Shimmer>;
                  }
                  return null;
                })}
              </MessageContent>
            </Message>
          ))}

          {status === "submitted" ? <Shimmer>Pensando...</Shimmer> : null}
          {error ? (
            <p className="text-xs text-destructive">{error.message || "Erro ao responder."}</p>
          ) : null}
        </ConversationContent>
        <ConversationScrollButton />
      </Conversation>

      <div className="border-t border-border p-3">
        <PromptInput
          onSubmit={(payload, event) => {
            event.preventDefault();
            send(payload.text ?? "");
          }}
        >
          <PromptInputTextarea ref={textareaRef} placeholder="Ex.: mercado 120,50 ontem no pix" />
          <PromptInputFooter className="justify-end">
            <PromptInputSubmit status={status} disabled={busy} />
          </PromptInputFooter>
        </PromptInput>
      </div>
    </div>
  );
}

/** Botão flutuante que abre o assistente de lançamentos em um painel no canto da tela. */
export function FloatingAssistant() {
  const [open, setOpen] = useState(false);
  const [mounted, setMounted] = useState(false);
  const pathname = useRouterState({ select: (s) => s.location.pathname });

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  if (pathname.startsWith("/assistente")) return null;

  return (
    <div className="no-print">
      <div
        className={cn(
          "fixed z-40 transition-all duration-200",
          "inset-x-3 bottom-20 h-[min(34rem,calc(100dvh-7rem))] sm:inset-x-auto sm:right-5 sm:w-[24rem] lg:bottom-5",
          open ? "translate-y-0 opacity-100" : "invisible translate-y-4 opacity-0",
        )}
        aria-hidden={!open}
      >
        {mounted ? <Panel onClose={() => setOpen(false)} /> : null}
      </div>

      {!open ? (
        <Button
          size="icon"
          aria-label="Abrir assistente"
          onClick={() => {
            setMounted(true);
            setOpen(true);
          }}
          className="fixed right-4 bottom-20 z-40 size-14 rounded-full shadow-pop lg:right-6 lg:bottom-6"
        >
          <MessageCircle className="size-6" aria-hidden />
        </Button>
      ) : null}
    </div>
  );
}
