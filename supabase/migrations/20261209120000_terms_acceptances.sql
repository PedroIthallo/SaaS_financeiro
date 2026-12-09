-- Registro do aceite dos Termos de Uso e da Política de Privacidade (prova do consentimento, LGPD).
create table if not exists public.terms_acceptances (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  version text not null,
  accepted_at timestamptz not null default now(),
  user_agent text,
  unique (user_id, version)
);
alter table public.terms_acceptances enable row level security;
create policy "own acceptances read" on public.terms_acceptances for select using (user_id = auth.uid());
create policy "own acceptances insert" on public.terms_acceptances for insert with check (user_id = auth.uid());
