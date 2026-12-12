-- Correções da 2ª rodada de auditoria.

-- N1: a conexão da planilha só é gravada por função que valida o formato do ID.
revoke insert, update on public.sheet_connections from authenticated;
grant update (last_sync_at, last_error) on public.sheet_connections to authenticated;

create or replace function public.save_sheet_connection(p_spreadsheet_id text) returns void
language plpgsql security definer set search_path = public as $$
declare ws uuid := public.active_workspace();
begin
  if auth.uid() is null or ws is null then raise exception 'Entre na sua conta.'; end if;
  if not public.can_write_workspace() then raise exception 'Você tem acesso somente leitura nesta conta.'; end if;
  if not public.has_accepted_terms() then raise exception 'Aceite os termos para continuar.'; end if;
  if p_spreadsheet_id !~ '^[A-Za-z0-9_-]{20,120}$' then raise exception 'Link de planilha inválido.'; end if;
  insert into public.sheet_connections(user_id, spreadsheet_id, sheet_name, last_error)
  values (ws, p_spreadsheet_id, 'Lançamentos', null)
  on conflict (user_id) do update set spreadsheet_id = excluded.spreadsheet_id, sheet_name = 'Lançamentos', last_error = null;
end $$;
revoke execute on function public.save_sheet_connection(text) from public, anon;
grant execute on function public.save_sheet_connection(text) to authenticated;

-- N3/N8: o convite só aceita rótulo e permissão; token, validade e nome do titular vêm do servidor.
revoke insert on public.family_invites from authenticated;
grant insert (label, can_edit) on public.family_invites to authenticated;

create or replace function public.set_invite_owner_name() returns trigger
language plpgsql security definer set search_path = public, auth as $$
begin
  new.owner_name := coalesce(
    (select nullif(trim(full_name), '') from public.profiles where id = new.owner_id),
    (select split_part(email, '@', 1) from auth.users where id = new.owner_id),
    'titular');
  return new;
end $$;
revoke execute on function public.set_invite_owner_name() from public, anon, authenticated;
drop trigger if exists set_invite_owner_name on public.family_invites;
create trigger set_invite_owner_name before insert on public.family_invites for each row execute function public.set_invite_owner_name();

drop function if exists public.invite_preview(text);
create or replace function public.invite_preview(p_token text)
returns table(owner_name text, owner_email text, can_edit boolean, state text)
language sql stable security definer set search_path = public, auth as $$
  select coalesce(i.owner_name, 'o titular'),
         case when u.email is null then null
              else left(split_part(u.email, '@', 1), 1) || '***@' || split_part(u.email, '@', 2) end,
         i.can_edit,
         case when i.member_id is not null then 'used' when i.expires_at < now() then 'expired' else 'ok' end
  from public.family_invites i left join auth.users u on u.id = i.owner_id
  where i.token = p_token
$$;
revoke execute on function public.invite_preview(text) from public, anon;
grant execute on function public.invite_preview(text) to authenticated;

-- N4/N6: limite de uso com entradas validadas, FK para o usuário e limpeza esporádica.
delete from public.rate_limits where user_id not in (select id from auth.users);
alter table public.rate_limits drop constraint if exists rate_limits_user_fk;
alter table public.rate_limits add constraint rate_limits_user_fk foreign key (user_id) references auth.users(id) on delete cascade;
create index if not exists rate_limits_window_idx on public.rate_limits(window_start);

create or replace function public.check_rate_limit(p_bucket text, p_max int, p_window_seconds int)
returns boolean
language plpgsql security definer set search_path = public as $$
declare w timestamptz; n int;
begin
  if auth.uid() is null then return false; end if;
  if p_bucket not in ('chat','bill-scan','sheet-connect','sheet-sync','quotes') then raise exception 'Limite inválido.'; end if;
  if p_max not between 1 and 10000 or p_window_seconds not between 1 and 86400 then raise exception 'Limite inválido.'; end if;
  w := to_timestamp(floor(extract(epoch from now()) / p_window_seconds) * p_window_seconds);
  insert into public.rate_limits(user_id, bucket, window_start, hits) values (auth.uid(), p_bucket, w, 1)
  on conflict (user_id, bucket, window_start) do update set hits = public.rate_limits.hits + 1
  returning hits into n;
  if random() < 0.01 then delete from public.rate_limits where window_start < now() - interval '2 days'; end if;
  return n <= p_max;
end $$;

-- N5: categorias também só apontam para categorias da mesma conta.
create or replace function public.check_same_owner() returns trigger
language plpgsql security definer set search_path = public as $$
declare ok boolean := true;
begin
  if tg_table_name = 'transactions' then
    ok := (new.account_id is null or exists (select 1 from public.accounts where id = new.account_id and user_id = new.user_id))
      and (new.to_account_id is null or exists (select 1 from public.accounts where id = new.to_account_id and user_id = new.user_id))
      and (new.card_id is null or exists (select 1 from public.cards where id = new.card_id and user_id = new.user_id))
      and (new.category_id is null or exists (select 1 from public.categories where id = new.category_id and user_id = new.user_id))
      and (new.installment_plan_id is null or exists (select 1 from public.installment_plans where id = new.installment_plan_id and user_id = new.user_id))
      and (new.recurring_rule_id is null or exists (select 1 from public.recurring_rules where id = new.recurring_rule_id and user_id = new.user_id));
  elsif tg_table_name in ('recurring_rules','installment_plans') then
    ok := (new.account_id is null or exists (select 1 from public.accounts where id = new.account_id and user_id = new.user_id))
      and (new.card_id is null or exists (select 1 from public.cards where id = new.card_id and user_id = new.user_id))
      and (new.category_id is null or exists (select 1 from public.categories where id = new.category_id and user_id = new.user_id));
  elsif tg_table_name = 'budgets' then
    ok := new.category_id is null or exists (select 1 from public.categories where id = new.category_id and user_id = new.user_id);
  elsif tg_table_name = 'accounts' then
    ok := new.parent_account_id is null or exists (select 1 from public.accounts where id = new.parent_account_id and user_id = new.user_id);
  elsif tg_table_name = 'investment_transactions' then
    ok := new.investment_id is null or exists (select 1 from public.investments where id = new.investment_id and user_id = new.user_id);
  elsif tg_table_name = 'categories' then
    ok := new.parent_id is null or exists (select 1 from public.categories where id = new.parent_id and user_id = new.user_id);
  end if;
  if not ok then raise exception 'Referência inválida.'; end if;
  return new;
end $$;
drop trigger if exists zz_check_same_owner on public.categories;
create trigger zz_check_same_owner before insert or update on public.categories for each row execute function public.check_same_owner();
