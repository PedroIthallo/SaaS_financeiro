import { useState } from "react";
import { Trash2 } from "lucide-react";
import { toast } from "sonner";

import { Panel } from "@/components/ui-kit/panel";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { supabase } from "@/integrations/supabase/client";
import { useWorkspace } from "@/lib/api/family";

const PHRASE = "EXCLUIR MINHA CONTA";

/** Exclusão da própria conta e dos dados (LGPD, art. 18). */
export function DeleteAccountPanel() {
  const workspace = useWorkspace();
  const [open, setOpen] = useState(false);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const isMember = workspace.data?.is_member === true;

  async function remove() {
    setBusy(true);
    const { error } = await supabase.rpc(
      "delete_my_account" as never,
      {
        p_confirm: text,
      } as never,
    );
    if (error) {
      toast.error(error.message);
      setBusy(false);
      return;
    }
    await supabase.auth.signOut();
    window.location.assign("/auth");
  }

  return (
    <Panel
      title="Excluir minha conta"
      description="Apaga a sua conta e os dados dela, de forma definitiva."
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="max-w-xl text-sm text-muted-foreground">
          {isMember
            ? "Você é familiar de outra conta. Sua conta de acesso será excluída; o que você lançou continua com o titular."
            : "Serão excluídos todos os seus lançamentos, contas, cartões, metas, investimentos e convites. Familiares convidados perdem o acesso. Exporte os dados em Relatórios antes, se quiser guardá-los."}
        </p>
        <Button variant="outline" onClick={() => setOpen(true)}>
          <Trash2 aria-hidden className="text-destructive" /> Excluir minha conta
        </Button>
      </div>

      <Dialog open={open} onOpenChange={(value) => !busy && setOpen(value)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Excluir a conta definitivamente?</DialogTitle>
            <DialogDescription>
              Não dá para desfazer. Para confirmar, digite <strong>{PHRASE}</strong>.
            </DialogDescription>
          </DialogHeader>
          <Input
            value={text}
            onChange={(e) => setText(e.target.value)}
            autoComplete="off"
            aria-label="Frase de confirmação"
          />
          <div className="flex justify-end gap-3">
            <Button variant="outline" onClick={() => setOpen(false)} disabled={busy}>
              Cancelar
            </Button>
            <Button variant="destructive" onClick={remove} disabled={text !== PHRASE || busy}>
              Excluir para sempre
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </Panel>
  );
}
