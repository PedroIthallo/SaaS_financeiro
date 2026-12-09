import { useQuery, useQueryClient } from "@tanstack/react-query";

import { supabase } from "@/integrations/supabase/client";
import { LEGAL } from "@/lib/legal/legal-config";

const key = ["terms", LEGAL.version] as const;

export function useTermsAccepted() {
  return useQuery({
    queryKey: key,
    staleTime: Infinity,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("terms_acceptances" as never)
        .select("id")
        .eq("version", LEGAL.version)
        .limit(1);
      if (error) throw new Error(error.message);
      return (data?.length ?? 0) > 0;
    },
  });
}

export function useAcceptTerms() {
  const queryClient = useQueryClient();
  return async () => {
    const { error } = await supabase
      .from("terms_acceptances" as never)
      .upsert({ version: LEGAL.version, user_agent: navigator.userAgent.slice(0, 300) } as never, {
        onConflict: "user_id,version",
        ignoreDuplicates: true,
      });
    if (error) throw new Error(error.message);
    queryClient.setQueryData(key, true);
  };
}
