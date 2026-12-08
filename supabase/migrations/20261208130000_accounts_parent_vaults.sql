-- Cofres (cofrinhos do Mercado Pago, caixinhas do Nubank): contas "filhas" de uma conta de origem.
ALTER TABLE public.accounts
  ADD COLUMN IF NOT EXISTS parent_account_id UUID REFERENCES public.accounts(id) ON DELETE SET NULL;
CREATE INDEX IF NOT EXISTS accounts_parent_idx ON public.accounts(parent_account_id);
ALTER TABLE public.accounts DROP CONSTRAINT IF EXISTS accounts_not_own_parent;
ALTER TABLE public.accounts
  ADD CONSTRAINT accounts_not_own_parent CHECK (parent_account_id IS NULL OR parent_account_id <> id);
