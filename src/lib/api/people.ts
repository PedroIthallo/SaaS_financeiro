import { useQuery } from "@tanstack/react-query";
import { useCallback, useSyncExternalStore } from "react";

import { supabase } from "@/integrations/supabase/client";

export interface Person {
  id: string;
  name: string;
  is_owner: boolean;
}

/** Pessoas do espaço de trabalho: titular + familiares. Com uma só pessoa, a separação some da tela. */
export function usePeople() {
  const query = useQuery({
    queryKey: ["workspace-people"],
    staleTime: 60_000,
    queryFn: async (): Promise<{ people: Person[]; meId: string }> => {
      const [{ data, error }, { data: auth }] = await Promise.all([
        supabase.rpc("workspace_people" as never),
        supabase.auth.getUser(),
      ]);
      if (error) throw new Error(error.message);
      return { people: (data ?? []) as unknown as Person[], meId: auth.user?.id ?? "" };
    },
  });
  const people = query.data?.people ?? [];
  const meId = query.data?.meId ?? "";
  return {
    people,
    meId,
    hasFamily: people.length > 1,
    nameOf: (id: string | null | undefined) => {
      const person = people.find((p) => p.id === id);
      if (!person) return "";
      return person.id === meId ? `${person.name} (você)` : person.name;
    },
  };
}

// --- Visão atual: "all" (todos) ou o id de uma pessoa ---------------------------------------
const KEY = "saasfin:person-view";
const listeners = new Set<() => void>();
const read = () => (typeof window === "undefined" ? "all" : (localStorage.getItem(KEY) ?? "all"));

export function setPersonView(value: string) {
  localStorage.setItem(KEY, value);
  listeners.forEach((l) => l());
}

export function usePersonView(): string {
  return useSyncExternalStore(
    useCallback((cb) => {
      listeners.add(cb);
      return () => listeners.delete(cb);
    }, []),
    read,
    () => "all",
  );
}

/** Mantém só as linhas da pessoa escolhida (ou todas). Linhas antigas sem pessoa contam como do titular. */
export function byPerson<T extends { person_id: string | null }>(rows: T[], view: string): T[] {
  return view === "all" ? rows : rows.filter((row) => row.person_id === view);
}
