import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";

import { ConfirmDialog } from "@/components/ui-kit/confirm-dialog";
import { Field, FormDialog } from "@/components/ui-kit/form-dialog";
import { DeleteAccountPanel } from "@/components/family/delete-account-panel";
import { SheetPanel } from "@/components/family/sheet-panel";
import { FamilyPanel } from "@/components/family/family-panel";
import { PageHeader } from "@/components/ui-kit/page-header";
import { EmptyState, Panel } from "@/components/ui-kit/panel";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { supabase } from "@/integrations/supabase/client";
import { qk } from "@/lib/api/queries";
import { useDeleteRow, useUpsertRow } from "@/lib/api/mutations";
import { useFinanceData } from "@/lib/api/use-finance-data";
import type { TxKind } from "@/lib/finance/types";

export const Route = createFileRoute("/_authenticated/configuracoes")({
  head: () => ({
    meta: [
      { title: "Configurações — SaasFin" },
      { name: "description", content: "Perfil, meta de economia e categorias personalizadas." },
      { property: "og:title", content: "Configurações — SaasFin" },
      { property: "og:description", content: "Ajuste seu perfil e suas categorias." },
    ],
  }),
  component: SettingsPage,
});

const NONE = "__none";

function SettingsPage() {
  const data = useFinanceData(new Date());
  const upsertProfile = useUpsertRow("profiles", [qk.profile]);
  const upsertCategory = useUpsertRow("categories", [qk.categories]);
  const removeCategory = useDeleteRow("categories", [qk.categories]);

  const [fullName, setFullName] = useState("");
  const [targetRate, setTargetRate] = useState("");
  const [password, setPassword] = useState("");

  const [catName, setCatName] = useState("");
  const [catKind, setCatKind] = useState<TxKind>("EXPENSE");
  const [catParent, setCatParent] = useState(NONE);

  const profile = data.profile;
  const parents = data.categories.filter((c) => !c.parent_id);

  async function saveProfile(event: React.FormEvent) {
    event.preventDefault();
    if (!profile) return;
    await upsertProfile.mutateAsync({
      id: profile.id,
      full_name: (fullName || profile.full_name || "").trim().slice(0, 100) || null,
      savings_target_rate: Math.min(
        Math.max(Number(targetRate || profile.savings_target_rate), 0),
        100,
      ),
    });
  }

  async function changePassword(event: React.FormEvent) {
    event.preventDefault();
    if (password.length < 8) {
      toast.error("A senha deve ter ao menos 8 caracteres.");
      return;
    }
    const { error } = await supabase.auth.updateUser({ password });
    if (error) toast.error("Não foi possível alterar a senha.");
    else {
      toast.success("Senha atualizada.");
      setPassword("");
    }
  }

  return (
    <div className="space-y-6">
      <PageHeader title="Configurações" description="Perfil, planejamento e categorias." />

      <div className="grid gap-4 lg:grid-cols-2">
        <Panel title="Perfil e planejamento">
          <form className="space-y-4" onSubmit={saveProfile}>
            <Field label="Nome">
              <Input
                value={fullName || (profile?.full_name ?? "")}
                onChange={(e) => setFullName(e.target.value)}
                maxLength={100}
              />
            </Field>
            <Field label="Meta de economia (% da renda)">
              <Input
                type="number"
                min={0}
                max={100}
                value={targetRate || String(profile?.savings_target_rate ?? 20)}
                onChange={(e) => setTargetRate(e.target.value)}
              />
            </Field>
            <Button type="submit">Salvar perfil</Button>
          </form>
        </Panel>

        <Panel title="Segurança">
          <form className="space-y-4" onSubmit={changePassword}>
            <Field label="Nova senha">
              <Input
                type="password"
                autoComplete="new-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
              />
            </Field>
            <p className="text-xs text-muted-foreground">Mínimo de 8 caracteres.</p>
            <Button type="submit" variant="outline">
              Alterar senha
            </Button>
          </form>
        </Panel>
      </div>

      <SheetPanel />

      <FamilyPanel />

      <Panel
        title="Categorias"
        description="Categorias e subcategorias usadas nos lançamentos e no orçamento."
        actions={
          <FormDialog
            title="Nova categoria"
            trigger={
              <Button size="sm">
                <Plus aria-hidden /> Nova categoria
              </Button>
            }
            onSubmit={async () => {
              if (!catName.trim()) return false;
              await upsertCategory.mutateAsync({
                name: catName.trim(),
                kind: catKind,
                parent_id: catParent === NONE ? null : catParent,
              });
              setCatName("");
              return true;
            }}
          >
            <Field label="Nome">
              <Input value={catName} onChange={(e) => setCatName(e.target.value)} required />
            </Field>
            <Field label="Tipo">
              <Select value={catKind} onValueChange={(v) => setCatKind(v as TxKind)}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="EXPENSE">Despesa</SelectItem>
                  <SelectItem value="INCOME">Receita</SelectItem>
                </SelectContent>
              </Select>
            </Field>
            <Field label="Categoria pai">
              <Select value={catParent} onValueChange={setCatParent}>
                <SelectTrigger>
                  <SelectValue placeholder="Nenhuma" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={NONE}>Nenhuma (categoria principal)</SelectItem>
                  {parents.map((c) => (
                    <SelectItem key={c.id} value={c.id}>
                      {c.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Field>
          </FormDialog>
        }
      >
        {data.categories.length === 0 ? (
          <EmptyState message="Nenhuma categoria cadastrada." />
        ) : (
          <div className="grid gap-6 md:grid-cols-2">
            {parents.map((parent) => (
              <div key={parent.id}>
                <div className="flex items-center justify-between">
                  <p className="font-medium">
                    {parent.name}{" "}
                    <span className="text-xs text-muted-foreground">
                      {parent.kind === "INCOME" ? "receita" : "despesa"}
                    </span>
                  </p>
                  <ConfirmDialog
                    title="Excluir este registro?"
                    description="Essa ação não pode ser desfeita."
                    onConfirm={() => removeCategory.mutate(parent.id)}
                    trigger={
                      <Button variant="ghost" size="icon" aria-label={`Excluir ${parent.name}`}>
                        <Trash2 className="size-4" />
                      </Button>
                    }
                  />
                </div>
                <ul className="mt-1 space-y-1 text-sm text-muted-foreground">
                  {data.categories
                    .filter((c) => c.parent_id === parent.id)
                    .map((child) => (
                      <li key={child.id} className="flex items-center justify-between">
                        <span>— {child.name}</span>
                        <ConfirmDialog
                          title="Excluir este registro?"
                          description="Essa ação não pode ser desfeita."
                          onConfirm={() => removeCategory.mutate(child.id)}
                          trigger={
                            <Button
                              variant="ghost"
                              size="icon"
                              aria-label={`Excluir ${child.name}`}
                            >
                              <Trash2 className="size-3.5" />
                            </Button>
                          }
                        />
                      </li>
                    ))}
                </ul>
              </div>
            ))}
          </div>
        )}
      </Panel>

      <DeleteAccountPanel />
    </div>
  );
}
