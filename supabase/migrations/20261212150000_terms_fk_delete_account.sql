-- Pendências da auditoria: aceite dos termos no banco, integridade entre contas e exclusão de conta.

-- 1) Só grava dado financeiro quem já aceitou os Termos (alguma versão).
create or replace function public.has_accepted_terms() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.terms_acceptances where user_id = auth.uid())
$$;
revoke execute on function public.has_accepted_terms() from public, anon;
grant execute on function public.has_accepted_terms() to authenticated;

do $$
declare t text;
begin
  foreach t in array array['accounts','budgets','cards','categories','goals','installment_plans','investment_transactions','investments','recurring_rules','transactions','sheet_connections','inbox_entries']
  loop
    execute format('drop policy if exists "workspace insert" on public.%I', t);
    execute format('create policy "workspace insert" on public.%I for insert with check (user_id = (select public.active_workspace()) and (select public.can_write_workspace()) and (select public.has_accepted_terms()))', t);
  end loop;
end $$;

-- 2) Um registro só pode apontar para registros da mesma conta (impede referenciar IDs de outra pessoa).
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
  end if;
  if not ok then raise exception 'Referência inválida.'; end if;
  return new;
end $$;
revoke execute on function public.check_same_owner() from public, anon, authenticated;

do $$
declare t text;
begin
  foreach t in array array['transactions','recurring_rules','installment_plans','budgets','accounts','investment_transactions']
  loop
    execute format('drop trigger if exists zz_check_same_owner on public.%I', t);
    execute format('create trigger zz_check_same_owner before insert or update on public.%I for each row execute function public.check_same_owner()', t);
  end loop;
end $$;

-- set_person: a herança só olha registros do próprio espaço de trabalho (sem revelar IDs de outros).
create or replace function public.set_person() returns trigger
language plpgsql security definer set search_path = public as $$
declare inherited uuid; ws uuid;
begin
  ws := coalesce(public.active_workspace(), new.user_id);
  if tg_op = 'INSERT' then
    if auth.uid() is not null then new.created_by := auth.uid(); end if;
    new.person_id := coalesce(new.person_id, auth.uid(), new.user_id);
  else
    new.created_by := old.created_by;
    new.person_id := coalesce(new.person_id, old.person_id, new.user_id);
  end if;

  if tg_table_name = 'transactions' then
    inherited := null;
    if new.card_id is not null then select person_id into inherited from public.cards where id = new.card_id and user_id = ws;
    elsif new.account_id is not null then select person_id into inherited from public.accounts where id = new.account_id and user_id = ws;
    elsif new.recurring_rule_id is not null then select person_id into inherited from public.recurring_rules where id = new.recurring_rule_id and user_id = ws;
    elsif new.installment_plan_id is not null then select person_id into inherited from public.installment_plans where id = new.installment_plan_id and user_id = ws;
    end if;
    if inherited is not null then new.person_id := inherited; end if;
  end if;

  if auth.uid() is not null and not exists (select 1 from public.workspace_people() p where p.id = new.person_id) then
    raise exception 'Responsável inválido para esta conta.';
  end if;
  return new;
end $$;

-- 3) Exclusão da própria conta e de todos os dados (LGPD, art. 18, VI).
create or replace function public.delete_my_account(p_confirm text) returns void
language plpgsql security definer set search_path = public, auth as $$
declare me uuid := auth.uid(); ws uuid;
begin
  if me is null then raise exception 'Entre na sua conta.'; end if;
  if p_confirm is distinct from 'EXCLUIR MINHA CONTA' then raise exception 'Confirmação incorreta.'; end if;
  ws := public.active_workspace();
  -- Quem era familiar de outra conta: o que ele lançou passa a ser do titular.
  if ws is not null and ws <> me then
    update public.transactions set person_id = ws where person_id = me and user_id = ws;
    update public.accounts set person_id = ws where person_id = me and user_id = ws;
    update public.cards set person_id = ws where person_id = me and user_id = ws;
    update public.installment_plans set person_id = ws where person_id = me and user_id = ws;
    update public.recurring_rules set person_id = ws where person_id = me and user_id = ws;
    update public.goals set person_id = ws where person_id = me and user_id = ws;
    update public.investments set person_id = ws where person_id = me and user_id = ws;
  end if;
  delete from auth.users where id = me;
end $$;
revoke execute on function public.delete_my_account(text) from public, anon;
grant execute on function public.delete_my_account(text) to authenticated;
