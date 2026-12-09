import { createFileRoute, Outlet, redirect } from "@tanstack/react-router";

import { TermsGate } from "@/components/legal/terms-gate";
import { AppShell } from "@/components/layout/app-shell";
import { supabase } from "@/integrations/supabase/client";
import { pendingInvite } from "@/lib/api/family";

export const Route = createFileRoute("/_authenticated")({
  ssr: false,
  beforeLoad: async () => {
    const { data, error } = await supabase.auth.getUser();
    if (error || !data.user) throw redirect({ to: "/auth" });
    const invite = pendingInvite.get();
    if (invite) throw redirect({ to: "/convite/$token", params: { token: invite } });
    return { user: data.user };
  },
  component: () => (
    <TermsGate>
      <AppShell>
        <Outlet />
      </AppShell>
    </TermsGate>
  ),
});
