import { ArrowDownRight, ArrowUpRight } from "lucide-react";
import type { LucideIcon } from "lucide-react";

import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";
import { formatCurrency, formatPercent } from "@/lib/finance/money";

type Tone = "default" | "positive" | "negative" | "brand";

const TONE_TEXT: Record<Tone, string> = {
  default: "text-foreground",
  positive: "text-success",
  negative: "text-destructive",
  brand: "text-brand",
};

const TONE_ICON: Record<Tone, string> = {
  default: "bg-muted text-muted-foreground",
  positive: "bg-success-soft text-success-soft-foreground",
  negative: "bg-danger-soft text-danger-soft-foreground",
  brand: "bg-secondary text-brand",
};

export function StatCard({
  label,
  value,
  icon: Icon,
  hint,
  changeRate,
  tone = "default",
  loading = false,
  size = "md",
  invertChange = true,
}: {
  label: string;
  value: number | string;
  icon?: LucideIcon;
  hint?: string;
  changeRate?: number;
  tone?: Tone;
  loading?: boolean;
  size?: "md" | "lg";
  /** true: subir é ruim (despesas). false: subir é bom (receitas). */
  invertChange?: boolean;
}) {
  const hasChange = typeof changeRate === "number" && Number.isFinite(changeRate);
  const rising = hasChange && (changeRate as number) > 0;
  const bad = hasChange && (invertChange ? rising : !rising);

  return (
    <article className="surface-panel print-break p-4 sm:p-5">
      <div className="flex items-center justify-between gap-2">
        <p className="text-sm font-medium text-muted-foreground">{label}</p>
        {Icon ? (
          <span
            className={cn("flex size-9 items-center justify-center rounded-xl", TONE_ICON[tone])}
          >
            <Icon className="size-4" aria-hidden />
          </span>
        ) : null}
      </div>
      {loading ? (
        <Skeleton className="mt-3 h-8 w-32" />
      ) : (
        <p
          className={cn(
            "text-numeric mt-3 font-extrabold tracking-tight",
            size === "lg" ? "text-3xl lg:text-4xl" : "text-xl sm:text-2xl",
            TONE_TEXT[tone],
          )}
        >
          {typeof value === "number" ? formatCurrency(value) : value}
        </p>
      )}
      {!loading && hasChange ? (
        <p
          className={cn(
            "mt-1.5 inline-flex items-center gap-1 text-xs font-medium",
            bad ? "text-destructive" : "text-success",
          )}
        >
          {rising ? (
            <ArrowUpRight className="size-3.5" aria-hidden />
          ) : (
            <ArrowDownRight className="size-3.5" aria-hidden />
          )}
          {formatPercent(Math.abs(changeRate as number))} vs. mês anterior
        </p>
      ) : null}
      {!loading && hint ? <p className="mt-1.5 text-xs text-muted-foreground">{hint}</p> : null}
    </article>
  );
}
