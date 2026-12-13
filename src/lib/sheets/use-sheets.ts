import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef } from "react";
import { toast } from "sonner";

import { supabase } from "@/integrations/supabase/client";
import { useWorkspace } from "@/lib/api/family";
import { connectSheet, disconnectSheet, getSheetStatus, syncSheet } from "./sheets.functions";

export interface SheetConnection {
  id: string;
  spreadsheet_id: string;
  last_sync_at: string | null;
  last_error: string | null;
}

export interface InboxEntry {
  id: string;
  row_number: number | null;
  entry_date: string;
  description: string;
  amount: number;
  kind: "INCOME" | "EXPENSE";
  category_name: string | null;
  account_name: string | null;
  person_name: string | null;
  source: "sheet" | "statement";
  category_id: string | null;
  account_id: string | null;
  card_id: string | null;
  suggestion: "history" | "rule" | "ai" | null;
  possible_duplicate: boolean;
  status: "pending" | "approved" | "rejected";
  created_at: string;
}

export const sheetKeys = {
  status: ["sheet-status"] as const,
  connection: ["sheet-connection"] as const,
  inbox: ["inbox"] as const,
};

export function useSheetStatus() {
  return useQuery({
    queryKey: sheetKeys.status,
    queryFn: () => getSheetStatus(),
    staleTime: Infinity,
  });
}

export function useSheetConnection() {
  return useQuery({
    queryKey: sheetKeys.connection,
    queryFn: async (): Promise<SheetConnection | null> => {
      const { data, error } = await supabase
        .from("sheet_connections" as never)
        .select("id,spreadsheet_id,last_sync_at,last_error")
        .maybeSingle();
      if (error) throw new Error(error.message);
      return data as unknown as SheetConnection | null;
    },
  });
}

export function useInbox() {
  return useQuery({
    queryKey: sheetKeys.inbox,
    queryFn: async (): Promise<InboxEntry[]> => {
      const { data, error } = await supabase
        .from("inbox_entries" as never)
        .select("*")
        .eq("status", "pending")
        .order("entry_date", { ascending: true })
        .limit(500);
      if (error) throw new Error(error.message);
      return ((data ?? []) as unknown as InboxEntry[]).map((e) => ({
        ...e,
        amount: Number(e.amount),
      }));
    },
  });
}

export function useConnectSheet() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (url: string) => connectSheet({ data: { url } }),
    onSuccess: () => {
      toast.success("Planilha conectada");
      void queryClient.invalidateQueries({ queryKey: sheetKeys.connection });
    },
    onError: (error: Error) => toast.error(error.message),
  });
}

export function useDisconnectSheet() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: () => disconnectSheet(),
    onSuccess: () => {
      toast.success("Planilha desconectada");
      void queryClient.invalidateQueries({ queryKey: sheetKeys.connection });
    },
    onError: (error: Error) => toast.error(error.message),
  });
}

export function useSyncSheet(options: { silent?: boolean } = {}) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: () => syncSheet(),
    onSuccess: (result) => {
      if (!options.silent || result.imported > 0) {
        toast.success(
          result.imported > 0
            ? `${result.imported} novo(s) na Caixa de entrada${result.errors ? ` · ${result.errors} com erro na planilha` : ""}`
            : result.errors > 0
              ? `${result.errors} linha(s) com erro. Veja a coluna Status na planilha.`
              : "Nada novo na planilha",
        );
      }
      void queryClient.invalidateQueries({ queryKey: sheetKeys.inbox });
      void queryClient.invalidateQueries({ queryKey: sheetKeys.connection });
    },
    onError: (error: Error) => {
      if (!options.silent) toast.error(error.message);
    },
  });
}

/** Sincroniza sozinho ao abrir o app (no máximo a cada 5 minutos) para quem pode editar. */
export function useAutoSheetSync() {
  const connection = useSheetConnection();
  const status = useSheetStatus();
  const workspace = useWorkspace();
  const sync = useSyncSheet({ silent: true });
  const fired = useRef(false);
  const canWrite = workspace.data?.can_edit === true;

  useEffect(() => {
    if (fired.current || !connection.data || !status.data?.configured || !canWrite) return;
    const last = connection.data.last_sync_at ? Date.parse(connection.data.last_sync_at) : 0;
    if (Date.now() - last < 5 * 60_000) return;
    fired.current = true;
    sync.mutate();
  }, [connection.data, status.data, canWrite, sync]);
}
