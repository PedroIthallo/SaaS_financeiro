import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";
import { acceptInvite, pendingInvite } from "@/lib/api/family";

export const Route = createFileRoute("/convite/$token")({
  ssr: false,
  head: () => ({
    meta: [
      { title: "Convite — SaasFin" },
      { name: "robots", content: "noindex" },
      { name: "referrer", content: "no-referrer" },
    ],
  }),
  component: InvitePage,
});

function InvitePage() {
  const { token } = Route.useParams();
  const navigate = useNavigate();
  const [ready, setReady] = useState(false);
  const [busy, setBusy] = useState(false);
  const [preview, setPreview] = useState<{
    owner_name: string;
    owner_email: string | null;
    can_edit: boolean;
    state: "ok" | "used" | "expired";
  } | null>(null);
  const [previewLoaded, setPreviewLoaded] = useState(false);

  useEffect(() => {
    void supabase.auth.getUser().then(({ data }) => {
      if (!data.user) {
        pendingInvite.set(token);
        void navigate({ to: "/auth", replace: true });
      } else {
        setReady(true);
        void supabase.rpc("invite_preview" as never, { p_token: token } as never).then((res) => {
          const row = (res.data as unknown as NonNullable<typeof preview>[] | null)?.[0] ?? null;
          setPreview(row);
          setPreviewLoaded(true);
        });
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

  if (!ready || !previewLoaded) return null;

  const unavailable = !preview
    ? "Este convite não existe ou foi removido."
    : preview.state === "expired"
      ? "Este convite expirou. Peça um novo ao titular."
      : preview.state === "used"
        ? "Este convite já foi usado."
        : null;

  return (
    <main className="mx-auto flex min-h-screen max-w-md flex-col justify-center gap-5 p-6">
      <h1 className="text-2xl font-semibold">Você recebeu um convite</h1>
      {unavailable ? (
        <>
          <p className="text-muted-foreground">{unavailable}</p>
          <Button onClick={() => void navigate({ to: "/dashboard" })}>Ir para o app</Button>
        </>
      ) : (
        <>
          <p className="text-muted-foreground">
            <strong className="text-foreground">{preview?.owner_name}</strong>
            {preview?.owner_email ? ` (${preview.owner_email})` : ""} convidou você para trabalhar
            na conta financeira dela(e).{" "}
            {preview?.can_edit
              ? "Você poderá ver e editar os lançamentos."
              : "Você poderá apenas ver (somente leitura)."}{" "}
            Se você não conhece essa pessoa, não aceite.
          </p>
          <p className="text-sm text-muted-foreground">
            Enquanto estiver nela, você não vê os seus próprios dados; dá para sair a qualquer
            momento em Configurações.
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
        </>
      )}
    </main>
  );
}
