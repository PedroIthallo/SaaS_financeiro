import { useState } from "react";
import { Check, ClipboardCopy, FileSpreadsheet, RefreshCw, Table2 } from "lucide-react";
import { toast } from "sonner";

import { Field } from "@/components/ui-kit/form-dialog";
import { Panel } from "@/components/ui-kit/panel";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import {
  useConnectSheet,
  useDisconnectSheet,
  useSheetConnection,
  useSheetStatus,
  useSyncSheet,
} from "@/lib/sheets/use-sheets";
import { PROOF_CELL, SHEET_COLUMNS, SHEET_HEADERS, SHEET_NAME } from "@/lib/sheets/sheet-template";

async function copy(text: string, message: string) {
  try {
    await navigator.clipboard.writeText(text);
    toast.success(message);
  } catch {
    toast.error("Não consegui copiar. Selecione e copie manualmente.");
  }
}

function TemplatePreview() {
  return (
    <div className="space-y-3">
      <p className="text-sm font-semibold">Modelo da planilha</p>
      <p className="text-xs text-muted-foreground">
        Crie uma aba chamada <strong>{SHEET_NAME}</strong> com estas colunas, nesta ordem, na linha
        1. Não mude os nomes. Os dados começam na linha 2. A célula J1 é reservada para o código de
        verificação.
      </p>
      <div className="overflow-x-auto rounded-md border border-border">
        <table className="w-full text-left text-xs">
          <thead className="bg-muted/60">
            <tr>
              {SHEET_COLUMNS.map((c, i) => (
                <th key={c.key} className="px-2 py-1.5 font-semibold whitespace-nowrap">
                  <span className="text-muted-foreground">{String.fromCharCode(65 + i)} · </span>
                  {c.header}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            <tr>
              {SHEET_COLUMNS.map((c) => (
                <td key={c.key} className="px-2 py-1.5 whitespace-nowrap">
                  {c.example}
                </td>
              ))}
            </tr>
            <tr>
              {[
                "10/12/2026",
                "Salário bônus",
                "300,00",
                "Receita",
                "",
                "Mercado Pago",
                "João",
                "",
              ].map((value, i) => (
                <td key={i} className="px-2 py-1.5 whitespace-nowrap">
                  {value}
                </td>
              ))}
            </tr>
          </tbody>
        </table>
      </div>
      <ul className="list-disc space-y-1 pl-5 text-xs text-muted-foreground">
        {SHEET_COLUMNS.map((c) => (
          <li key={c.key}>
            <strong className="text-foreground">{c.header}:</strong> {c.note}
          </li>
        ))}
        <li>
          Categoria, conta/cartão e pessoa precisam ter o mesmo nome do app. Se não bater, o
          lançamento entra sem esse campo e você ajusta na Caixa de entrada.
        </li>
        <li>Linhas com erro ficam marcadas na coluna Status. Corrija e sincronize de novo.</li>
      </ul>
      <Button
        variant="outline"
        size="sm"
        onClick={() => void copy(SHEET_HEADERS.join("\t"), "Cabeçalho copiado. Cole na célula A1.")}
      >
        <ClipboardCopy aria-hidden /> Copiar cabeçalho (cole na célula A1)
      </Button>
    </div>
  );
}

export function SheetPanel() {
  const status = useSheetStatus();
  const connection = useSheetConnection();
  const connect = useConnectSheet();
  const disconnect = useDisconnectSheet();
  const sync = useSyncSheet();
  const [url, setUrl] = useState("");

  const conn = connection.data;
  return (
    <Panel
      title="Planilha de lançamentos"
      description="Lance gastos numa planilha do Google (você, sua família ou um agente). O app traz as linhas novas para a Caixa de entrada e você confirma."
    >
      {status.data && !status.data.configured ? (
        <p className="rounded-lg border border-border bg-muted/60 p-3 text-sm">
          A integração com planilhas ainda não foi ativada neste servidor.
        </p>
      ) : (
        <div className="space-y-4">
          {conn ? (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-border p-3">
              <div className="min-w-0 text-sm">
                <p className="flex items-center gap-2 font-medium">
                  <Check className="size-4 text-income" aria-hidden /> Planilha conectada
                </p>
                <p className="text-xs text-muted-foreground">
                  {conn.last_sync_at
                    ? `Última sincronização: ${new Date(conn.last_sync_at).toLocaleString("pt-BR")}`
                    : "Ainda não sincronizada"}
                  {conn.last_error ? ` · ${conn.last_error}` : ""}
                </p>
                <a
                  className="text-xs underline underline-offset-4"
                  href={`https://docs.google.com/spreadsheets/d/${conn.spreadsheet_id}`}
                  target="_blank"
                  rel="noreferrer"
                >
                  Abrir planilha
                </a>
              </div>
              <div className="flex gap-2">
                <Button size="sm" onClick={() => sync.mutate()} disabled={sync.isPending}>
                  <RefreshCw aria-hidden /> Sincronizar agora
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => disconnect.mutate()}
                  disabled={disconnect.isPending}
                >
                  Desconectar
                </Button>
              </div>
            </div>
          ) : (
            <form
              className="space-y-2"
              onSubmit={(event) => {
                event.preventDefault();
                connect.mutate(url.trim(), { onSuccess: () => setUrl("") });
              }}
            >
              <Field
                label="Link da sua planilha"
                hint="Cole o link do Google Planilhas e compartilhe a planilha, como editor, com o e-mail abaixo."
              >
                <div className="flex flex-wrap gap-2">
                  <Input
                    value={url}
                    onChange={(e) => setUrl(e.target.value)}
                    placeholder="https://docs.google.com/spreadsheets/d/…"
                    className="min-w-60 flex-1"
                  />
                  <Button type="submit" disabled={connect.isPending || url.trim().length < 10}>
                    <FileSpreadsheet aria-hidden /> Conectar
                  </Button>
                </div>
              </Field>
            </form>
          )}

          {!conn && status.data?.proofCode ? (
            <div className="space-y-1 rounded-lg border border-border p-3 text-sm">
              <p className="font-medium">Prova de que a planilha é sua</p>
              <p className="text-xs text-muted-foreground">
                Na aba <strong>{SHEET_NAME}</strong>, cole este código na célula{" "}
                <strong>{PROOF_CELL}</strong> antes de conectar. Isso impede que alguém conecte a
                planilha de outra pessoa.
              </p>
              <div className="flex flex-wrap items-center gap-2">
                <code className="rounded bg-muted px-1.5 py-0.5 text-xs">
                  {status.data.proofCode}
                </code>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => void copy(status.data?.proofCode ?? "", "Código copiado")}
                >
                  <ClipboardCopy aria-hidden /> Copiar
                </Button>
              </div>
            </div>
          ) : null}

          {status.data?.serviceEmail ? (
            <div className="flex flex-wrap items-center gap-2 text-sm">
              <span className="text-muted-foreground">E-mail para compartilhar:</span>
              <code className="rounded bg-muted px-1.5 py-0.5 text-xs">
                {status.data.serviceEmail}
              </code>
              <Button
                variant="ghost"
                size="sm"
                onClick={() => void copy(status.data?.serviceEmail ?? "", "E-mail copiado")}
              >
                <ClipboardCopy aria-hidden /> Copiar
              </Button>
            </div>
          ) : null}

          <Popover>
            <PopoverTrigger asChild>
              <Button variant="link" className="h-auto p-0">
                <Table2 aria-hidden /> Ver modelo da planilha
              </Button>
            </PopoverTrigger>
            <PopoverContent className="w-[min(92vw,44rem)]" align="start">
              <TemplatePreview />
            </PopoverContent>
          </Popover>
        </div>
      )}
    </Panel>
  );
}
