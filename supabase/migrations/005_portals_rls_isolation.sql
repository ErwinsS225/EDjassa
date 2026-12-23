-- BabiSource — Migration 005 : Portails Fournisseurs & Livreurs (isolation stricte RLS)
-- Exécuter après 001, 002, 003 et 004 dans l'éditeur SQL Supabase.

-- 1. Liaison optionnelle d'un profil utilisateur à un fournisseur ou un livreur
ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS supplier_id text REFERENCES public.suppliers(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS courier_id text REFERENCES public.couriers(id) ON DELETE SET NULL;

-- Autoriser les rôles portail SUPPLIER et COURIER
INSERT INTO public.roles (code, label)
VALUES
  ('SUPPLIER', 'Portail Fournisseur'),
  ('COURIER', 'Portail Livreur')
ON CONFLICT (code) DO NOTHING;

-- 2. Fonctions utilitaires SECURITY DEFINER pour le cloisonnement strict
CREATE OR REPLACE FUNCTION public.current_supplier_id()
RETURNS text
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT supplier_id FROM public.profiles WHERE id = auth.uid() LIMIT 1;
$$;

CREATE OR REPLACE FUNCTION public.current_courier_id()
RETURNS text
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT courier_id FROM public.profiles WHERE id = auth.uid() LIMIT 1;
$$;

REVOKE ALL ON FUNCTION public.current_supplier_id() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.current_courier_id() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.current_supplier_id() TO authenticated;
GRANT EXECUTE ON FUNCTION public.current_courier_id() TO authenticated;

-- 3. Politiques RLS isolées : un fournisseur ne voit QUE ses propres offres, sous-commandes et règlements
DROP POLICY IF EXISTS supplier_offers_portal_select ON public.supplier_products;
CREATE POLICY supplier_offers_portal_select ON public.supplier_products
  FOR SELECT TO authenticated
  USING (
    public.current_staff_role() = 'SUPPLIER'
    AND supplier_id = public.current_supplier_id()
  );

DROP POLICY IF EXISTS supplier_offers_portal_update ON public.supplier_products;
CREATE POLICY supplier_offers_portal_update ON public.supplier_products
  FOR UPDATE TO authenticated
  USING (
    public.current_staff_role() = 'SUPPLIER'
    AND supplier_id = public.current_supplier_id()
  )
  WITH CHECK (
    public.current_staff_role() = 'SUPPLIER'
    AND supplier_id = public.current_supplier_id()
  );

DROP POLICY IF EXISTS supplier_orders_portal_select ON public.supplier_orders;
CREATE POLICY supplier_orders_portal_select ON public.supplier_orders
  FOR SELECT TO authenticated
  USING (
    public.current_staff_role() = 'SUPPLIER'
    AND assigned_supplier_id = public.current_supplier_id()
  );

DROP POLICY IF EXISTS supplier_settlements_portal_select ON public.supplier_settlements;
CREATE POLICY supplier_settlements_portal_select ON public.supplier_settlements
  FOR SELECT TO authenticated
  USING (
    public.current_staff_role() = 'SUPPLIER'
    AND supplier_id = public.current_supplier_id()
  );

-- 4. Politiques RLS isolées : un livreur ne voit QUE les sous-commandes qui lui sont assignées
DROP POLICY IF EXISTS courier_orders_portal_select ON public.supplier_orders;
CREATE POLICY courier_orders_portal_select ON public.supplier_orders
  FOR SELECT TO authenticated
  USING (
    public.current_staff_role() = 'COURIER'
    AND courier_id = public.current_courier_id()
  );
