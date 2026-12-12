import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";

import { supabase } from "@/integrations/supabase/client";

export interface FamilyInvite {
  id: string;
  token: string;
  label: string | null;
  owner_name: string | null;
  can_edit: boolean;
  member_id: string | null;
  member_name: string | null;
  accepted_at: string | null;
  created_at: string;
  expires_at: string;
  owner_id: string;
}

export interface WorkspaceInfo {
  is_member: boolean;
  owner_name: string | null;
  can_edit: boolean;
}

const PENDING_KEY = "saasfin:pending-invite";
export const pendingInvite = {
  get: () => (typeof window === "undefined" ? null : window.localStorage.getItem(PENDING_KEY)),
  set: (token: string) => window.localStorage.setItem(PENDING_KEY, token),
  clear: () => window.localStorage.removeItem(PENDING_KEY),
};

export const familyKeys = {
  workspace: ["workspace"] as const,
  invites: ["family-invites"] as const,
};

export const inviteUrl = (token: string) => `${window.location.origin}/convite/${token}`;

/** Em qual conta o usuário está trabalhando: a própria ou a de quem o convidou. */
export function useWorkspace() {
  return useQuery({
    queryKey: familyKeys.workspace,
    staleTime: 60_000,
    queryFn: async (): Promise<WorkspaceInfo> => {
      const { data, error } = await supabase.rpc("my_workspace_info" as never);
      if (error) throw new Error(error.message);
      const row = (data as unknown as WorkspaceInfo[] | null)?.[0];
      return row ?? { is_member: false, owner_name: null, can_edit: true };
    },
  });
}

export function useFamilyInvites() {
  return useQuery({
    queryKey: familyKeys.invites,
    queryFn: async (): Promise<FamilyInvite[]> => {
      const { data: auth } = await supabase.auth.getUser();
      const { data, error } = await supabase
        .from("family_invites" as never)
        .select("*")
        .eq("owner_id", auth.user?.id ?? "")
        .order("created_at", { ascending: false });
      if (error) throw new Error(error.message);
      return (data ?? []) as unknown as FamilyInvite[];
    },
  });
}

export function useCreateInvite() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (input: { label: string; canEdit: boolean; ownerName: string }) => {
      const { data, error } = await supabase
        .from("family_invites" as never)
        .insert({
          label: input.label || null,
          can_edit: input.canEdit,
          owner_name: input.ownerName || null,
        } as never)
        .select("*")
        .single();
      if (error) throw new Error(error.message);
      return data as unknown as FamilyInvite;
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: familyKeys.invites }),
    onError: (error: Error) => toast.error(error.message),
  });
}

export function useUpdateInvite() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (input: { id: string; can_edit: boolean }) => {
      const { error } = await supabase
        .from("family_invites" as never)
        .update({ can_edit: input.can_edit } as never)
        .eq("id", input.id);
      if (error) throw new Error(error.message);
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: familyKeys.invites }),
    onError: (error: Error) => toast.error(error.message),
  });
}

export function useDeleteInvite() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase
        .from("family_invites" as never)
        .delete()
        .eq("id", id);
      if (error) throw new Error(error.message);
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: familyKeys.invites }),
    onError: (error: Error) => toast.error(error.message),
  });
}

/** Sai da conta familiar: apaga o vínculo do próprio usuário e volta aos dados dele. */
export async function leaveFamily() {
  const { data: auth } = await supabase.auth.getUser();
  const { error } = await supabase
    .from("family_invites" as never)
    .delete()
    .eq("member_id", auth.user?.id ?? "");
  if (error) throw new Error(error.message);
}

export async function acceptInvite(token: string, name: string) {
  const { data, error } = await supabase.rpc(
    "accept_family_invite" as never,
    {
      p_token: token,
      p_name: name,
    } as never,
  );
  if (error) throw new Error(error.message);
  return (data as unknown as { owner_name: string | null; can_edit: boolean }[])[0];
}
