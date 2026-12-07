import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { UIMessage } from "ai";

import { supabase } from "@/integrations/supabase/client";

export const assistantKeys = {
  threads: ["assistant_threads"] as const,
  messages: (threadId: string) => ["assistant_messages", threadId] as const,
};

export interface AssistantThread {
  id: string;
  title: string;
  updated_at: string;
}

async function currentUserId() {
  const { data } = await supabase.auth.getUser();
  if (!data.user) throw new Error("Sessão expirada. Entre novamente.");
  return data.user.id;
}

export function useAssistantThreads() {
  return useQuery({
    queryKey: assistantKeys.threads,
    queryFn: async (): Promise<AssistantThread[]> => {
      const { data, error } = await supabase
        .from("assistant_threads")
        .select("id,title,updated_at")
        .order("updated_at", { ascending: false });
      if (error) throw new Error(error.message);
      return data ?? [];
    },
  });
}

export function useAssistantMessages(threadId: string) {
  return useQuery({
    queryKey: assistantKeys.messages(threadId),
    enabled: Boolean(threadId),
    queryFn: async (): Promise<UIMessage[]> => {
      const { data, error } = await supabase
        .from("assistant_messages")
        .select("id,role,parts,created_at")
        .eq("thread_id", threadId)
        .order("created_at", { ascending: true });
      if (error) throw new Error(error.message);
      return (data ?? []).map((row) => ({
        id: row.id,
        role: row.role as UIMessage["role"],
        parts: (row.parts ?? []) as UIMessage["parts"],
      }));
    },
  });
}

export function useCreateThread() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (title?: string) => {
      const userId = await currentUserId();
      const { data, error } = await supabase
        .from("assistant_threads")
        .insert({ user_id: userId, title: title ?? "Nova conversa" })
        .select("id")
        .single();
      if (error) throw new Error(error.message);
      return data.id;
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: assistantKeys.threads }),
  });
}

export function useDeleteThread() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (threadId: string) => {
      const { error } = await supabase.from("assistant_threads").delete().eq("id", threadId);
      if (error) throw new Error(error.message);
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: assistantKeys.threads }),
  });
}

/** Persists one chat message (user or assistant) in the thread. */
export async function saveAssistantMessage(threadId: string, message: UIMessage) {
  const userId = await currentUserId();
  const { error } = await supabase.from("assistant_messages").insert({
    thread_id: threadId,
    user_id: userId,
    role: message.role,
    parts: message.parts as never,
  });
  if (error) console.error("Falha ao salvar mensagem", error.message);
  await supabase
    .from("assistant_threads")
    .update({ updated_at: new Date().toISOString() })
    .eq("id", threadId);
}

/** Uses the first user message as the conversation title. */
export async function maybeRenameThread(threadId: string, text: string) {
  const { data } = await supabase
    .from("assistant_threads")
    .select("title")
    .eq("id", threadId)
    .maybeSingle();
  if (data?.title && data.title !== "Nova conversa") return;
  const title = text.trim().slice(0, 60) || "Nova conversa";
  await supabase.from("assistant_threads").update({ title }).eq("id", threadId);
}
