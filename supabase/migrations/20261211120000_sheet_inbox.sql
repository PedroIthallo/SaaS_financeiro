-- Planilha de lançamentos (Google Planilhas) + Caixa de entrada com confirmação.
create table if not exists public.sheet_connections (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  spreadsheet_id text not null,
  sheet_name text not null default 'Lançamentos',
  last_sync_at timestamptz,
  last_error text,
  created_at timestamptz not null default now(),
  unique (user_id)
);

create table if not exists public.inbox_entries (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  row_number int,
  row_hash text not null,
  entry_date date not null,
  description text not null,
  amount numeric(14,2) not null check (amount > 0),
  kind text not null check (kind in ('INCOME','EXPENSE')),
  category_name text,
  account_name text,
  person_name text,
  status text not null default 'pending' check (status in ('pending','approved','rejected')),
  created_at timestamptz not null default now(),
  unique (user_id, row_hash)
);
create index if not exists inbox_entries_user_status_idx on public.inbox_entries(user_id, status);

do $$
declare t text;
begin
  foreach t in array array['sheet_connections','inbox_entries']
  loop
    execute format('alter table public.%I enable row level security', t);
    execute format('create policy "workspace read" on public.%I for select using (user_id = (select public.active_workspace()))', t);
    execute format('create policy "workspace insert" on public.%I for insert with check (user_id = (select public.active_workspace()) and (select public.can_write_workspace()))', t);
    execute format('create policy "workspace update" on public.%I for update using (user_id = (select public.active_workspace()) and (select public.can_write_workspace())) with check (user_id = (select public.active_workspace()) and (select public.can_write_workspace()))', t);
    execute format('create policy "workspace delete" on public.%I for delete using (user_id = (select public.active_workspace()) and (select public.can_write_workspace()))', t);
    execute format('create trigger set_workspace_user_id before insert on public.%I for each row execute function public.set_workspace_user_id()', t);
  end loop;
end $$;
