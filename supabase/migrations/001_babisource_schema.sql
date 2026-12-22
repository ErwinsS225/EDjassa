-- =============================================================================
-- BabiSource — Migration initiale Supabase PostgreSQL (Côte d'Ivoire · FCFA/XOF)
-- Exécuter ce script dans Supabase > SQL Editor.
-- Toutes les valeurs monétaires sont stockées en ENTIERS (XOF) pour éviter
-- toute erreur d'arrondi.
-- =============================================================================

-- 1. CATÉGORIES DYNAMIQUES
CREATE TABLE IF NOT EXISTS public.categories (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  slug TEXT NOT NULL UNIQUE,
  description TEXT NOT NULL DEFAULT '',
  default_margin_pct INTEGER NOT NULL DEFAULT 35,
  stock_validity_hours INTEGER NOT NULL DEFAULT 24,
  requires_compliance_check BOOLEAN NOT NULL DEFAULT FALSE,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  parent_id TEXT REFERENCES public.categories(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 2. FOURNISSEURS (compatible commerçants traditionnels SANS compte utilisateur)
CREATE TABLE IF NOT EXISTS public.suppliers (
  id TEXT PRIMARY KEY,
  code TEXT NOT NULL UNIQUE,
  business_name TEXT NOT NULL,
  manager_name TEXT NOT NULL,
  phone_primary TEXT NOT NULL,
  phone_secondary TEXT NOT NULL DEFAULT '',
  whatsapp_number TEXT NOT NULL DEFAULT '',
  address TEXT NOT NULL,
  commune TEXT NOT NULL,
  zone TEXT NOT NULL DEFAULT '',
  operating_mode TEXT NOT NULL CHECK (operating_mode IN ('MANUAL', 'WHATSAPP_ASSISTED', 'DIGITAL_PORTAL')),
  status TEXT NOT NULL CHECK (status IN ('PROSPECT', 'PENDING_VALIDATION', 'ACTIVE', 'SUSPENDED', 'INACTIVE', 'TERMINATED')),
  category_ids JSONB NOT NULL DEFAULT '[]'::jsonb,
  business_hours TEXT NOT NULL DEFAULT 'Lun–Sam 08:30–18:30',
  preparation_delay_hours INTEGER NOT NULL DEFAULT 3,
  payment_methods JSONB NOT NULL DEFAULT '["COD"]'::jsonb,
  payment_account_ref TEXT NOT NULL DEFAULT '',
  commercial_terms TEXT NOT NULL DEFAULT '',
  has_contract BOOLEAN NOT NULL DEFAULT FALSE,
  notes JSONB NOT NULL DEFAULT '[]'::jsonb,
  stock_validity_hours INTEGER,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_suppliers_status ON public.suppliers(status);
CREATE INDEX IF NOT EXISTS idx_suppliers_commune ON public.suppliers(commune);
CREATE INDEX IF NOT EXISTS idx_suppliers_mode ON public.suppliers(operating_mode);

-- 3. PRODUITS COMMERCIALISÉS CENTRALISÉS (une seule fiche publique par produit)
CREATE TABLE IF NOT EXISTS public.products (
  id TEXT PRIMARY KEY,
  sku TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  slug TEXT NOT NULL UNIQUE,
  description TEXT NOT NULL DEFAULT '',
  category_id TEXT NOT NULL REFERENCES public.categories(id),
  brand TEXT NOT NULL DEFAULT 'Générique',
  barcode TEXT NOT NULL DEFAULT '',
  condition TEXT NOT NULL DEFAULT 'NEW' CHECK (condition IN ('NEW', 'REFURBISHED')),
  specifications JSONB NOT NULL DEFAULT '{}'::jsonb,
  variants JSONB NOT NULL DEFAULT '[]'::jsonb,
  public_price_xof INTEGER NOT NULL CHECK (public_price_xof >= 0),
  compare_at_price_xof INTEGER,
  publication_status TEXT NOT NULL CHECK (publication_status IN ('DRAFT', 'PENDING_REVIEW', 'PUBLISHED', 'SUSPENDED', 'ARCHIVED')),
  featured BOOLEAN NOT NULL DEFAULT FALSE,
  image_url TEXT,
  image_authorized BOOLEAN NOT NULL DEFAULT FALSE,
  image_source TEXT NOT NULL DEFAULT '',
  cosmetic_compliance JSONB,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_products_category ON public.products(category_id);
CREATE INDEX IF NOT EXISTS idx_products_status ON public.products(publication_status);

-- 4. OFFRES FOURNISSEURS PRIVÉES (prix d'achat confidentiels + stock déclaré/vérifié/réservé)
CREATE TABLE IF NOT EXISTS public.supplier_products (
  id TEXT PRIMARY KEY,
  supplier_id TEXT NOT NULL REFERENCES public.suppliers(id),
  product_id TEXT NOT NULL REFERENCES public.products(id),
  supplier_reference TEXT NOT NULL DEFAULT '',
  purchase_price_xof INTEGER NOT NULL CHECK (purchase_price_xof >= 0),
  suggested_retail_price_xof INTEGER,
  declared_qty INTEGER NOT NULL DEFAULT 0 CHECK (declared_qty >= 0),
  verified_qty INTEGER NOT NULL DEFAULT 0 CHECK (verified_qty >= 0),
  reserved_qty INTEGER NOT NULL DEFAULT 0 CHECK (reserved_qty >= 0),
  stock_status TEXT NOT NULL CHECK (stock_status IN ('AVAILABLE', 'LOW_STOCK', 'TO_CONFIRM', 'OUT_OF_STOCK', 'RESERVED', 'PAUSED')),
  preparation_delay_hours INTEGER NOT NULL DEFAULT 3,
  delivery_coverage JSONB NOT NULL DEFAULT '[]'::jsonb,
  priority SMALLINT NOT NULL DEFAULT 1 CHECK (priority IN (1, 2, 3)),
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  last_stock_check_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  last_stock_check_source TEXT NOT NULL DEFAULT 'PHONE',
  last_updated_by TEXT NOT NULL DEFAULT 'Admin',
  variant_notes TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (supplier_id, product_id)
);

CREATE INDEX IF NOT EXISTS idx_supplier_products_product ON public.supplier_products(product_id);
CREATE INDEX IF NOT EXISTS idx_supplier_products_supplier ON public.supplier_products(supplier_id);
CREATE INDEX IF NOT EXISTS idx_supplier_products_status ON public.supplier_products(stock_status);

-- 5. HISTORIQUE DES STOCKS & VÉRIFICATIONS
CREATE TABLE IF NOT EXISTS public.inventory_events (
  id TEXT PRIMARY KEY,
  offer_id TEXT NOT NULL REFERENCES public.supplier_products(id),
  supplier_id TEXT NOT NULL REFERENCES public.suppliers(id),
  product_id TEXT NOT NULL REFERENCES public.products(id),
  type TEXT NOT NULL,
  previous_declared_qty INTEGER NOT NULL,
  new_declared_qty INTEGER NOT NULL,
  previous_verified_qty INTEGER NOT NULL,
  new_verified_qty INTEGER NOT NULL,
  previous_reserved_qty INTEGER NOT NULL,
  new_reserved_qty INTEGER NOT NULL,
  source TEXT NOT NULL,
  actor TEXT NOT NULL,
  note TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 6. LOGISTIQUE — ZONES ABIDJAN & LIVREURS PARTENAIRES
CREATE TABLE IF NOT EXISTS public.delivery_zones (
  id TEXT PRIMARY KEY,
  commune TEXT NOT NULL UNIQUE,
  zone_label TEXT NOT NULL,
  customer_fee_xof INTEGER NOT NULL CHECK (customer_fee_xof >= 0),
  courier_cost_xof INTEGER NOT NULL CHECK (courier_cost_xof >= 0),
  estimated_delay_hours INTEGER NOT NULL DEFAULT 3,
  is_active BOOLEAN NOT NULL DEFAULT TRUE
);

CREATE TABLE IF NOT EXISTS public.couriers (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  phone TEXT NOT NULL,
  vehicle TEXT NOT NULL CHECK (vehicle IN ('MOTO', 'VOITURE', 'TRICYCLE')),
  communes JSONB NOT NULL DEFAULT '[]'::jsonb,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  notes TEXT NOT NULL DEFAULT ''
);

-- 7. COMMANDES PRINCIPALES CLIENTS
CREATE TABLE IF NOT EXISTS public.orders (
  id TEXT PRIMARY KEY,
  reference TEXT NOT NULL UNIQUE,
  customer_account_id TEXT,
  shipping_rule TEXT CHECK (shipping_rule IN ('PER_SUBORDER', 'GROUPED_FLAT')),
  customer_name TEXT NOT NULL,
  customer_phone TEXT NOT NULL,
  commune TEXT NOT NULL,
  address_landmark TEXT NOT NULL,
  payment_method TEXT NOT NULL,
  items JSONB NOT NULL DEFAULT '[]'::jsonb,
  subtotal_xof INTEGER NOT NULL CHECK (subtotal_xof >= 0),
  delivery_fee_charged_xof INTEGER NOT NULL DEFAULT 0,
  discount_xof INTEGER NOT NULL DEFAULT 0,
  refunded_xof INTEGER NOT NULL DEFAULT 0,
  total_customer_xof INTEGER NOT NULL CHECK (total_customer_xof >= 0),
  logistics_cost_borne_xof INTEGER NOT NULL DEFAULT 0,
  overall_status TEXT NOT NULL,
  notes TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_orders_customer_account ON public.orders(customer_account_id);
CREATE INDEX IF NOT EXISTS idx_orders_status ON public.orders(overall_status);
CREATE INDEX IF NOT EXISTS idx_orders_created_at ON public.orders(created_at DESC);

-- 8. SOUS-COMMANDES FOURNISSEURS (fractionnement multi-fournisseurs)
CREATE TABLE IF NOT EXISTS public.supplier_orders (
  id TEXT PRIMARY KEY,
  reference TEXT NOT NULL UNIQUE,
  order_id TEXT NOT NULL REFERENCES public.orders(id) ON DELETE CASCADE,
  order_item_id TEXT NOT NULL,
  product_id TEXT NOT NULL REFERENCES public.products(id),
  product_name_snapshot TEXT NOT NULL,
  variant_label TEXT NOT NULL DEFAULT 'Standard',
  quantity INTEGER NOT NULL CHECK (quantity > 0),
  unit_public_price_xof INTEGER NOT NULL,
  assigned_supplier_id TEXT REFERENCES public.suppliers(id),
  assigned_offer_id TEXT REFERENCES public.supplier_products(id),
  attribution_mode_used TEXT,
  attribution_score INTEGER,
  attribution_reason TEXT NOT NULL DEFAULT '',
  unit_purchase_price_snapshot_xof INTEGER,
  supplier_total_cost_xof INTEGER NOT NULL DEFAULT 0,
  stock_reserved BOOLEAN NOT NULL DEFAULT FALSE,
  status TEXT NOT NULL,
  rejection_reason TEXT,
  rejected_supplier_ids JSONB NOT NULL DEFAULT '[]'::jsonb,
  courier_id TEXT REFERENCES public.couriers(id),
  pickup_fee_allocated_xof INTEGER NOT NULL DEFAULT 0,
  delivery_confirmation_code TEXT NOT NULL,
  delivered_at TIMESTAMPTZ,
  settlement_id TEXT,
  whatsapp_last_sent_at TIMESTAMPTZ,
  history JSONB NOT NULL DEFAULT '[]'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_supplier_orders_order ON public.supplier_orders(order_id);
CREATE INDEX IF NOT EXISTS idx_supplier_orders_supplier ON public.supplier_orders(assigned_supplier_id);
CREATE INDEX IF NOT EXISTS idx_supplier_orders_status ON public.supplier_orders(status);

-- 9. PAIEMENTS & RAPPROCHEMENT COD
CREATE TABLE IF NOT EXISTS public.payments (
  id TEXT PRIMARY KEY,
  order_id TEXT NOT NULL UNIQUE REFERENCES public.orders(id) ON DELETE CASCADE,
  order_reference TEXT NOT NULL,
  method TEXT NOT NULL,
  expected_amount_xof INTEGER NOT NULL CHECK (expected_amount_xof >= 0),
  collected_amount_xof INTEGER NOT NULL DEFAULT 0 CHECK (collected_amount_xof >= 0),
  payment_fee_xof INTEGER NOT NULL DEFAULT 0,
  variance_xof INTEGER NOT NULL DEFAULT 0,
  collector_name TEXT NOT NULL DEFAULT '',
  courier_id TEXT REFERENCES public.couriers(id),
  reference TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('PENDING', 'PARTIAL', 'COLLECTED', 'REMITTED', 'REFUNDED')),
  collected_at TIMESTAMPTZ,
  remitted_at TIMESTAMPTZ,
  verified_by TEXT,
  note TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 10. RÈGLEMENTS FOURNISSEURS (anti-double règlement)
CREATE TABLE IF NOT EXISTS public.supplier_settlements (
  id TEXT PRIMARY KEY,
  reference TEXT NOT NULL UNIQUE,
  supplier_id TEXT NOT NULL REFERENCES public.suppliers(id),
  sub_order_ids JSONB NOT NULL DEFAULT '[]'::jsonb,
  amount_xof INTEGER NOT NULL CHECK (amount_xof >= 0),
  payment_method TEXT NOT NULL,
  payment_reference TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('PENDING_APPROVAL', 'PAID')),
  prepared_by TEXT NOT NULL,
  approved_by TEXT,
  note TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  paid_at TIMESTAMPTZ
);

-- 11. DÉPENSES OPÉRATIONNELLES
CREATE TABLE IF NOT EXISTS public.expenses (
  id TEXT PRIMARY KEY,
  category TEXT NOT NULL,
  label TEXT NOT NULL,
  amount_xof INTEGER NOT NULL CHECK (amount_xof > 0),
  order_id TEXT REFERENCES public.orders(id) ON DELETE SET NULL,
  reference TEXT NOT NULL UNIQUE,
  recorded_by TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 12. GRAND LIVRE FINANCIER IMMUABLE
CREATE TABLE IF NOT EXISTS public.financial_ledger (
  id TEXT PRIMARY KEY,
  direction TEXT NOT NULL CHECK (direction IN ('INFLOW', 'OUTFLOW', 'COMMITMENT')),
  entry_type TEXT NOT NULL,
  amount_xof INTEGER NOT NULL CHECK (amount_xof >= 0),
  reference TEXT NOT NULL,
  order_id TEXT,
  supplier_id TEXT,
  description TEXT NOT NULL,
  actor TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_ledger_created_at ON public.financial_ledger(created_at DESC);

-- 13. JOURNAL DES COMMUNICATIONS (WhatsApp / Téléphone / SMS)
CREATE TABLE IF NOT EXISTS public.communication_logs (
  id TEXT PRIMARY KEY,
  supplier_id TEXT NOT NULL REFERENCES public.suppliers(id),
  sub_order_id TEXT,
  channel TEXT NOT NULL,
  template_type TEXT NOT NULL,
  message TEXT NOT NULL,
  supplier_reply TEXT,
  reply_code TEXT,
  actor TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 14. JOURNAL D'AUDIT
CREATE TABLE IF NOT EXISTS public.audit_logs (
  id TEXT PRIMARY KEY,
  actor TEXT NOT NULL,
  role TEXT NOT NULL,
  action TEXT NOT NULL,
  entity_type TEXT NOT NULL,
  entity_id TEXT NOT NULL,
  summary TEXT NOT NULL,
  before_value TEXT,
  after_value TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 15. PARAMÈTRES CENTRALISÉS
CREATE TABLE IF NOT EXISTS public.app_settings (
  id TEXT PRIMARY KEY DEFAULT 'global',
  config JSONB NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- =============================================================================
-- ROW LEVEL SECURITY (RLS)
-- Activez toujours RLS sur les tables sensibles.
-- IMPORTANT : en production, remplacez les politiques de démarrage ci-dessous
-- par des règles basées sur auth.uid() et votre table user_roles, et utilisez
-- SUPABASE_SERVICE_ROLE_KEY uniquement côté serveur.
-- =============================================================================
ALTER TABLE public.categories ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.suppliers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.products ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.supplier_products ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.inventory_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.delivery_zones ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.couriers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.orders ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.supplier_orders ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.payments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.supplier_settlements ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.expenses ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.financial_ledger ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.communication_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.audit_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.app_settings ENABLE ROW LEVEL SECURITY;

-- Politiques temporaires de développement (pour permettre le démarrage immédiat
-- avec la clé publishable avant l'activation de Supabase Auth en Phase 8).
DO $$
DECLARE
  tbl TEXT;
BEGIN
  FOR tbl IN
    SELECT unnest(ARRAY[
      'categories','suppliers','products','supplier_products','inventory_events',
      'delivery_zones','couriers','orders','supplier_orders','payments',
      'supplier_settlements','expenses','financial_ledger','communication_logs',
      'audit_logs','app_settings'
    ])
  LOOP
    EXECUTE format('DROP POLICY IF EXISTS babisource_dev_all ON public.%I;', tbl);
    EXECUTE format('CREATE POLICY babisource_dev_all ON public.%I FOR ALL USING (true) WITH CHECK (true);', tbl);
  END LOOP;
END $$;
