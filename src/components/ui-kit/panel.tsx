import type { LucideIcon } from "lucide-react";
import { Inbox } from "lucide-react";
import type { ReactNode } from "react";

import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export function Panel({
  title,
  description,
  actions,
  children,
  className,
}: {
  title?: string;
  description?: string;
  actions?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <section className={cn("surface-panel print-break p-5 sm:p-6", className)}>
      {(title || actions) && (
        <header className="mb-5 flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            {title ? <h2 className="text-base font-semibold text-foreground">{title}</h2> : null}
            {description ? (
              <p className="mt-0.5 text-sm text-muted-foreground">{description}</p>
            ) : null}
          </div>
          {actions ? <div className="no-print flex items-center gap-2">{actions}</div> : null}
        </header>
      )}
      {children}
    </section>
  );
}

/**
 * Estado vazio amigável: explica o que aparece aqui e oferece a ação direta.
 * `action` é opcional para listas que são só leitura.
 */
export function EmptyState({
  message,
  title,
  icon: Icon = Inbox,
  actionLabel,
  onAction,
  action,
}: {
  message: string;
  title?: string;
  icon?: LucideIcon;
  actionLabel?: string;
  onAction?: () => void;
  action?: ReactNode;
}) {
  return (
    <div className="flex flex-col items-center rounded-xl border border-dashed border-border bg-muted/40 px-6 py-10 text-center">
      <span className="flex size-11 items-center justify-center rounded-full bg-secondary text-brand">
        <Icon className="size-5" aria-hidden />
      </span>
      {title ? <p className="mt-4 text-sm font-semibold text-foreground">{title}</p> : null}
      <p className={cn("max-w-sm text-sm text-muted-foreground", title ? "mt-1" : "mt-4")}>
        {message}
      </p>
      {action ? <div className="mt-4">{action}</div> : null}
      {!action && actionLabel && onAction ? (
        <Button className="mt-4" size="sm" onClick={onAction}>
          {actionLabel}
        </Button>
      ) : null}
    </div>
  );
}
