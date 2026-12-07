import { useRef, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { Camera, Loader2, Upload } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Panel } from "@/components/ui-kit/panel";
import { scanBill, type BillScanResult } from "@/lib/ai/bill-scan.functions";

const MAX_BYTES = 15 * 1024 * 1024;

function toDataUrl(file: File) {
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error("Não foi possível ler o arquivo."));
    reader.readAsDataURL(file);
  });
}

/** Upload/foto de conta: lê os dados com IA e devolve para o formulário. */
export function BillScan({ onScanned }: { onScanned: (result: BillScanResult) => void }) {
  const run = useServerFn(scanBill);
  const [loading, setLoading] = useState(false);
  const [lastFile, setLastFile] = useState<string | null>(null);
  const cameraRef = useRef<HTMLInputElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  async function handleFile(file: File | undefined | null) {
    if (!file) return;
    if (file.size > MAX_BYTES) {
      toast.error("Arquivo muito grande (máximo 15 MB).");
      return;
    }
    setLoading(true);
    setLastFile(file.name);
    try {
      const fileData = await toDataUrl(file);
      const result = await run({
        data: {
          filename: file.name,
          mimeType: file.type || "application/octet-stream",
          fileData,
        },
      });
      onScanned(result);
      toast.success("Dados lidos. Confira antes de salvar.");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Falha ao ler o arquivo.");
    } finally {
      setLoading(false);
      if (cameraRef.current) cameraRef.current.value = "";
      if (fileRef.current) fileRef.current.value = "";
    }
  }

  return (
    <Panel
      title="Ler conta automaticamente"
      description="Tire uma foto ou envie o PDF da conta de água, energia, telefone ou internet. O valor e o vencimento são preenchidos para você conferir."
    >
      <div
        className="flex flex-col items-center gap-3 rounded-lg border border-dashed border-border px-4 py-8 text-center"
        onDragOver={(event) => event.preventDefault()}
        onDrop={(event) => {
          event.preventDefault();
          void handleFile(event.dataTransfer.files?.[0]);
        }}
      >
        {loading ? (
          <p className="flex items-center gap-2 text-sm text-muted-foreground">
            <Loader2 className="size-4 animate-spin" /> Lendo {lastFile}...
          </p>
        ) : (
          <p className="text-sm text-muted-foreground">
            Arraste o arquivo aqui, envie um PDF/imagem ou use a câmera.
          </p>
        )}
        <div className="flex flex-wrap justify-center gap-2">
          <Button
            type="button"
            variant="secondary"
            disabled={loading}
            onClick={() => cameraRef.current?.click()}
          >
            <Camera className="mr-2 size-4" /> Tirar foto
          </Button>
          <Button
            type="button"
            variant="outline"
            disabled={loading}
            onClick={() => fileRef.current?.click()}
          >
            <Upload className="mr-2 size-4" /> Enviar arquivo
          </Button>
        </div>
        <input
          ref={cameraRef}
          type="file"
          accept="image/*"
          capture="environment"
          className="hidden"
          onChange={(event) => void handleFile(event.target.files?.[0])}
        />
        <input
          ref={fileRef}
          type="file"
          accept="image/*,application/pdf"
          className="hidden"
          onChange={(event) => void handleFile(event.target.files?.[0])}
        />
      </div>
    </Panel>
  );
}
