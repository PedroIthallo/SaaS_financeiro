import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

/** Cor da barra de progresso de limite/uso: verde até 80%, aviso até 100%, erro acima. */
export function usageToneClass(percent: number) {
  if (percent >= 100) return "bg-destructive";
  if (percent >= 80) return "bg-warning";
  return "bg-brand";
}
