-- Importação de extratos: a Caixa de entrada passa a guardar categoria/conta sugeridas e a origem.
alter table public.inbox_entries
  add column if not exists source text not null default 'sheet' check (source in ('sheet','statement')),
  add column if not exists category_id uuid references public.categories(id) on delete set null,
  add column if not exists account_id uuid references public.accounts(id) on delete set null,
  add column if not exists card_id uuid references public.cards(id) on delete set null,
  add column if not exists suggestion text check (suggestion in ('history','rule','ai')),
  add column if not exists possible_duplicate boolean not null default false;
-- check_same_owner passou a cobrir inbox_entries e check_rate_limit aceita os usos 'classify' e 'statement-pdf'
-- (ver a função aplicada no banco).
