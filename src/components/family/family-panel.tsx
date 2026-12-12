import { useState } from "react";
import { Copy, Link2, Trash2, Users } from "lucide-react";
import { toast } from "sonner";

import { ConfirmDialog } from "@/components/ui-kit/confirm-dialog";
import { Field } from "@/components/ui-kit/form-dialog";
import { EmptyState, Panel } from "@/components/ui-kit/panel";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { supabase } from "@/integrations/supabase/client";
import {
  inviteUrl,
  leaveFamily,
  useCreateInvite,
  useDeleteInvite,
  useFamilyInvites,
  useUpdateInvite,
  useWorkspace,
} from "@/lib/api/family";

async function copy(text: string) {
  try {
    await navigator.clipboard.writeText(text);
    toast.success("Link copiado");
  } catch {
    toast.error("Não consegui copiar. Selecione e copie o link manualmente.");
  }
}

export function FamilyPanel() {
  const workspace = useWorkspace();
  const invites = useFamilyInvites();
  const create = useCreateInvite();
  const update = useUpdateInvite();
  const remove = useDeleteInvite();
  const [label, setLabel] = useState("");
  const [canEdit, setCanEdit] = useState(true);

  if (workspace.data?.is_member) {
    return (
      <Panel title="Conta familiar" description="Você está trabalhando nos dados de outra pessoa.">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="text-sm">
            Conta de <strong>{workspace.data.owner_name}</strong> ·{" "}
            {workspace.data.can_edit ? "você pode editar e lançar" : "somente leitura"}
          </p>
          <ConfirmDialog
            title="Sair da conta familiar?"
            description="Você volta a ver apenas os seus próprios dados. Para entrar de novo será preciso um novo convite."
            onConfirm={async () => {
              try {
                await leaveFamily();
                window.location.assign("/dashboard");
              } catch (error) {
                toast.error(error instanceof Error ? error.message : "Não consegui sair.");
              }
            }}
            trigger={<Button variant="outline">Sair da conta familiar</Button>}
          />
        </div>
      </Panel>
    );
  }

  async function createInvite(event: React.FormEvent) {
    event.preventDefault();
    const { data } = await supabase.auth.getUser();
    const meta = data.user?.user_metadata as { full_name?: string; name?: string } | undefined;
    const ownerName = meta?.full_name ?? meta?.name ?? data.user?.email?.split("@")[0] ?? "";
    const invite = await create.mutateAsync({ label: label.trim(), canEdit, ownerName });
    setLabel("");
    void copy(inviteUrl(invite.token));
  }

  const rows = invites.data ?? [];

  return (
    <Panel
      title="Conta familiar"
      description="Convide outra pessoa por link. Ela entra com a conta dela e passa a ver (e, se você permitir, editar) os mesmos dados."
    >
      <form onSubmit={createInvite} className="flex flex-wrap items-end gap-3">
        <div className="min-w-48 flex-1">
          <Field label="Quem vai receber o link?" hint="Só para você identificar. Ex.: Esposa.">
            <Input value={label} onChange={(e) => setLabel(e.target.value)} />
          </Field>
        </div>
        <label className="flex items-center gap-2 pb-2 text-sm">
          <Switch checked={canEdit} onCheckedChange={setCanEdit} />
          Pode editar e fazer lançamentos
        </label>
        <Button type="submit" disabled={create.isPending}>
          <Link2 aria-hidden /> Gerar link
        </Button>
      </form>

      <div className="mt-5">
        {rows.length === 0 ? (
          <EmptyState icon={Users} message="Nenhum convite ainda." />
        ) : (
          <ul className="divide-y divide-border">
            {rows.map((invite) => (
              <li key={invite.id} className="flex flex-wrap items-center gap-3 py-3">
                <div className="min-w-0 flex-1">
                  <p className="font-medium">
                    {invite.label || "Convite"}{" "}
                    <Badge variant={invite.member_id ? "success" : "warning"}>
                      {invite.member_id ? "Ativo" : "Aguardando aceitar"}
                    </Badge>
                  </p>
                  <p className="truncate text-xs text-muted-foreground">
                    {invite.member_id
                      ? `Entrou como ${invite.member_name || "familiar"}`
                      : `Expira em ${new Date(invite.expires_at).toLocaleDateString("pt-BR")} · ${inviteUrl(invite.token)}`}
                  </p>
                </div>
                <label className="flex items-center gap-2 text-sm">
                  <Switch
                    checked={invite.can_edit}
                    onCheckedChange={(value) => update.mutate({ id: invite.id, can_edit: value })}
                  />
                  Pode editar
                </label>
                {!invite.member_id ? (
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => void copy(inviteUrl(invite.token))}
                  >
                    <Copy aria-hidden /> Copiar link
                  </Button>
                ) : null}
                <ConfirmDialog
                  title={invite.member_id ? "Remover acesso?" : "Cancelar convite?"}
                  description={
                    invite.member_id
                      ? "Essa pessoa deixa de ver seus dados imediatamente. Os lançamentos dela continuam na sua conta."
                      : "O link deixa de funcionar."
                  }
                  onConfirm={() => remove.mutate(invite.id)}
                  trigger={
                    <Button variant="ghost" size="icon" aria-label="Remover convite">
                      <Trash2 className="size-4 text-destructive" />
                    </Button>
                  }
                />
              </li>
            ))}
          </ul>
        )}
      </div>
    </Panel>
  );
}
