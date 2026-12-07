import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Loader2, Search } from "lucide-react";
import { useEffect, useId, useRef, useState } from "react";

import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { searchSymbols, type SymbolSuggestion } from "@/lib/market/quotes.functions";
import { cn } from "@/lib/utils";

/** Busca de ativos com sugestões (ex.: "bradesco" → BBDC4, BBDC3). */
export function SymbolSearch({
  onSelect,
  onSubmitRaw,
  owned,
}: {
  onSelect: (symbol: string) => void;
  /** Enter sem escolher nenhuma sugestão: usa o texto digitado como código. */
  onSubmitRaw: (text: string) => void;
  /** Códigos que já estão na carteira do usuário. */
  owned: Set<string>;
}) {
  const listId = useId();
  const search = useServerFn(searchSymbols);
  const [value, setValue] = useState("");
  const [term, setTerm] = useState("");
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const box = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const id = window.setTimeout(() => setTerm(value.trim()), 300);
    return () => window.clearTimeout(id);
  }, [value]);

  useEffect(() => {
    const close = (event: MouseEvent) => {
      if (box.current && !box.current.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, []);

  const results = useQuery({
    queryKey: ["symbol-search", term],
    queryFn: () => search({ data: { q: term } }),
    enabled: term.length >= 2,
    staleTime: 5 * 60_000,
    retry: 0,
  });
  const items: SymbolSuggestion[] = results.data ?? [];
  const showList = open && term.length >= 2 && value.trim().length >= 2;

  useEffect(() => setActive(-1), [term]);

  function pick(item: SymbolSuggestion) {
    onSelect(item.symbol);
    setValue("");
    setTerm("");
    setOpen(false);
  }

  function onKeyDown(event: React.KeyboardEvent<HTMLInputElement>) {
    if (event.key === "ArrowDown") {
      event.preventDefault();
      setOpen(true);
      setActive((i) => Math.min(i + 1, items.length - 1));
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      setActive((i) => Math.max(i - 1, 0));
    } else if (event.key === "Escape") {
      setOpen(false);
    } else if (event.key === "Enter") {
      event.preventDefault();
      const chosen = items[active];
      if (chosen) pick(chosen);
      else if (value.trim()) {
        onSubmitRaw(value.trim());
        setOpen(false);
      }
    }
  }

  return (
    <div ref={box} className="relative mb-3">
      <Search
        className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground"
        aria-hidden
      />
      <Input
        role="combobox"
        aria-expanded={showList}
        aria-controls={listId}
        aria-autocomplete="list"
        aria-activedescendant={active >= 0 ? `${listId}-${active}` : undefined}
        autoComplete="off"
        className="pl-9"
        placeholder="Buscar ativo (ex.: bradesco, PETR4, bitcoin)"
        value={value}
        onChange={(e) => {
          setValue(e.target.value);
          setOpen(true);
        }}
        onFocus={() => setOpen(true)}
        onKeyDown={onKeyDown}
      />
      {results.isFetching ? (
        <Loader2
          className="absolute top-1/2 right-3 size-4 -translate-y-1/2 animate-spin text-muted-foreground"
          aria-hidden
        />
      ) : null}

      {showList ? (
        <ul
          id={listId}
          role="listbox"
          className="absolute z-20 mt-1 max-h-80 w-full overflow-y-auto rounded-lg border border-border bg-popover p-1 shadow-pop"
        >
          {items.length === 0 ? (
            <li className="px-3 py-3 text-sm text-muted-foreground">
              {results.isFetching
                ? "Buscando…"
                : "Nenhum ativo encontrado. Tente o código (ex.: BBDC4)."}
            </li>
          ) : (
            items.map((item, index) => (
              <li
                key={item.symbol}
                id={`${listId}-${index}`}
                role="option"
                aria-selected={index === active}
                onMouseEnter={() => setActive(index)}
                onMouseDown={(e) => {
                  e.preventDefault();
                  pick(item);
                }}
                className={cn(
                  "flex cursor-pointer items-center justify-between gap-3 rounded-md px-3 py-2 text-sm",
                  index === active && "bg-muted",
                )}
              >
                <span className="min-w-0">
                  <span className="block font-semibold">{item.symbol.replace(".SA", "")}</span>
                  <span className="block truncate text-xs text-muted-foreground">{item.name}</span>
                </span>
                <span className="flex shrink-0 items-center gap-1.5">
                  {owned.has(item.symbol) ? <Badge variant="success">Na carteira</Badge> : null}
                  <Badge variant="muted">{item.kind}</Badge>
                </span>
              </li>
            ))
          )}
        </ul>
      ) : null}
    </div>
  );
}
