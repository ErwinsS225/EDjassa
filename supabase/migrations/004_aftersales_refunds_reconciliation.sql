-- BabiSource — Migration 004 : SAV (échecs livraison, preuves, retours, litiges), remboursements & rapprochements
-- Exécuter après 001, 002 et 003 dans l'éditeur SQL Supabase.

ALTER TABLE public.supplier_orders
  ADD COLUMN IF NOT EXISTS delivery_attempts integer NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS delivery_failure_history jsonb NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS proof_of_delivery jsonb,
  ADD COLUMN IF NOT EXISTS return_info jsonb,
  ADD COLUMN IF NOT EXISTS dispute_info jsonb;

ALTER TABLE public.payments
  ADD COLUMN IF NOT EXISTS reconciled_at timestamptz,
  ADD COLUMN IF NOT EXISTS reconciliation_ref text;

CREATE TABLE IF NOT EXISTS public.refunds (
  id text PRIMARY KEY,
  reference text UNIQUE NOT NULL,
  order_id text NOT NULL REFERENCES public.orders(id) ON DELETE RESTRICT,
  order_reference text NOT NULL,
  sub_order_id text REFERENCES public.supplier_orders(id) ON DELETE SET NULL,
  amount_xof integer NOT NULL CHECK (amount_xof > 0),
  method text NOT NULL,
  payment_reference text NOT NULL,
  reason text NOT NULL,
  status text NOT NULL DEFAULT 'COMPLETED' CHECK (status IN ('PENDING', 'COMPLETED')),
  processed_by text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  completed_at timestamptz
);

CREATE TABLE IF NOT EXISTS public.reconciliations (
  id text PRIMARY KEY,
  provider text NOT NULL,
  statement_ref text NOT NULL,
  statement_date text NOT NULL,
  amount_xof integer NOT NULL,
  matched_payment_id text REFERENCES public.payments(id) ON DELETE SET NULL,
  order_reference text,
  variance_xof integer NOT NULL DEFAULT 0,
  status text NOT NULL CHECK (status IN ('MATCHED', 'DISCREPANCY', 'UNMATCHED')),
  reconciled_by text NOT NULL,
  reconciled_at timestamptz NOT NULL DEFAULT now(),
  note text NOT NULL DEFAULT ''
);

CREATE UNIQUE INDEX IF NOT EXISTS reconciliations_provider_ref_uidx
  ON public.reconciliations (provider, statement_ref);

ALTER TABLE public.refunds ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.reconciliations ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS refunds_finance_read ON public.refunds;
CREATE POLICY refunds_finance_read ON public.refunds
  FOR SELECT TO authenticated
  USING (public.current_staff_role() IN ('SUPER_ADMIN', 'ADMIN', 'FINANCE_MANAGER'));

DROP POLICY IF EXISTS refunds_finance_write ON public.refunds;
CREATE POLICY refunds_finance_write ON public.refunds
  FOR INSERT TO authenticated
  WITH CHECK (public.current_staff_role() IN ('SUPER_ADMIN', 'FINANCE_MANAGER'));

DROP POLICY IF EXISTS reconciliations_finance_read ON public.reconciliations;
CREATE POLICY reconciliations_finance_read ON public.reconciliations
  FOR SELECT TO authenticated
  USING (public.current_staff_role() IN ('SUPER_ADMIN', 'ADMIN', 'FINANCE_MANAGER'));

DROP POLICY IF EXISTS reconciliations_finance_write ON public.reconciliations;
CREATE POLICY reconciliations_finance_write ON public.reconciliations
  FOR INSERT TO authenticated
  WITH CHECK (public.current_staff_role() IN ('SUPER_ADMIN', 'FINANCE_MANAGER'));
