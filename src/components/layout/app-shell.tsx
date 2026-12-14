import { Link, useNavigate, useRouterState } from "@tanstack/react-router";
import { useQueryClient } from "@tanstack/react-query";
import { useEffect, useState, type ReactNode } from "react";
import {
  ArrowLeftRight,
  ChevronLeft,
  ChevronRight,
  BarChart3,
  CreditCard,
  FileText,
  Inbox,
  Layers,
  LayoutDashboard,
  LineChart,
  LogOut,
  MoreHorizontal,
  Moon,
  PiggyBank,
  Plus,
  Repeat,
  Search,
  Settings,
  Sparkle,
  Sun,
  Target,
  Wallet,
  type LucideIcon,
} from "lucide-react";

import { FloatingAssistant } from "@/components/assistant/floating-assistant";
import { Button } from "@/components/ui/button";
import {
  CommandDialog,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "@/components/ui/command";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Sheet, SheetContent, SheetTitle } from "@/components/ui/sheet";
import { supabase } from "@/integrations/supabase/client";
import { useRecurringAutoSync } from "@/lib/api/recurring-sync";
import { useProfile } from "@/lib/api/queries";
import { useWorkspace } from "@/lib/api/family";
import { useAutoSheetSync, useInbox } from "@/lib/sheets/use-sheets";
import { setPersonView, usePeople, usePersonView } from "@/lib/api/people";
import { cn } from "@/lib/utils";

type NavItem = { to: string; label: string; icon: LucideIcon };

const NAV_GROUPS: { label: string; items: NavItem[] }[] = [
  {
    label: "Visão geral",
    items: [
      { to: "/dashboard", label: "Dashboard", icon: LayoutDashboard },
      { to: "/assistente", label: "Assistente", icon: Sparkle },
    ],
  },
  {
    label: "Dia a dia",
    items: [
      { to: "/lancamentos", label: "Lançamentos", icon: ArrowLeftRight },
      { to: "/caixa-de-entrada", label: "Caixa de entrada", icon: Inbox },
      { to: "/contas", label: "Contas", icon: Wallet },
      { to: "/cartoes", label: "Cartões", icon: CreditCard },
      { to: "/recorrentes", label: "Recorrências", icon: Repeat },
      { to: "/parcelamentos", label: "Parcelamentos", icon: Layers },
    ],
  },
  {
    label: "Planejamento",
    items: [
      { to: "/orcamento", label: "Orçamento", icon: BarChart3 },
      { to: "/metas", label: "Metas", icon: Target },
      { to: "/investimentos", label: "Investimentos", icon: PiggyBank },
      { to: "/cotacoes", label: "Cotações", icon: LineChart },
    ],
  },
  {
    label: "Sistema",
    items: [
      { to: "/relatorios", label: "Relatórios", icon: FileText },
      { to: "/configuracoes", label: "Configurações", icon: Settings },
    ],
  },
];

const ALL_ITEMS = NAV_GROUPS.flatMap((group) => group.items);

function isActive(pathname: string, to: string) {
  return pathname === to || pathname.startsWith(`${to}/`);
}

function NavLinks({
  onNavigate,
  collapsed = false,
}: {
  onNavigate?: () => void;
  collapsed?: boolean;
}) {
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  return (
    <nav aria-label="Principal" className="flex flex-col gap-5">
      {NAV_GROUPS.map((group) => (
        <div key={group.label}>
          {collapsed ? (
            <div className="mx-3 mb-2 h-px bg-sidebar-border" aria-hidden />
          ) : (
            <p className="mb-1.5 px-3 text-[11px] font-semibold tracking-wider text-sidebar-foreground/60 uppercase">
              {group.label}
            </p>
          )}
          <div className="flex flex-col gap-1.5">
            {group.items.map((item) => {
              const active = isActive(pathname, item.to);
              return (
                <Link
                  key={item.to}
                  to={item.to}
                  onClick={onNavigate}
                  aria-current={active ? "page" : undefined}
                  title={collapsed ? item.label : undefined}
                  aria-label={collapsed ? item.label : undefined}
                  className={cn(
                    "nav-3d group relative flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium text-sidebar-foreground/80 hover:text-sidebar-accent-foreground",
                    collapsed && "justify-center px-0",
                    active && "nav-3d-active font-semibold text-sidebar-accent-foreground",
                  )}
                >
                  {active && !collapsed ? (
                    <span className="absolute top-2 bottom-2 left-0 w-1 rounded-r-full bg-sidebar-primary" />
                  ) : null}
                  <item.icon
                    className={cn(
                      collapsed ? "size-5" : "size-4",
                      "shrink-0",
                      active && "text-sidebar-primary",
                    )}
                    aria-hidden
                  />
                  {collapsed ? null : item.label}
                </Link>
              );
            })}
          </div>
        </div>
      ))}
    </nav>
  );
}

export function Brand({ className, compact = false }: { className?: string; compact?: boolean }) {
  return (
    <div className={cn("flex items-center gap-2.5", className)}>
      <span className="flex size-8 items-center justify-center rounded-lg bg-sidebar-primary text-sidebar-primary-foreground">
        <Wallet className="size-4.5" aria-hidden />
      </span>
      {compact ? null : <span className="font-display text-lg font-semibold">SaasFin</span>}
    </div>
  );
}

function ThemeToggle() {
  const [dark, setDark] = useState(false);

  useEffect(() => {
    setDark(localStorage.getItem("saasfin-theme") === "dark");
  }, []);

  function toggle() {
    const next = !dark;
    setDark(next);
    localStorage.setItem("saasfin-theme", next ? "dark" : "light");
    document.documentElement.classList.toggle("dark", next);
  }

  return (
    <Button
      variant="ghost"
      size="icon"
      onClick={toggle}
      aria-label={dark ? "Ativar tema claro" : "Ativar tema escuro"}
    >
      {dark ? <Sun className="size-4" /> : <Moon className="size-4" />}
    </Button>
  );
}

function CommandMenu({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
}) {
  const navigate = useNavigate();

  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        onOpenChange(!open);
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onOpenChange]);

  function go(to: string, search?: Record<string, unknown>) {
    onOpenChange(false);
    navigate({ to, ...(search ? { search } : {}) } as never);
  }

  return (
    <CommandDialog open={open} onOpenChange={onOpenChange}>
      <CommandInput placeholder="Buscar tela ou ação…" />
      <CommandList>
        <CommandEmpty>Nada encontrado.</CommandEmpty>
        <CommandGroup heading="Ações rápidas">
          <CommandItem onSelect={() => go("/lancamentos", { novo: true })}>
            <Plus className="size-4" /> Novo lançamento
          </CommandItem>
        </CommandGroup>
        <CommandGroup heading="Ir para">
          {ALL_ITEMS.map((item) => (
            <CommandItem key={item.to} value={item.label} onSelect={() => go(item.to)}>
              <item.icon className="size-4" /> {item.label}
            </CommandItem>
          ))}
        </CommandGroup>
      </CommandList>
    </CommandDialog>
  );
}

export function AppShell({ children }: { children: ReactNode }) {
  useRecurringAutoSync();
  const workspace = useWorkspace();
  useAutoSheetSync();
  const inboxCount = useInbox().data?.length ?? 0;
  const { people, hasFamily, nameOf } = usePeople();
  const personView = usePersonView();
  useEffect(() => {
    // Visão guardada de uma pessoa que já não está na conta: volta para "Todos".
    if (people.length > 0 && personView !== "all" && !people.some((p) => p.id === personView)) {
      setPersonView("all");
    }
  }, [people, personView]);
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  const { data: profile } = useProfile();
  const [moreOpen, setMoreOpen] = useState(false);
  const [collapsed, setCollapsed] = useState(false);
  useEffect(() => {
    setCollapsed(localStorage.getItem("saasfin-sidebar") === "collapsed");
  }, []);
  function toggleSidebar() {
    setCollapsed((value) => {
      localStorage.setItem("saasfin-sidebar", value ? "open" : "collapsed");
      return !value;
    });
  }
  const [searchOpen, setSearchOpen] = useState(false);

  async function signOut() {
    await queryClient.cancelQueries();
    queryClient.clear();
    await supabase.auth.signOut();
    navigate({ to: "/auth", replace: true });
  }

  const name = profile?.full_name?.trim() || "Minha conta";
  const initials =
    name
      .split(/\s+/)
      .slice(0, 2)
      .map((part) => part[0]?.toUpperCase() ?? "")
      .join("") || "SA";

  return (
    <div className="flex min-h-screen bg-background">
      <a
        href="#conteudo"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:rounded-lg focus:bg-card focus:px-4 focus:py-2 focus:shadow-md"
      >
        Pular para o conteúdo
      </a>

      <div
        className={cn(
          "no-print sticky top-0 z-30 hidden h-screen shrink-0 transition-[width] duration-200 lg:block",
          collapsed ? "w-[76px]" : "w-64",
        )}
      >
        <aside className="flex h-full flex-col justify-between overflow-x-hidden overflow-y-auto bg-sidebar px-3 py-5 text-sidebar-foreground">
          <div className="space-y-6">
            <div
              className={cn(
                "flex items-center",
                collapsed ? "justify-center" : "justify-between px-3",
              )}
            >
              <Brand compact={collapsed} />
              {collapsed ? null : (
                <button
                  type="button"
                  onClick={toggleSidebar}
                  aria-label="Recolher menu"
                  title="Recolher menu"
                  className="flex size-7 items-center justify-center rounded-full text-sidebar-foreground/60 transition-colors hover:bg-sidebar-accent hover:text-sidebar-accent-foreground"
                >
                  <ChevronLeft className="size-4" aria-hidden />
                </button>
              )}
            </div>
            <NavLinks collapsed={collapsed} />
          </div>
          <button
            onClick={signOut}
            title={collapsed ? "Sair" : undefined}
            aria-label="Sair"
            className={cn(
              "flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium text-sidebar-foreground/80 transition-colors hover:bg-sidebar-accent hover:text-sidebar-accent-foreground",
              collapsed && "justify-center px-0",
            )}
          >
            <LogOut className={collapsed ? "size-5" : "size-4"} aria-hidden />
            {collapsed ? null : "Sair"}
          </button>
        </aside>
        {collapsed ? (
          <button
            type="button"
            onClick={toggleSidebar}
            aria-label="Expandir menu"
            title="Expandir menu"
            className="absolute top-7 -right-3 flex size-6 items-center justify-center rounded-full border border-sidebar-border bg-sidebar text-sidebar-foreground shadow-[0_2px_8px_rgb(0_0_0/0.35)] transition-transform hover:scale-110 hover:text-sidebar-primary"
          >
            <ChevronRight className="size-3.5" aria-hidden />
          </button>
        ) : null}
      </div>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="no-print sticky top-0 z-20 flex items-center justify-between gap-3 border-b border-border bg-background/90 px-4 py-3 backdrop-blur lg:px-8">
          <div className="flex min-w-0 items-center gap-3">
            <Brand className="text-foreground lg:hidden" />
            <button
              onClick={() => setSearchOpen(true)}
              className="hidden h-10 w-72 items-center gap-2 rounded-lg border border-input bg-card px-3 text-sm text-muted-foreground shadow-xs transition-colors hover:border-ring/60 lg:flex"
            >
              <Search className="size-4" aria-hidden />
              <span className="flex-1 text-left">Buscar…</span>
              <kbd className="rounded border border-border bg-muted px-1.5 py-0.5 text-[10px] font-medium">
                Ctrl K
              </kbd>
            </button>
          </div>

          <div className="flex items-center gap-1.5">
            <Button
              variant="ghost"
              size="icon"
              className="lg:hidden"
              aria-label="Buscar"
              onClick={() => setSearchOpen(true)}
            >
              <Search className="size-4" />
            </Button>
            <Button asChild className={cn("hidden", pathname === "/dashboard" && "sm:inline-flex")}>
              <Link to="/lancamentos" search={{ novo: true }}>
                <Plus aria-hidden /> Novo lançamento
              </Link>
            </Button>
            <ThemeToggle />
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <button
                  aria-label="Menu da conta"
                  className="flex size-10 items-center justify-center rounded-full bg-secondary text-sm font-semibold text-secondary-foreground transition-colors hover:bg-accent"
                >
                  {initials}
                </button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-56">
                <DropdownMenuLabel>
                  <p className="text-sm font-medium">{name}</p>
                  <p className="text-xs font-normal text-muted-foreground">Plano pessoal</p>
                </DropdownMenuLabel>
                <DropdownMenuSeparator />
                <DropdownMenuItem onSelect={() => navigate({ to: "/configuracoes" })}>
                  <Settings className="size-4" /> Configurações
                </DropdownMenuItem>
                <DropdownMenuItem onSelect={signOut}>
                  <LogOut className="size-4" /> Sair
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </header>

        <main
          id="conteudo"
          className="print-area mx-auto w-full max-w-7xl flex-1 px-4 py-6 pb-28 lg:px-8 lg:py-8 lg:pb-8"
        >
          {hasFamily ? (
            <div
              className="mb-4 flex flex-wrap items-center gap-2 text-sm"
              role="group"
              aria-label="Ver dados de"
            >
              <span className="text-muted-foreground">Ver:</span>
              {[
                { id: "all", label: "Todos" },
                ...people.map((p) => ({ id: p.id, label: nameOf(p.id) })),
              ].map((option) => (
                <Button
                  key={option.id}
                  size="sm"
                  variant={personView === option.id ? "default" : "outline"}
                  onClick={() => setPersonView(option.id)}
                >
                  {option.label}
                </Button>
              ))}
            </div>
          ) : null}
          {workspace.data?.is_member ? (
            <div className="mb-4 rounded-lg border border-border bg-muted/60 px-4 py-2 text-sm">
              Você está na conta de <strong>{workspace.data.owner_name}</strong> ·{" "}
              {workspace.data.can_edit ? "pode editar e lançar" : "somente leitura"}.{" "}
              <Link to="/configuracoes" className="underline underline-offset-4">
                Gerenciar
              </Link>
            </div>
          ) : null}
          {children}
        </main>
      </div>

      <FloatingAssistant />

      {/* Navegação inferior (celular/tablet): Início · Lançamentos · [Lançar] · Caixa · Mais */}
      <nav
        aria-label="Atalhos"
        className="no-print fixed inset-x-0 bottom-0 z-30 grid grid-cols-5 items-start rounded-t-3xl border-t border-border bg-card/95 px-1 pt-2 pb-[max(0.5rem,env(safe-area-inset-bottom))] shadow-[0_-8px_30px_oklch(0.3_0.1_295/0.08)] backdrop-blur lg:hidden"
      >
        {[
          { to: "/dashboard", label: "Início", icon: LayoutDashboard },
          { to: "/lancamentos", label: "Lançamentos", icon: ArrowLeftRight },
        ].map((item) => {
          const active = isActive(pathname, item.to);
          return (
            <Link
              key={item.to}
              to={item.to}
              aria-current={active ? "page" : undefined}
              className={cn(
                "flex min-h-14 flex-col items-center justify-center gap-1 text-[11px] font-semibold transition-colors",
                active ? "text-primary" : "text-muted-foreground",
              )}
            >
              <item.icon className="size-6" aria-hidden />
              {item.label}
            </Link>
          );
        })}
        <Link
          to="/lancamentos"
          search={{ novo: true }}
          aria-label="Novo lançamento"
          className="-mt-7 mx-auto flex size-14 items-center justify-center rounded-full bg-primary text-primary-foreground shadow-[0_8px_20px_oklch(0.49_0.24_293/0.4)] transition-transform active:scale-95"
        >
          <Plus className="size-7" aria-hidden />
        </Link>
        <Link
          to="/caixa-de-entrada"
          aria-current={isActive(pathname, "/caixa-de-entrada") ? "page" : undefined}
          className={cn(
            "flex min-h-14 flex-col items-center justify-center gap-1 text-[11px] font-semibold transition-colors",
            isActive(pathname, "/caixa-de-entrada") ? "text-primary" : "text-muted-foreground",
          )}
        >
          <span className="relative">
            <Inbox className="size-6" aria-hidden />
            {inboxCount > 0 ? (
              <span className="absolute -top-1.5 -right-3 rounded-full bg-destructive px-1.5 text-[10px] leading-4 font-bold text-destructive-foreground">
                {inboxCount > 99 ? "99+" : inboxCount}
              </span>
            ) : null}
          </span>
          Caixa
        </Link>
        <button
          onClick={() => setMoreOpen(true)}
          className="flex min-h-14 flex-col items-center justify-center gap-1 text-[11px] font-semibold text-muted-foreground"
        >
          <MoreHorizontal className="size-6" aria-hidden />
          Mais
        </button>
      </nav>

      <Sheet open={moreOpen} onOpenChange={setMoreOpen}>
        <SheetContent
          side="left"
          className="w-72 overflow-y-auto bg-sidebar p-4 text-sidebar-foreground"
        >
          <SheetTitle className="sr-only">Navegação</SheetTitle>
          <Brand className="mb-6" />
          <NavLinks onNavigate={() => setMoreOpen(false)} />
        </SheetContent>
      </Sheet>

      <CommandMenu open={searchOpen} onOpenChange={setSearchOpen} />
    </div>
  );
}
