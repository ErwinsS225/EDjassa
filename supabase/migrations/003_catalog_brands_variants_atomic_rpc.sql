-- =============================================================================
-- BabiSource — Migration 003 : Catalogue normalisé (brands, product_variants),
-- Supabase Storage (product-media) & RPC transactionnelles SELECT ... FOR UPDATE
-- À exécuter APRÈS 001_babisource_schema.sql et 002_auth_rbac_rls.sql.
-- Idempotent : peut être réexécuté sans erreur.
-- =============================================================================

-- 1. TABLE DÉDIÉE DES MARQUES
CREATE TABLE IF NOT EXISTS public.brands (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL UNIQUE,
  slug TEXT NOT NULL UNIQUE,
  description TEXT NOT NULL DEFAULT '',
  country TEXT NOT NULL DEFAULT '',
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_brands_active ON public.brands (is_active);

-- Colonne brand_id nullable sur products (conservation de brand TEXT pour compatibilité)
ALTER TABLE public.products
  ADD COLUMN IF NOT EXISTS brand_id TEXT REFERENCES public.brands(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS idx_products_brand_id ON public.products (brand_id);

-- 2. TABLE NORMALISÉE DES VARIANTES PRODUITS
CREATE TABLE IF NOT EXISTS public.product_variants (
  id TEXT PRIMARY KEY,
  product_id TEXT NOT NULL REFERENCES public.products(id) ON DELETE CASCADE,
  label TEXT NOT NULL,
  sku_suffix TEXT NOT NULL,
  color TEXT,
  size TEXT,
  barcode TEXT NOT NULL DEFAULT '',
  price_delta_xof INTEGER NOT NULL DEFAULT 0,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (product_id, sku_suffix)
);

CREATE INDEX IF NOT EXISTS idx_product_variants_product ON public.product_variants (product_id);
CREATE INDEX IF NOT EXISTS idx_product_variants_active ON public.product_variants (product_id, is_active);

-- 3. RLS pour brands et product_variants
ALTER TABLE public.brands ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.product_variants ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS brands_public_read ON public.brands;
CREATE POLICY brands_public_read ON public.brands
  FOR SELECT USING (is_active = TRUE OR public.is_staff());

DROP POLICY IF EXISTS brands_catalog_write ON public.brands;
CREATE POLICY brands_catalog_write ON public.brands
  FOR ALL USING (public.has_permission('catalog')) WITH CHECK (public.has_permission('catalog'));

DROP POLICY IF EXISTS product_variants_public_read ON public.product_variants;
CREATE POLICY product_variants_public_read ON public.product_variants
  FOR SELECT USING (
    is_active = TRUE
    AND EXISTS (
      SELECT 1 FROM public.products p
      WHERE p.id = product_id AND (p.publication_status = 'PUBLISHED' OR public.is_staff() OR public.has_role('SUPPLIER'))
    )
    OR public.is_staff()
  );

DROP POLICY IF EXISTS product_variants_catalog_write ON public.product_variants;
CREATE POLICY product_variants_catalog_write ON public.product_variants
  FOR ALL USING (public.has_permission('catalog')) WITH CHECK (public.has_permission('catalog'));

-- 4. BUCKET SUPABASE STORAGE (médias produits autorisés — WebP/AVIF/JPEG/PNG)
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'product-media',
  'product-media',
  TRUE,
  4194304,
  ARRAY['image/webp', 'image/avif', 'image/jpeg', 'image/png']
)
ON CONFLICT (id) DO UPDATE SET
  public = EXCLUDED.public,
  file_size_limit = EXCLUDED.file_size_limit,
  allowed_mime_types = EXCLUDED.allowed_mime_types;

DROP POLICY IF EXISTS product_media_public_read ON storage.objects;
CREATE POLICY product_media_public_read ON storage.objects
  FOR SELECT USING (bucket_id = 'product-media');

DROP POLICY IF EXISTS product_media_staff_write ON storage.objects;
CREATE POLICY product_media_staff_write ON storage.objects
  FOR INSERT WITH CHECK (bucket_id = 'product-media' AND public.has_permission('catalog'));

DROP POLICY IF EXISTS product_media_staff_update ON storage.objects;
CREATE POLICY product_media_staff_update ON storage.objects
  FOR UPDATE USING (bucket_id = 'product-media' AND public.has_permission('catalog'));

DROP POLICY IF EXISTS product_media_staff_delete ON storage.objects;
CREATE POLICY product_media_staff_delete ON storage.objects
  FOR DELETE USING (bucket_id = 'product-media' AND public.has_permission('catalog'));

-- 5. HELPER : Recalcul transactionnel du statut global d'une commande
CREATE OR REPLACE FUNCTION public.recompute_order_overall_status_sql(p_order_id TEXT)
RETURNS TEXT
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_total INT;
  v_statuses TEXT[];
  v_next TEXT;
BEGIN
  SELECT COUNT(*), ARRAY_AGG(status)
  INTO v_total, v_statuses
  FROM public.supplier_orders
  WHERE order_id = p_order_id;

  IF v_total = 0 OR v_statuses IS NULL THEN
    RETURN 'PENDING';
  END IF;

  IF v_statuses <@ ARRAY['CANCELLED']::TEXT[] THEN
    v_next := 'CANCELLED';
  ELSIF v_statuses <@ ARRAY['COMPLETED', 'CANCELLED']::TEXT[] THEN
    v_next := 'COMPLETED';
  ELSIF 'SUPPLIER_REJECTED' = ANY(v_statuses) THEN
    v_next := 'SUPPLIER_REJECTED';
  ELSIF 'DISPUTED' = ANY(v_statuses) THEN
    v_next := 'DISPUTED';
  ELSIF 'PAYMENT_PENDING' = ANY(v_statuses) THEN
    v_next := 'PAYMENT_PENDING';
  ELSIF 'DELIVERED' = ANY(v_statuses) THEN
    v_next := 'DELIVERED';
  ELSIF 'IN_TRANSIT' = ANY(v_statuses) THEN
    v_next := 'IN_TRANSIT';
  ELSIF 'PICKED_UP' = ANY(v_statuses) THEN
    v_next := 'PICKED_UP';
  ELSIF 'READY_FOR_PICKUP' = ANY(v_statuses) THEN
    v_next := 'READY_FOR_PICKUP';
  ELSIF 'PREPARING' = ANY(v_statuses) THEN
    v_next := 'PREPARING';
  ELSIF 'SUPPLIER_CONFIRMED' = ANY(v_statuses) THEN
    v_next := 'SUPPLIER_CONFIRMED';
  ELSIF 'AWAITING_SUPPLIER_CONFIRMATION' = ANY(v_statuses) THEN
    v_next := 'AWAITING_SUPPLIER_CONFIRMATION';
  ELSE
    v_next := 'PENDING';
  END IF;

  UPDATE public.orders
  SET overall_status = v_next,
      updated_at = NOW()
  WHERE id = p_order_id;

  RETURN v_next;
END;
$$;

-- 6. RPC ATOMIQUE : Attribution / réattribution fournisseur (SELECT ... FOR UPDATE)
CREATE OR REPLACE FUNCTION public.assign_suborder_atomic(
  p_sub_order_id TEXT,
  p_offer_id TEXT,
  p_mode TEXT,
  p_score INTEGER,
  p_reason TEXT,
  p_actor TEXT,
  p_role TEXT
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_sub public.supplier_orders%ROWTYPE;
  v_offer public.supplier_products%ROWTYPE;
  v_old_offer public.supplier_products%ROWTYPE;
  v_sup public.suppliers%ROWTYPE;
  v_now TIMESTAMPTZ := NOW();
  v_prev_status TEXT;
  v_history JSONB;
  v_hist_entry JSONB;
  v_order_status TEXT;
BEGIN
  -- Verrou exclusif sur la sous-commande
  SELECT * INTO v_sub
  FROM public.supplier_orders
  WHERE id = p_sub_order_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Sous-commande introuvable.' USING ERRCODE = 'P0002';
  END IF;

  IF v_sub.settlement_id IS NOT NULL THEN
    RAISE EXCEPTION 'Sous-commande déjà réglée — réattribution interdite.' USING ERRCODE = 'P0001';
  END IF;

  -- Verrou exclusif sur l'offre cible
  SELECT * INTO v_offer
  FROM public.supplier_products
  WHERE id = p_offer_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Offre fournisseur introuvable.' USING ERRCODE = 'P0002';
  END IF;

  SELECT * INTO v_sup
  FROM public.suppliers
  WHERE id = v_offer.supplier_id;

  IF NOT FOUND OR v_sup.status <> 'ACTIVE' THEN
    RAISE EXCEPTION 'Impossible d''attribuer à un fournisseur non actif.' USING ERRCODE = 'P0001';
  END IF;

  -- Libérer proprement la réservation précédente si elle existe
  IF v_sub.stock_reserved AND v_sub.assigned_offer_id IS NOT NULL THEN
    SELECT * INTO v_old_offer
    FROM public.supplier_products
    WHERE id = v_sub.assigned_offer_id
    FOR UPDATE;

    IF FOUND THEN
      UPDATE public.supplier_products
      SET reserved_qty = GREATEST(0, reserved_qty - v_sub.quantity),
          updated_at = v_now
      WHERE id = v_old_offer.id;
    END IF;
  END IF;

  v_prev_status := v_sub.status;
  v_hist_entry := jsonb_build_object(
    'id', 'h-' || substr(md5(random()::text || clock_timestamp()::text), 1, 10),
    'fromStatus', v_prev_status,
    'toStatus', 'AWAITING_SUPPLIER_CONFIRMATION',
    'actor', COALESCE(p_actor, 'Système'),
    'role', COALESCE(p_role, 'ORDER_OPERATOR'),
    'note', COALESCE(NULLIF(p_reason, ''), 'Attribué à ' || v_sup.business_name || ' (' || COALESCE(p_mode, 'MANUAL') || ').'),
    'createdAt', v_now
  );
  v_history := COALESCE(v_sub.history, '[]'::jsonb) || jsonb_build_array(v_hist_entry);

  UPDATE public.supplier_orders
  SET assigned_supplier_id = v_sup.id,
      assigned_offer_id = v_offer.id,
      attribution_mode_used = COALESCE(p_mode, 'MANUAL'),
      attribution_score = p_score,
      attribution_reason = COALESCE(NULLIF(p_reason, ''), 'Attribué à ' || v_sup.business_name || ' (' || COALESCE(p_mode, 'MANUAL') || ').'),
      unit_purchase_price_snapshot_xof = v_offer.purchase_price_xof,
      supplier_total_cost_xof = v_offer.purchase_price_xof * v_sub.quantity,
      stock_reserved = FALSE,
      rejection_reason = NULL,
      status = 'AWAITING_SUPPLIER_CONFIRMATION',
      history = v_history,
      updated_at = v_now
  WHERE id = v_sub.id;

  v_order_status := public.recompute_order_overall_status_sql(v_sub.order_id);

  INSERT INTO public.audit_logs (id, actor, role, action, entity_type, entity_id, summary, before_value, after_value, created_at)
  VALUES (
    'aud-' || substr(md5(random()::text || clock_timestamp()::text), 1, 12),
    COALESCE(p_actor, 'Système'),
    COALESCE(p_role, 'ORDER_OPERATOR'),
    'SUBORDER_ASSIGNED',
    'SUB_ORDER',
    v_sub.id,
    'Attribution SQL atomique ' || v_sub.reference || ' -> ' || v_sup.business_name || ' (PA snapshot: ' || v_offer.purchase_price_xof || ' FCFA).',
    v_prev_status,
    'AWAITING_SUPPLIER_CONFIRMATION',
    v_now
  );

  RETURN jsonb_build_object(
    'ok', TRUE,
    'subOrderId', v_sub.id,
    'status', 'AWAITING_SUPPLIER_CONFIRMATION',
    'orderStatus', v_order_status
  );
END;
$$;

-- 7. RPC ATOMIQUE : Confirmation fournisseur & réservation de stock (anti double-réservation)
CREATE OR REPLACE FUNCTION public.confirm_suborder_atomic(
  p_sub_order_id TEXT,
  p_actor TEXT,
  p_role TEXT,
  p_note TEXT DEFAULT ''
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_sub public.supplier_orders%ROWTYPE;
  v_offer public.supplier_products%ROWTYPE;
  v_now TIMESTAMPTZ := NOW();
  v_prev_status TEXT;
  v_prev_verified INT;
  v_prev_reserved INT;
  v_new_verified INT;
  v_new_reserved INT;
  v_free INT;
  v_remaining INT;
  v_new_stock_status TEXT;
  v_hist_entry JSONB;
  v_order_status TEXT;
BEGIN
  -- 1. Verrou exclusif sur la sous-commande
  SELECT * INTO v_sub
  FROM public.supplier_orders
  WHERE id = p_sub_order_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Sous-commande introuvable.' USING ERRCODE = 'P0002';
  END IF;

  IF v_sub.status NOT IN ('AWAITING_SUPPLIER_CONFIRMATION') THEN
    RAISE EXCEPTION 'Transition interdite : % -> SUPPLIER_CONFIRMED.', v_sub.status USING ERRCODE = 'P0001';
  END IF;

  IF v_sub.assigned_offer_id IS NULL OR v_sub.assigned_supplier_id IS NULL THEN
    RAISE EXCEPTION 'Aucun fournisseur attribué pour confirmer.' USING ERRCODE = 'P0001';
  END IF;

  IF v_sub.stock_reserved THEN
    RAISE EXCEPTION 'Stock déjà réservé pour cette sous-commande.' USING ERRCODE = 'P0001';
  END IF;

  -- 2. Verrou exclusif SELECT ... FOR UPDATE sur l'offre fournisseur (empêche toute race condition)
  SELECT * INTO v_offer
  FROM public.supplier_products
  WHERE id = v_sub.assigned_offer_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Offre fournisseur introuvable.' USING ERRCODE = 'P0002';
  END IF;

  v_prev_verified := v_offer.verified_qty;
  v_prev_reserved := v_offer.reserved_qty;
  v_free := GREATEST(0, GREATEST(v_offer.verified_qty, v_offer.declared_qty) - v_offer.reserved_qty);

  IF v_free < v_sub.quantity THEN
    RAISE EXCEPTION 'Stock insuffisant pour réserver (% dispo pour % demandé).', v_free, v_sub.quantity
      USING ERRCODE = 'P0001';
  END IF;

  v_new_verified := GREATEST(v_offer.verified_qty, v_offer.declared_qty);
  v_new_reserved := v_offer.reserved_qty + v_sub.quantity;
  v_remaining := v_new_verified - v_new_reserved;
  v_new_stock_status := CASE
    WHEN v_remaining <= 0 THEN 'RESERVED'
    WHEN v_remaining <= 5 THEN 'LOW_STOCK'
    ELSE 'AVAILABLE'
  END;

  UPDATE public.supplier_products
  SET verified_qty = v_new_verified,
      reserved_qty = v_new_reserved,
      stock_status = v_new_stock_status,
      last_stock_check_at = v_now,
      updated_at = v_now
  WHERE id = v_offer.id;

  v_prev_status := v_sub.status;
  v_hist_entry := jsonb_build_object(
    'id', 'h-' || substr(md5(random()::text || clock_timestamp()::text), 1, 10),
    'fromStatus', v_prev_status,
    'toStatus', 'SUPPLIER_CONFIRMED',
    'actor', COALESCE(p_actor, 'Système'),
    'role', COALESCE(p_role, 'ORDER_OPERATOR'),
    'note', COALESCE(NULLIF(p_note, ''), 'Confirmation atomique PostgreSQL (SELECT FOR UPDATE).'),
    'createdAt', v_now
  );

  UPDATE public.supplier_orders
  SET stock_reserved = TRUE,
      status = 'SUPPLIER_CONFIRMED',
      history = COALESCE(history, '[]'::jsonb) || jsonb_build_array(v_hist_entry),
      updated_at = v_now
  WHERE id = v_sub.id;

  INSERT INTO public.inventory_events (
    id, offer_id, supplier_id, product_id, type,
    previous_declared_qty, new_declared_qty,
    previous_verified_qty, new_verified_qty,
    previous_reserved_qty, new_reserved_qty,
    source, actor, note, created_at
  )
  VALUES (
    'iev-' || substr(md5(random()::text || clock_timestamp()::text), 1, 12),
    v_offer.id, v_offer.supplier_id, v_offer.product_id, 'RESERVE',
    v_offer.declared_qty, v_offer.declared_qty,
    v_prev_verified, v_new_verified,
    v_prev_reserved, v_new_reserved,
    'PG_TX_FOR_UPDATE',
    COALESCE(p_actor, 'Système'),
    'Réservation transactionnelle FOR UPDATE de ' || v_sub.quantity || ' unité(s) pour ' || v_sub.reference || '.',
    v_now
  );

  v_order_status := public.recompute_order_overall_status_sql(v_sub.order_id);

  INSERT INTO public.audit_logs (id, actor, role, action, entity_type, entity_id, summary, before_value, after_value, created_at)
  VALUES (
    'aud-' || substr(md5(random()::text || clock_timestamp()::text), 1, 12),
    COALESCE(p_actor, 'Système'),
    COALESCE(p_role, 'ORDER_OPERATOR'),
    'SUBORDER_CONFIRMED_SQL',
    'SUB_ORDER',
    v_sub.id,
    v_sub.reference || ' confirmée atomiquement (' || v_sub.quantity || ' u réservées sur ' || v_offer.id || ').',
    v_prev_status,
    'SUPPLIER_CONFIRMED',
    v_now
  );

  RETURN jsonb_build_object(
    'ok', TRUE,
    'subOrderId', v_sub.id,
    'reservedQty', v_new_reserved,
    'remainingQty', v_remaining,
    'stockStatus', v_new_stock_status,
    'orderStatus', v_order_status
  );
END;
$$;

-- 8. RPC ATOMIQUE : Refus / Rupture fournisseur + libération stock
CREATE OR REPLACE FUNCTION public.reject_suborder_atomic(
  p_sub_order_id TEXT,
  p_reason TEXT,
  p_actor TEXT,
  p_role TEXT
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_sub public.supplier_orders%ROWTYPE;
  v_offer public.supplier_products%ROWTYPE;
  v_now TIMESTAMPTZ := NOW();
  v_prev_status TEXT;
  v_rejected JSONB;
  v_hist_entry JSONB;
  v_order_status TEXT;
BEGIN
  SELECT * INTO v_sub FROM public.supplier_orders WHERE id = p_sub_order_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Sous-commande introuvable.' USING ERRCODE = 'P0002';
  END IF;

  IF v_sub.status NOT IN ('AWAITING_SUPPLIER_CONFIRMATION', 'PREPARING') THEN
    RAISE EXCEPTION 'Transition interdite : % -> SUPPLIER_REJECTED.', v_sub.status USING ERRCODE = 'P0001';
  END IF;

  IF v_sub.assigned_offer_id IS NOT NULL THEN
    SELECT * INTO v_offer FROM public.supplier_products WHERE id = v_sub.assigned_offer_id FOR UPDATE;
    IF FOUND THEN
      UPDATE public.supplier_products
      SET reserved_qty = CASE WHEN v_sub.stock_reserved THEN GREATEST(0, reserved_qty - v_sub.quantity) ELSE reserved_qty END,
          verified_qty = 0,
          declared_qty = 0,
          stock_status = 'OUT_OF_STOCK',
          last_stock_check_at = v_now,
          updated_at = v_now
      WHERE id = v_offer.id;

      INSERT INTO public.inventory_events (
        id, offer_id, supplier_id, product_id, type,
        previous_declared_qty, new_declared_qty,
        previous_verified_qty, new_verified_qty,
        previous_reserved_qty, new_reserved_qty,
        source, actor, note, created_at
      )
      VALUES (
        'iev-' || substr(md5(random()::text || clock_timestamp()::text), 1, 12),
        v_offer.id, v_offer.supplier_id, v_offer.product_id, 'OUT_OF_STOCK',
        v_offer.declared_qty, 0,
        v_offer.verified_qty, 0,
        v_offer.reserved_qty, CASE WHEN v_sub.stock_reserved THEN GREATEST(0, v_offer.reserved_qty - v_sub.quantity) ELSE v_offer.reserved_qty END,
        'PG_TX_FOR_UPDATE',
        COALESCE(p_actor, 'Système'),
        COALESCE(NULLIF(p_reason, ''), 'Rupture déclarée par le fournisseur.'),
        v_now
      );
    END IF;
  END IF;

  v_rejected := COALESCE(v_sub.rejected_supplier_ids, '[]'::jsonb);
  IF v_sub.assigned_supplier_id IS NOT NULL AND NOT (v_rejected ? v_sub.assigned_supplier_id) THEN
    v_rejected := v_rejected || jsonb_build_array(v_sub.assigned_supplier_id);
  END IF;

  v_prev_status := v_sub.status;
  v_hist_entry := jsonb_build_object(
    'id', 'h-' || substr(md5(random()::text || clock_timestamp()::text), 1, 10),
    'fromStatus', v_prev_status,
    'toStatus', 'SUPPLIER_REJECTED',
    'actor', COALESCE(p_actor, 'Système'),
    'role', COALESCE(p_role, 'ORDER_OPERATOR'),
    'note', COALESCE(NULLIF(p_reason, ''), 'Indisponibilité signalée par le fournisseur.'),
    'createdAt', v_now
  );

  UPDATE public.supplier_orders
  SET stock_reserved = FALSE,
      status = 'SUPPLIER_REJECTED',
      rejection_reason = COALESCE(NULLIF(p_reason, ''), 'Indisponibilité signalée par le fournisseur.'),
      rejected_supplier_ids = v_rejected,
      history = COALESCE(history, '[]'::jsonb) || jsonb_build_array(v_hist_entry),
      updated_at = v_now
  WHERE id = v_sub.id;

  v_order_status := public.recompute_order_overall_status_sql(v_sub.order_id);

  INSERT INTO public.audit_logs (id, actor, role, action, entity_type, entity_id, summary, before_value, after_value, created_at)
  VALUES (
    'aud-' || substr(md5(random()::text || clock_timestamp()::text), 1, 12),
    COALESCE(p_actor, 'Système'),
    COALESCE(p_role, 'ORDER_OPERATOR'),
    'SUBORDER_REJECTED_SQL',
    'SUB_ORDER',
    v_sub.id,
    v_sub.reference || ' refusée / rupture — libération stock et failover prêt.',
    v_prev_status,
    'SUPPLIER_REJECTED',
    v_now
  );

  RETURN jsonb_build_object('ok', TRUE, 'subOrderId', v_sub.id, 'orderStatus', v_order_status);
END;
$$;

-- 9. RPC ATOMIQUE : Annulation sous-commande + libération stock
CREATE OR REPLACE FUNCTION public.cancel_suborder_atomic(
  p_sub_order_id TEXT,
  p_actor TEXT,
  p_role TEXT,
  p_note TEXT DEFAULT ''
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_sub public.supplier_orders%ROWTYPE;
  v_offer public.supplier_products%ROWTYPE;
  v_now TIMESTAMPTZ := NOW();
  v_prev_status TEXT;
  v_new_reserved INT;
  v_hist_entry JSONB;
  v_order_status TEXT;
BEGIN
  SELECT * INTO v_sub FROM public.supplier_orders WHERE id = p_sub_order_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Sous-commande introuvable.' USING ERRCODE = 'P0002';
  END IF;

  IF v_sub.stock_reserved AND v_sub.assigned_offer_id IS NOT NULL THEN
    SELECT * INTO v_offer FROM public.supplier_products WHERE id = v_sub.assigned_offer_id FOR UPDATE;
    IF FOUND THEN
      v_new_reserved := GREATEST(0, v_offer.reserved_qty - v_sub.quantity);
      UPDATE public.supplier_products
      SET reserved_qty = v_new_reserved,
          stock_status = CASE WHEN (v_offer.verified_qty - v_new_reserved) <= 5 THEN 'LOW_STOCK' ELSE 'AVAILABLE' END,
          updated_at = v_now
      WHERE id = v_offer.id;

      INSERT INTO public.inventory_events (
        id, offer_id, supplier_id, product_id, type,
        previous_declared_qty, new_declared_qty,
        previous_verified_qty, new_verified_qty,
        previous_reserved_qty, new_reserved_qty,
        source, actor, note, created_at
      )
      VALUES (
        'iev-' || substr(md5(random()::text || clock_timestamp()::text), 1, 12),
        v_offer.id, v_offer.supplier_id, v_offer.product_id, 'RELEASE',
        v_offer.declared_qty, v_offer.declared_qty,
        v_offer.verified_qty, v_offer.verified_qty,
        v_offer.reserved_qty, v_new_reserved,
        'PG_TX_FOR_UPDATE',
        COALESCE(p_actor, 'Système'),
        'Libération stock suite à annulation de ' || v_sub.reference || '.',
        v_now
      );
    END IF;
  END IF;

  v_prev_status := v_sub.status;
  v_hist_entry := jsonb_build_object(
    'id', 'h-' || substr(md5(random()::text || clock_timestamp()::text), 1, 10),
    'fromStatus', v_prev_status,
    'toStatus', 'CANCELLED',
    'actor', COALESCE(p_actor, 'Système'),
    'role', COALESCE(p_role, 'ORDER_OPERATOR'),
    'note', COALESCE(NULLIF(p_note, ''), 'Sous-commande annulée.'),
    'createdAt', v_now
  );

  UPDATE public.supplier_orders
  SET stock_reserved = FALSE,
      status = 'CANCELLED',
      history = COALESCE(history, '[]'::jsonb) || jsonb_build_array(v_hist_entry),
      updated_at = v_now
  WHERE id = v_sub.id;

  v_order_status := public.recompute_order_overall_status_sql(v_sub.order_id);

  RETURN jsonb_build_object('ok', TRUE, 'subOrderId', v_sub.id, 'orderStatus', v_order_status);
END;
$$;

-- 10. RPC ATOMIQUE : Livraison confirmée + décrément stock définitif + écriture logistique
CREATE OR REPLACE FUNCTION public.deliver_suborder_atomic(
  p_sub_order_id TEXT,
  p_confirmation_code TEXT,
  p_actor TEXT,
  p_role TEXT,
  p_note TEXT DEFAULT ''
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_sub public.supplier_orders%ROWTYPE;
  v_offer public.supplier_products%ROWTYPE;
  v_order public.orders%ROWTYPE;
  v_now TIMESTAMPTZ := NOW();
  v_prev_status TEXT;
  v_hist_entry JSONB;
  v_order_status TEXT;
BEGIN
  SELECT * INTO v_sub FROM public.supplier_orders WHERE id = p_sub_order_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Sous-commande introuvable.' USING ERRCODE = 'P0002';
  END IF;

  IF p_confirmation_code IS NOT NULL AND btrim(p_confirmation_code) <> '' AND btrim(p_confirmation_code) <> v_sub.delivery_confirmation_code THEN
    RAISE EXCEPTION 'Code de confirmation incorrect (attendu : %).', v_sub.delivery_confirmation_code USING ERRCODE = 'P0001';
  END IF;

  IF v_sub.stock_reserved AND v_sub.assigned_offer_id IS NOT NULL THEN
    SELECT * INTO v_offer FROM public.supplier_products WHERE id = v_sub.assigned_offer_id FOR UPDATE;
    IF FOUND THEN
      UPDATE public.supplier_products
      SET reserved_qty = GREATEST(0, reserved_qty - v_sub.quantity),
          declared_qty = GREATEST(0, declared_qty - v_sub.quantity),
          verified_qty = GREATEST(0, verified_qty - v_sub.quantity),
          updated_at = v_now
      WHERE id = v_offer.id;
    END IF;
  END IF;

  SELECT * INTO v_order FROM public.orders WHERE id = v_sub.order_id;
  IF FOUND AND NOT EXISTS (
    SELECT 1 FROM public.financial_ledger
    WHERE entry_type = 'LOGISTICS_COST' AND reference = 'LOG-' || v_sub.reference
  ) THEN
    INSERT INTO public.financial_ledger (id, direction, entry_type, amount_xof, reference, order_id, supplier_id, description, actor, created_at)
    VALUES (
      'led-' || substr(md5(random()::text || clock_timestamp()::text), 1, 12),
      'OUTFLOW',
      'LOGISTICS_COST',
      v_sub.pickup_fee_allocated_xof,
      'LOG-' || v_sub.reference,
      v_sub.order_id,
      NULL,
      'Coût course livreur (' || v_sub.reference || ') — ' || v_order.commune,
      COALESCE(p_actor, 'Système'),
      v_now
    );
  END IF;

  v_prev_status := v_sub.status;
  v_hist_entry := jsonb_build_object(
    'id', 'h-' || substr(md5(random()::text || clock_timestamp()::text), 1, 10),
    'fromStatus', v_prev_status,
    'toStatus', 'DELIVERED',
    'actor', COALESCE(p_actor, 'Système'),
    'role', COALESCE(p_role, 'LOGISTICS_MANAGER'),
    'note', COALESCE(NULLIF(p_note, ''), 'Livraison confirmée.'),
    'createdAt', v_now
  );

  UPDATE public.supplier_orders
  SET stock_reserved = FALSE,
      status = 'DELIVERED',
      delivered_at = v_now,
      history = COALESCE(history, '[]'::jsonb) || jsonb_build_array(v_hist_entry),
      updated_at = v_now
  WHERE id = v_sub.id;

  v_order_status := public.recompute_order_overall_status_sql(v_sub.order_id);

  RETURN jsonb_build_object('ok', TRUE, 'subOrderId', v_sub.id, 'orderStatus', v_order_status);
END;
$$;

-- Restreindre l'exécution des RPC aux rôles serveur (service_role) uniquement
REVOKE ALL ON FUNCTION public.recompute_order_overall_status_sql(TEXT) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.assign_suborder_atomic(TEXT, TEXT, TEXT, INTEGER, TEXT, TEXT, TEXT) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.confirm_suborder_atomic(TEXT, TEXT, TEXT, TEXT) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.reject_suborder_atomic(TEXT, TEXT, TEXT, TEXT) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.cancel_suborder_atomic(TEXT, TEXT, TEXT, TEXT) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.deliver_suborder_atomic(TEXT, TEXT, TEXT, TEXT, TEXT) FROM PUBLIC, anon, authenticated;

GRANT EXECUTE ON FUNCTION public.recompute_order_overall_status_sql(TEXT) TO service_role;
GRANT EXECUTE ON FUNCTION public.assign_suborder_atomic(TEXT, TEXT, TEXT, INTEGER, TEXT, TEXT, TEXT) TO service_role;
GRANT EXECUTE ON FUNCTION public.confirm_suborder_atomic(TEXT, TEXT, TEXT, TEXT) TO service_role;
GRANT EXECUTE ON FUNCTION public.reject_suborder_atomic(TEXT, TEXT, TEXT, TEXT) TO service_role;
GRANT EXECUTE ON FUNCTION public.cancel_suborder_atomic(TEXT, TEXT, TEXT, TEXT) TO service_role;
GRANT EXECUTE ON FUNCTION public.deliver_suborder_atomic(TEXT, TEXT, TEXT, TEXT, TEXT) TO service_role;
