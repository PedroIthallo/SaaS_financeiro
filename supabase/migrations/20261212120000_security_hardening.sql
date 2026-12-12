-- Endurecimento de segurança (auditoria de 12/12/2026).

-- 1) Limite de uso por usuário (contador por janela) para funções caras (IA, planilha).
create table if not exists public.rate_limits (
  user_id uuid not null,
  bucket text not null,
  window_start timestamptz not null,
  hits int not null default 0,
  primary key (user_id, bucket, window_start)
);
alter table public.rate_limits enable row level security;
revoke all on public.rate_limits from anon, authenticated;

create or replace function public.check_rate_limit(p_bucket text, p_max int, p_window_seconds int)
returns boolean
language plpgsql security definer set search_path = public as $$
declare w timestamptz; n int;
begin
  if auth.uid() is null then return false; end if;
  w := to_timestamp(floor(extract(epoch from now()) / p_window_seconds) * p_window_seconds);
  insert into public.rate_limits(user_id, bucket, window_start, hits) values (auth.uid(), p_bucket, w, 1)
  on conflict (user_id, bucket, window_start) do update set hits = public.rate_limits.hits + 1
  returning hits into n;
  delete from public.rate_limits where window_start < now() - interval '2 days';
  return n <= p_max;
end $$;
revoke execute on function public.check_rate_limit(text, int, int) from public, anon;
grant execute on function public.check_rate_limit(text, int, int) to authenticated;

-- 2) Uma planilha só pode pertencer a uma conta.
alter table public.sheet_connections drop constraint if exists sheet_connections_spreadsheet_uniq;
alter table public.sheet_connections add constraint sheet_connections_spreadsheet_uniq unique (spreadsheet_id);

-- 3) Convite com validade e prévia do titular.
alter table public.family_invites add column if not exists expires_at timestamptz not null default (now() + interval '7 days');
update public.family_invites set expires_at = now() + interval '7 days' where member_id is null;

create or replace function public.accept_family_invite(p_token text, p_name text default null)
returns table(owner_name text, can_edit boolean)
language plpgsql security definer set search_path = public as $$
declare inv public.family_invites;
begin
  if auth.uid() is null then raise exception 'Entre na sua conta para aceitar o convite.'; end if;
  select * into inv from public.family_invites where token = p_token for update;
  if not found then raise exception 'Convite inválido ou removido.'; end if;
  if inv.owner_id = auth.uid() then raise exception 'Você não pode aceitar o seu próprio convite.'; end if;
  if inv.member_id is not null and inv.member_id <> auth.uid() then raise exception 'Este convite já foi usado.'; end if;
  if inv.member_id is null and inv.expires_at < now() then raise exception 'Este convite expirou. Peça um novo ao titular.'; end if;
  if exists (select 1 from public.family_invites where member_id = auth.uid() and id <> inv.id) then
    raise exception 'Você já participa de uma conta familiar. Saia dela antes de aceitar outro convite.';
  end if;
  update public.family_invites set member_id = auth.uid(), member_name = p_name, accepted_at = coalesce(accepted_at, now()) where id = inv.id;
  return query select inv.owner_name, inv.can_edit;
end $$;

create or replace function public.invite_preview(p_token text)
returns table(owner_name text, can_edit boolean, state text)
language sql stable security definer set search_path = public as $$
  select coalesce(i.owner_name, 'o titular'), i.can_edit,
         case when i.member_id is not null then 'used' when i.expires_at < now() then 'expired' else 'ok' end
  from public.family_invites i where i.token = p_token
$$;

-- 4) Menos superfície: funções internas só para quem está logado; triggers sem EXECUTE para ninguém.
revoke execute on function public.accept_family_invite(text, text), public.active_workspace(),
  public.can_write_workspace(), public.my_workspace_info(), public.workspace_people(),
  public.invite_preview(text) from public, anon;
grant execute on function public.accept_family_invite(text, text), public.active_workspace(),
  public.can_write_workspace(), public.my_workspace_info(), public.workspace_people(),
  public.invite_preview(text) to authenticated;
revoke execute on function public.set_person(), public.cascade_person(), public.set_workspace_user_id()
  from public, anon, authenticated;

-- 5) Visitantes sem login não acessam tabelas; logados não precisam de TRUNCATE/REFERENCES/TRIGGER.
revoke all on all tables in schema public from anon;
revoke truncate, references, trigger on all tables in schema public from authenticated;
alter default privileges in schema public revoke all on tables from anon;
