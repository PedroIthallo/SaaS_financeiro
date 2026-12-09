import { useState, type ReactNode } from "react";
import { ShieldCheck } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { supabase } from "@/integrations/supabase/client";
import { useAcceptTerms, useTermsAccepted } from "@/lib/api/terms";
import { PRIVACY_POLICY, TERMS_OF_USE, type LegalSection } from "@/lib/legal/documents";
import { LEGAL } from "@/lib/legal/legal-config";

function Document({ sections }: { sections: LegalSection[] }) {
  return (
    <div className="max-h-[42vh] space-y-4 overflow-y-auto rounded-lg border border-border p-4 text-sm leading-relaxed">
      <p className="text-xs text-muted-foreground">
        Versão de {LEGAL.updatedAt} · {LEGAL.serviceName}
      </p>
      {sections.map((section) => (
        <section key={section.title} className="space-y-2">
          <h3 className="font-semibold">{section.title}</h3>
          {section.paragraphs.map((text) => (
            <p key={text} className="text-muted-foreground">
              {text}
            </p>
          ))}
        </section>
      ))}
    </div>
  );
}

/** Só libera o app depois do aceite dos Termos de Uso e da Política de Privacidade. */
export function TermsGate({ children }: { children: ReactNode }) {
  const accepted = useTermsAccepted();
  const accept = useAcceptTerms();
  const [agree, setAgree] = useState(false);
  const [busy, setBusy] = useState(false);

  if (accepted.isLoading) return null;
  if (accepted.data) return <>{children}</>;

  async function confirm() {
    setBusy(true);
    try {
      await accept();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Não consegui registrar o aceite.");
      setBusy(false);
    }
  }

  async function decline() {
    await supabase.auth.signOut();
    window.location.assign("/auth");
  }

  return (
    <Dialog open>
      <DialogContent
        className="max-w-2xl [&>button]:hidden"
        onEscapeKeyDown={(e) => e.preventDefault()}
        onPointerDownOutside={(e) => e.preventDefault()}
        onInteractOutside={(e) => e.preventDefault()}
      >
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <ShieldCheck className="size-5" aria-hidden /> Termos de Uso e Privacidade
          </DialogTitle>
          <DialogDescription>
            Antes de entrar, leia como o {LEGAL.serviceName} funciona e como seus dados são
            tratados, conforme a LGPD.
          </DialogDescription>
        </DialogHeader>

        <Tabs defaultValue="termos">
          <TabsList>
            <TabsTrigger value="termos">Termos de Uso</TabsTrigger>
            <TabsTrigger value="privacidade">Política de Privacidade</TabsTrigger>
          </TabsList>
          <TabsContent value="termos">
            <Document sections={TERMS_OF_USE} />
          </TabsContent>
          <TabsContent value="privacidade">
            <Document sections={PRIVACY_POLICY} />
          </TabsContent>
        </Tabs>

        <label className="flex cursor-pointer items-start gap-3 text-sm">
          <Checkbox
            checked={agree}
            onCheckedChange={(value) => setAgree(value === true)}
            className="mt-0.5"
          />
          <span>
            Li e concordo com os Termos de Uso e com a Política de Privacidade, e autorizo o
            tratamento dos meus dados pessoais conforme descrito.
          </span>
        </label>

        <div className="flex flex-wrap justify-end gap-3">
          <Button variant="outline" onClick={decline} disabled={busy}>
            Recusar e sair
          </Button>
          <Button onClick={confirm} disabled={!agree || busy}>
            Autorizar e entrar
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
