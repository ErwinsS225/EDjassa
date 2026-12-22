# PHASE 0 — AUDIT EXISTANT & PLAN DE MIGRATION (BabiSource)

> Référentiel : [`docs/PROMPT_MASTER.md`](./PROMPT_MASTER.md)  
> Date d'audit : 22 décembre 2026  
> Base analysée : dépôt actuel BabiSource (back-office dropshipping Côte d'Ivoire)

> **Décision ultérieure :** Express (`server/`) est le seul backend. Le module `/backend-go/` a été supprimé ; les mentions de Go ci-dessous sont historiques.

---

## 1. Stack réellement utilisée vs architecture cible

| Couche | Existant dans le dépôt | Cible (`PROMPT_MASTER.md` §3) | Écart / Décision |
| :--- | :--- | :--- | :--- |
| Frontend | React `19.0.1`, TypeScript `7.0.2`, Vite `8.3.0`, Tailwind CSS `4.3.3`, `lucide-react`, `recharts` | React + TypeScript + Tailwind CSS + Motion + PWA optionnelle | Ajouter `motion` (léger, `prefers-reduced-motion`). PWA en Phase 7+. |
| Backend métier | Node.js / Express (`tsx server.ts`, 1 734 lignes, 32 routes `/api/v1/*`) | Golang exclusivement (API REST modulaire, OpenAPI) | **Contrainte d'environnement critique** : Go n'est pas installé dans ce conteneur AI Studio (`command -v go` absent) et la prévisualisation exige `tsx server.ts` sur le port 3000. **Option recommandée** : modulariser le backend Node/Express par domaines immédiatement **et** générer un backend Golang miroir (`/backend-go/`) prêt pour le déploiement de production externe si confirmé. |
| Base de données | Supabase PostgreSQL (`dfhvunlunxvdleixcyoi.supabase.co`) + fallback local `data/store.json` | Supabase PostgreSQL + Supabase Auth + Supabase Storage + RLS strict + migrations versionnées | `usingServiceRole: true` détecté côté serveur, **mais `0/16` tables créées** (`status: schema_missing`). Exécuter `001_babisource_schema.sql` avant d'enchaîner les migrations Phase 1+. |
| Validation & Sécurité | `zod` côté API, `SUPABASE_SERVICE_ROLE_KEY` isolée côté serveur | Supabase Auth + RBAC granulaire (10 rôles) + RLS par rôle + `audit_logs` + transactions SQL `FOR UPDATE` | **Écart critique** : aucune authentification réelle active (`requireRole` lit `activeDemoRole`). |
| Tests & Docs API | Aucun test automatisé, pas d'OpenAPI | Tests unitaires, intégration, E2E (6 scénarios obligatoires §24) + OpenAPI | À introduire dès la Phase 1 (socle + scénarios métier). |

---

## 2. Inventaire du dépôt & dette de modularité

Total actuel : **10 977 lignes** (code + migration SQL).

### Fichiers dépassant la cible recommandée (100–230 lignes)

| Fichier | Lignes | Action recommandée (refactoring progressif) |
| :--- | ---: | :--- |
| `server.ts` | 1 734 | Découper en routes/contrôleurs/services par domaine (`suppliers`, `catalog`, `inventory`, `orders`, `logistics`, `finance`, `settings`, `supabase`). |
| `server/store.ts` | 1 620 | Isoler `seed.ts` (dev uniquement) de la couche repository PostgreSQL / fallback JSON. |
| `src/views/CatalogView.tsx` | 1 205 | Scinder en `ProductTable`, `ProductFormWizard`, `OfferManager`, `DuplicateChecker`, `CategoryManager`, `CustomerPreviewModal`. |
| `src/views/OrdersView.tsx` | 843 | Scinder en `OrdersTable`, `OrderCreateDrawer`, `SubOrderDetailDrawer`, `AssignmentModal`. |
| `server/supabase.ts` | 752 | Séparer le client, les mappers par domaine et les opérations SQL transactionnelles. |
| `src/views/SuppliersView.tsx` | 696 | Scinder en `SuppliersTable`, `SupplierFormDrawer`, `SupplierDetailDrawer`. |
| `shared/types.ts` | 628 | Découper en modules `shared/types/*.ts` (domaines) + `shared/constants.ts`. |
| `src/views/FinanceView.tsx` | 626 | Scinder en `FinanceKpis`, `PaymentsTable`, `SettlementsPanel`, `ExpensesPanel`, `LedgerTable`. |
| `server/engine.ts` | 549 | Découper en `duplicates.ts`, `scoring.ts`, `inventory.ts`, `whatsapp.ts`, `analytics.ts`. |
| `src/views/DashboardView.tsx` | 347 | Extraire les cartes KPI et graphiques dans `src/components/dashboard/`. |
| `src/views/LogisticsView.tsx` | 337 | Extraire `CouriersPanel` et `ZonesTable`. |
| `src/views/SettingsView.tsx` | 308 | Extraire `SupabaseStatusCard`, `RolesMatrix`, `AuditLogTable`. |
| `src/App.tsx` | 303 | Extraire la `Sidebar`, le `TopHeader` (avec recherche globale `Cmd+K` / breadcrumbs) et le hook de données `useWorkspace`. |

### Composants déjà modulaires
- `src/components/ModalDrawer.tsx` (113 lignes)
- `src/components/StatusText.tsx` (99 lignes)
- `src/components/WhatsAppModal.tsx` (214 lignes)
- `src/components/Toast.tsx` (50 lignes)

### Dépendances inutilisées détectées
- `@google/genai` : présent dans `package.json` (template initial), non utilisé dans le code. À conserver uniquement si une fonction IA est demandée, sinon à retirer en Phase 1.
- `autoprefixer` : redondant avec `@tailwindcss/vite` v4 (peut être nettoyé en Phase 1).

---

## 3. Audit base de données (`001_babisource_schema.sql`)

### Tables existantes dans la migration (16)
`categories`, `suppliers`, `products`, `supplier_products`, `inventory_events`, `delivery_zones`, `couriers`, `orders`, `supplier_orders`, `payments`, `supplier_settlements`, `expenses`, `financial_ledger`, `communication_logs`, `audit_logs`, `app_settings`.

**Statut distant** : `0/16` tables déployées sur `dfhvunlunxvdleixcyoi.supabase.co`.

### Tables manquantes vs modèle cible (§19)
À ajouter par migrations versionnées (`002_*.sql`, `003_*.sql`, ...) **uniquement lorsqu'elles sont exploitées par une fonctionnalité réelle** :
- **Auth & RBAC** : `profiles`, `roles`, `permissions`, `user_roles`, `role_permissions`.
- **Fournisseurs** : `supplier_documents`, `supplier_notes`, `supplier_categories`.
- **Catalogue** : `brands`, `product_variants` (extraire du JSONB `products.variants`), `product_images` (métadonnées Supabase Storage + autorisation commerciale + ordre), `product_reviews` (Phase 7).
- **Commandes & Stocks** : `order_items`, `supplier_order_items`, `order_status_history`, `stock_reservations`.
- **Logistique** : `shipments`, `proof_of_delivery` (code OTP / justificatif).
- **Finance** : `refunds`, `settlement_items`, `payment_transactions`.
- **Communication & Marketing** : `message_templates`, `notifications`, `promotions`, `coupons` (Phase 7).

---

## 4. Audit de sécurité (risques prioritaires)

1. **[CRITIQUE] Absence d'authentification réelle** : `requireRole()` s'appuie sur `state.settings.activeDemoRole` (modifiable par `PATCH /api/v1/settings`). **Correctif Phase 1** : intégrer Supabase Auth + vérification JWT côté serveur + lecture du rôle depuis `user_roles`.
2. **[CRITIQUE] Politique RLS permissive** : `babisource_dev_all FOR ALL USING (true) WITH CHECK (true)` sur les 16 tables dans `001_babisource_schema.sql`. **Correctif Phase 1** : remplacer par des politiques RLS strictes basées sur `auth.uid()` et les rôles (isolation complète par `supplier_id`, `courier_id`, `customer_id`).
3. **[ÉLEVÉ] Routes sensibles sans garde `requireRole`** :
   - `POST /api/v1/suppliers/:id/notes`
   - `POST /api/v1/inventory/sweep-stale`
   - `POST /api/v1/communications/log`
   - `PATCH /api/v1/settings`
   - `POST /api/v1/supabase/sync`
   - `POST /api/v1/demo/reset` (à bloquer hors environnement de développement).
4. **[ÉLEVÉ] Synchronisation full-state sans verrou SQL** : `syncStateToSupabase()` upsert l'ensemble des collections depuis la mémoire. En multi-instances, cela expose à des conflits sur les réservations de stock et règlements. **Correctif** : requêtes SQL ciblées / fonctions RPC PostgreSQL transactionnelles (`FOR UPDATE`) pour `confirm & reserve`, `collect COD` et `create settlement`.
5. **[OK] Protection des secrets** : `SUPABASE_SERVICE_ROLE_KEY` n'est référencée que dans `server/supabase.ts` (absente de `src/`).

---

## 5. État fonctionnel par phase (§25)

| Phase | Couverture actuelle | Ce qui manque pour validation complète |
| :--- | :--- | :--- |
| **0 — Audit & Planification** | ✅ Terminée (ce document + `docs/PROMPT_MASTER.md`) | Validation des choix structurants (Go vs Express, Auth). |
| **1 — Socle technique** | 🟡 Partielle (Supabase client + env + tokens CSS) | Exécuter migration SQL `001`, migrer vers Supabase Auth + RBAC réel + RLS strict, modulariser `server.ts`, ajouter OpenAPI + `motion`. |
| **2 — Back-Office SuperAdmin** | 🟢 Avancée (Dashboard, CRM fournisseurs 3 modes, catégories, paramètres, audit) | Recherche globale (`Cmd+K`), gestion réelle des utilisateurs/rôles, breadcrumbs, modularisation vues. |
| **3 — Catalogue & Stocks** | 🟢 Avancée (3 entités séparées, détection doublons, péremption stock, preview client sans prix d'achat) | Import/export CSV/Excel, upload multiple Supabase Storage (optimisation WebP), actions groupées prix/stocks, table `brands`, contrôle lot/péremption cosmétique. |
| **4 — Moteur dropshipping** | 🟢 Avancée (`MANUAL`/`PRIORITY`/`AUTO_SCORE`, failover, WhatsApp assisté) | Verrouillage transactionnel PostgreSQL (`SELECT ... FOR UPDATE`), journalisation complète des attributions en base. |
| **5 — Commandes & Logistique** | 🟡 Partielle (split multi-fournisseurs, machine à états, zones Abidjan, livreurs) | Preuve de livraison obligatoire (code OTP), échecs de livraison, workflow complet de retours (`RETURN_REQUESTED`/`RETURNED`/`REFUNDED`). |
| **6 — Finance** | 🟢 Avancée (entiers XOF, COD attendu/encaissé, anti-double règlement, grand livre, export CSV) | Remboursements, rapprochement détaillé, séparation stricte démo/prod. |
| **7 — Boutique publique** | ⚪ Non démarrée (aperçu fiche produit uniquement) | Accueil, catalogue filtrable, recherche, panier, checkout sans compte, suivi commande, compte client. |
| **8 — Portails Fournisseur & Livreur** | ⚪ Non démarrée | Espaces optionnels isolés par RLS (`SUPPLIER`, `COURIER`). |
| **9 — Tests & Mise en prod** | ⚪ Non démarrée | Tests unitaires/intégration/E2E des 6 scénarios §24, monitoring structuré, sauvegardes, documentation de déploiement. |

---

## 6. Plan d'exécution recommandé (sans casser l'existant)

1. **Immédiat — Déploiement schéma Supabase** : exécuter `001_babisource_schema.sql` dans Supabase SQL Editor (puis initialiser ou connecter les données).
2. **Phase 1 — Sécurité & modularité** :
   - Installer `motion`, nettoyer les dépendances inutilisées si confirmé.
   - Ajouter la migration `002_auth_rbac_rls.sql` (tables RBAC + politiques RLS strictes) et brancher Supabase Auth + JWT sur toutes les routes API (protéger les 6 routes non gardées, désactiver `/api/v1/demo/reset` en prod).
   - Découper `server.ts`, `server/store.ts` et `shared/types.ts` par domaines métier et documenter l'API (OpenAPI 3.1).
   - *(Option selon décision utilisateur)* : créer le module Golang `/backend-go/` équivalent pour le déploiement externe de production tout en gardant le serveur Express compatible avec l'environnement de prévisualisation AI Studio.
3. **Phases 2 à 6 — Finalisation Back-Office & moteur dropshipping** : modulariser les vues (`CatalogView`, `OrdersView`, `SuppliersView`, `FinanceView`), ajouter recherche globale (`Cmd+K`), import/export CSV + Supabase Storage, preuve de livraison OTP, workflow retours et remboursements, et fonctions SQL transactionnelles (`FOR UPDATE`).
4. **Phases 7 à 9 — Boutique publique, portails optionnels & tests** : implémenter la boutique publique, les portails `DIGITAL_PORTAL`/`COURIER`, et les tests automatisés couvrant les 6 scénarios obligatoires (§24).
