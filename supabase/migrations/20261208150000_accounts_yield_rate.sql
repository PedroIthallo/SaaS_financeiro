-- Rendimento anual (%) informado pelo usuário para contas/cofres, usado para estimar o ganho mensal.
alter table public.accounts add column if not exists yield_rate numeric(7,3) check (yield_rate is null or yield_rate >= 0);
