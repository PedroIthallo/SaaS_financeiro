-- Separação por pessoa na conta familiar: cada conta, cartão, lançamento, parcelamento, recorrência,
-- meta e investimento tem um responsável (person_id) e registra quem criou (created_by).

do $$
declare t text;
begin
  foreach t in array array['accounts','cards','transactions','installment_plans','recurring_rules','goals','investments']
  loop
    execute format('alter table public.%I add column if not exists person_id uuid references auth.users(id) on delete set null', t);
    execute format('alter table public.%I add column if not exists created_by uuid references auth.users(id) on delete set null', t);
    execute format('update public.%I set person_id = user_id, created_by = user_id where person_id is null', t);
    execute format('create index if not exists %I on public.%I(user_id, person_id)', t || '_person_idx', t);
  end loop;
end $$;

-- Pessoas do espaço de trabalho atual: o titular e os familiares que aceitaram convite.
create or replace function public.workspace_people()
returns table(id uuid, name text, is_owner boolean)
language sql stable security definer set search_path = public as $$
  select w.uid,
         coalesce(nullif(trim(p.full_name), ''),
                  (select i.owner_name from public.family_invites i where i.owner_id = w.uid and i.owner_name is not null limit 1),
                  'Titular'),
         true
  from (select public.active_workspace() as uid) w
  left join public.profiles p on p.id = w.uid
  where w.uid is not null
  union all
  select i.member_id, coalesce(nullif(trim(p.full_name), ''), nullif(trim(i.member_name), ''), nullif(trim(i.label), ''), 'Familiar'), false
  from public.family_invites i
  left join public.profiles p on p.id = i.member_id
  where i.owner_id = public.active_workspace() and i.member_id is not null
$$;
grant execute on function public.workspace_people() to authenticated;

-- Define responsável e autor ao gravar. Lançamentos herdam a pessoa do cartão/conta/regra/plano.
create or replace function public.set_person() returns trigger
language plpgsql security definer set search_path = public as $$
declare inherited uuid;
begin
  if tg_op = 'INSERT' then
    if auth.uid() is not null then new.created_by := auth.uid(); end if;
    new.person_id := coalesce(new.person_id, auth.uid(), new.user_id);
  else
    new.created_by := old.created_by;
    new.person_id := coalesce(new.person_id, old.person_id, new.user_id);
  end if;

  if tg_table_name = 'transactions' then
    inherited := null;
    if new.card_id is not null then select person_id into inherited from public.cards where id = new.card_id;
    elsif new.account_id is not null then select person_id into inherited from public.accounts where id = new.account_id;
    elsif new.recurring_rule_id is not null then select person_id into inherited from public.recurring_rules where id = new.recurring_rule_id;
    elsif new.installment_plan_id is not null then select person_id into inherited from public.installment_plans where id = new.installment_plan_id;
    end if;
    if inherited is not null then new.person_id := inherited; end if;
  end if;

  if auth.uid() is not null and not exists (select 1 from public.workspace_people() p where p.id = new.person_id) then
    raise exception 'Responsável inválido para esta conta.';
  end if;
  return new;
end $$;

do $$
declare t text;
begin
  foreach t in array array['accounts','cards','transactions','installment_plans','recurring_rules','goals','investments']
  loop
    execute format('drop trigger if exists set_person on public.%I', t);
    execute format('create trigger set_person before insert or update on public.%I for each row execute function public.set_person()', t);
  end loop;
end $$;

-- Ao trocar o responsável de uma conta/cartão/regra/plano, os lançamentos ligados a ele acompanham.
create or replace function public.cascade_person() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.person_id is distinct from old.person_id then
    if tg_table_name = 'cards' then
      update public.transactions set person_id = new.person_id where card_id = new.id;
    elsif tg_table_name = 'accounts' then
      update public.transactions set person_id = new.person_id where account_id = new.id and card_id is null;
    elsif tg_table_name = 'recurring_rules' then
      update public.transactions set person_id = new.person_id where recurring_rule_id = new.id and account_id is null and card_id is null;
    elsif tg_table_name = 'installment_plans' then
      update public.transactions set person_id = new.person_id where installment_plan_id = new.id and account_id is null and card_id is null;
    end if;
  end if;
  return new;
end $$;

do $$
declare t text;
begin
  foreach t in array array['accounts','cards','recurring_rules','installment_plans']
  loop
    execute format('drop trigger if exists cascade_person on public.%I', t);
    execute format('create trigger cascade_person after update of person_id on public.%I for each row execute function public.cascade_person()', t);
  end loop;
end $$;
