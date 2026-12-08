import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";
import { acceptInvite, pendingInvite } from "@/lib/api/family";

export const Route = createFileRoute("/convite/$token")({
  ssr: false,
  head: () => ({ meta: [{ title: "Convite — SaasFin" }, { name: "robots", content: "noindex" }] }),
  component: InvitePage,
});

function InvitePage() {
  const { token } = Route.useParams();
  const navigate = useNavigate();
  const [ready, setReady] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    void supabase.auth.getUser().then(({ data }) => {
      if (!data.user) {
        pendingInvite.set(token);
        void navigate({ to: "/auth", replace: true });
      } else {
        setReady(true);
      }
    });
  }, [token, navigate]);

  async function accept() {
    setBusy(true);
    try {
      const { data } = await supabase.auth.getUser();
      const meta = data.user?.user_metadata as { full_name?: string; name?: string } | undefined;
      const name = meta?.full_name ?? meta?.name ?? data.user?.email?.split("@")[0] ?? "";
      await acceptInvite(token, name);
      pendingInvite.clear();
      toast.success("Convite aceito!");
      window.location.assign("/dashboard");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Não consegui aceitar o convite.");
      setBusy(false);
    }
  }

  if (!ready) return null;
  return (
    <main className="mx-auto flex min-h-screen max-w-md flex-col justify-center gap-5 p-6">
      <h1 className="text-2xl font-semibold">Você recebeu um convite</h1>
      <p className="text-muted-foreground">
        Ao aceitar, você passa a trabalhar na conta financeira de quem te convidou, vendo os mesmos
        lançamentos, contas e metas. Enquanto estiver nela, você não vê os seus próprios dados; dá
        para sair dela a qualquer momento em Configurações.
      </p>
      <div className="flex gap-3">
        <Button onClick={accept} disabled={busy}>
          Aceitar convite
        </Button>
        <Button
          variant="outline"
          onClick={() => {
            pendingInvite.clear();
            void navigate({ to: "/dashboard" });
          }}
        >
          Agora não
        </Button>
      </div>
    </main>
  );
}
