import { forwardRef } from "react";
import type { ComponentProps } from "react";

import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";

/**
 * Campo de valor em reais. Mantém o estado como texto (o mesmo que as telas já
 * enviam para `parseAmountInput`), mas aceita só dígitos, vírgula e ponto e
 * mostra o prefixo "R$" para evitar dúvida de formato.
 */
export const CurrencyInput = forwardRef<
  HTMLInputElement,
  Omit<ComponentProps<"input">, "onChange" | "value"> & {
    value: string;
    onValueChange: (value: string) => void;
  }
>(({ value, onValueChange, className, ...props }, ref) => (
  <div className="relative">
    <span className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-sm text-muted-foreground">
      R$
    </span>
    <Input
      ref={ref}
      inputMode="decimal"
      autoComplete="off"
      placeholder="0,00"
      className={cn("text-numeric pl-10", className)}
      value={value}
      onChange={(event) => onValueChange(event.target.value.replace(/[^\d.,]/g, ""))}
      {...props}
    />
  </div>
));
CurrencyInput.displayName = "CurrencyInput";
