-- Conta familiar: o dono gera um link de convite; quem aceita passa a trabalhar nos dados do dono
-- (somente leitura ou com permissão de edição, conforme o convite).

create table if not exists public.family_invites (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  token text not null unique default replace(gen_random_uuid()::text, '-', '') || replace(gen_random_uuid()::text, '-', ''),
  label text,
  owner_name text,
  can_edit boolean not null default false,
  member_id uuid references auth.users(id) on delete cascade,
  member_name text,
  accepted_at timestamptz,
  created_at timestamptz not null default now()
);
create unique index if not exists family_invites_member_uniq on public.family_invites(member_id) where member_id is not null;
create index if not exists family_invites_owner_idx on public.family_invites(owner_id);

alter table public.family_invites enable row level security;
create policy "owner reads invites" on public.family_invites for select using (owner_id = auth.uid() or member_id = auth.uid());
create policy "owner creates invites" on public.family_invites for insert with check (owner_id = auth.uid() and member_id is null);
create policy "owner updates invites" on public.family_invites for update using (owner_id = auth.uid()) with check (owner_id = auth.uid());
create policy "owner or member deletes invites" on public.family_invites for delete using (owner_id = auth.uid() or member_id = auth.uid());
revoke update on public.family_invites from authenticated, anon;
grant update (can_edit, label) on public.family_invites to authenticated;

-- Dono dos dados com que o usuário trabalha: o do convite aceito, ou ele mesmo.
create or replace function public.active_workspace() returns uuid
language sql stable security definer set search_path = public as $$
  select coalesce(
    (select owner_id from public.family_invites where member_id = auth.uid() limit 1),
    auth.uid()
  )
$$;

create or replace function public.can_write_workspace() returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce(
    (select can_edit from public.family_invites where member_id = auth.uid() limit 1),
    true
  )
$$;

create or replace function public.my_workspace_info()
returns table(is_member boolean, owner_name text, can_edit boolean)
language sql stable security definer set search_path = public as $$
  select true, coalesce(owner_name, 'conta familiar'), can_edit from public.family_invites where member_id = auth.uid()
  union all
  select false, null::text, true where not exists (select 1 from public.family_invites where member_id = auth.uid())
$$;

create or replace function public.accept_family_invite(p_token text, p_name text default null)
returns table(owner_name text, can_edit boolean)
language plpgsql security definer set search_path = public as $$
declare inv public.family_invites;
begin
  if auth.uid() is null then raise exception 'Entre na sua conta para aceitar o convite.'; end if;
  select * into inv from public.family_invites where token = p_token;
  if not found then raise exception 'Convite inválido ou removido.'; end if;
  if inv.owner_id = auth.uid() then raise exception 'Você não pode aceitar o seu próprio convite.'; end if;
  if inv.member_id is not null and inv.member_id <> auth.uid() then raise exception 'Este convite já foi usado.'; end if;
  if exists (select 1 from public.family_invites where member_id = auth.uid() and id <> inv.id) then
    raise exception 'Você já participa de uma conta familiar. Saia dela antes de aceitar outro convite.';
  end if;
  update public.family_invites set member_id = auth.uid(), member_name = p_name, accepted_at = coalesce(accepted_at, now()) where id = inv.id;
  return query select inv.owner_name, inv.can_edit;
end $$;
grant execute on function public.accept_family_invite(text, text) to authenticated;
grant execute on function public.my_workspace_info() to authenticated;

-- Novas linhas sempre pertencem ao dono do espaço de trabalho (inclusive quando quem grava é o familiar).
create or replace function public.set_workspace_user_id() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is not null then new.user_id := public.active_workspace(); end if;
  return new;
end $$;

do $$
declare t text;
begin
  foreach t in array array['accounts','budgets','cards','categories','goals','installment_plans','investment_transactions','investments','recurring_rules','transactions']
  loop
    execute format('drop policy if exists %I on public.%I', (select policyname from pg_policies where schemaname='public' and tablename=t and cmd='ALL' limit 1), t);
    execute format('create policy "workspace read" on public.%I for select using (user_id = (select public.active_workspace()))', t);
    execute format('create policy "workspace insert" on public.%I for insert with check (user_id = (select public.active_workspace()) and (select public.can_write_workspace()))', t);
    execute format('create policy "workspace update" on public.%I for update using (user_id = (select public.active_workspace()) and (select public.can_write_workspace())) with check (user_id = (select public.active_workspace()) and (select public.can_write_workspace()))', t);
    execute format('create policy "workspace delete" on public.%I for delete using (user_id = (select public.active_workspace()) and (select public.can_write_workspace()))', t);
    execute format('drop trigger if exists set_workspace_user_id on public.%I', t);
    execute format('create trigger set_workspace_user_id before insert on public.%I for each row execute function public.set_workspace_user_id()', t);
  end loop;
end $$;
