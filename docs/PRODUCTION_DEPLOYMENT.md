# Guide de mise en production — BabiSource

## 1. Architecture cible
- **Frontend**: React 19 + Vite 8 + Tailwind CSS v4 (compilé dans `/dist`).
- **Backend API**: Express (`server.ts`, port `3000` en dev, `PORT` en prod), `x-powered-by` désactivé, en-têtes `nosniff` et `Referrer-Policy`.
- **Base de données cible**: Supabase PostgreSQL avec Row Level Security (RLS), RPC atomiques `SELECT ... FOR UPDATE`, et Supabase Storage pour les médias produits et preuves de livraison.
- **Surfaces applicatives**:
  - `/` — Boutique publique (commande invité autorisée sans compte).
  - `/webmaster` — Back-office opérationnel RBAC (équipe interne).
  - `/fournisseur` — Portail fournisseur isolé (`SUPPLIER`).
  - `/livreur` — Portail livreur mobile-first isolé (`COURIER`).

---

## 2. Ordre obligatoire des migrations SQL (Supabase > SQL Editor)
Exécuter strictement dans l'ordre :
1. `001_babisource_schema.sql` — Schéma principal (fournisseurs, produits, offres, commandes, sous-commandes, paiements, règlements, grand livre, audit).
2. `002_auth_rbac_rls.sql` — Tables `profiles`, `roles`, `user_roles`, helpers `has_role()` et politiques RLS back-office.
3. `003_catalog_brands_and_atomic_rpcs.sql` — Table `brands`, variantes normalisées, bucket Storage et RPC atomiques `SELECT ... FOR UPDATE` (`assign_suborder_atomic`, `confirm_suborder_atomic`, `reject_suborder_atomic`, `cancel_suborder_atomic`, `deliver_suborder_atomic`).
4. `004_aftersales_refunds_reconciliation.sql` — Colonnes SAV/retours/litiges/preuves, tables `refunds` et `reconciliations`.
5. `005_portals_rls_isolation.sql` — Rattachement `profiles.supplier_id` / `profiles.courier_id`, rôles `SUPPLIER` / `COURIER`, fonctions `current_supplier_id()` / `current_courier_id()` et politiques RLS strictes sur `supplier_products`, `supplier_orders` et `supplier_settlements`.

---

## 3. Variables d'environnement & séparation démo/production
Configurer côté serveur (ne jamais commiter de secrets) :
- `APP_ENV=production` — Désactive les données de démonstration et bloque `POST /api/v1/demo/reset`.
- `NODE_ENV=production`
- `SESSION_SECRET=<chaîne aléatoire 64+ caractères hex>` — Indispensable pour stabiliser la signature HMAC des sessions en cas de redémarrage.
- `VITE_SUPABASE_URL=https://<project>.supabase.co`
- `VITE_SUPABASE_PUBLISHABLE_KEY=<clé publique publishable>`
- `SUPABASE_SERVICE_ROLE_KEY=<clé secrète serveur uniquement>`

Vérifier que le fichier `.env` n'est jamais versionné et que `SUPABASE_SERVICE_ROLE_KEY` n'est jamais exposé au bundle client.

---

## 4. Sauvegardes, reprise et surveillance
- **Sauvegardes PostgreSQL**: Activer les sauvegardes quotidiennes automatiques + Point-In-Time Recovery (PITR) dans Supabase. Tester une restauration sur un projet staging au moins une fois par trimestre.
- **Export périodique de contrôle**: Exporter régulièrement le grand livre CSV (`Finance > Export CSV`, protégé contre l'injection de formules) et le journal d'audit (`Paramètres > Journal d'audit`).
- **Endpoint de santé**: Monitorer `GET /api/v1/health` (statut `ok`, `environment`, `supabaseActive`, devise `XOF`, fuseau `Africa/Abidjan`).
- **Hygiène des stocks**: Exécuter quotidiennement `POST /api/v1/inventory/sweep-stale` pour repasser automatiquement en `TO_CONFIRM` les offres dont la validité est dépassée.

---

## 5. Performance, cache et médias
- **Compression côté client**: Les photos produits et preuves de livraison sont redimensionnées et compressées en **WebP/AVIF** (max `1200px`) avant envoi, limitées à `3 Mo` et vérifiées par signature binaire (magic bytes) côté serveur.
- **Stockage média**: Servir les images depuis Supabase Storage (CDN) en production ; le fallback local `/uploads` applique un cache HTTP `maxAge: 7d`.
- **Bundle**: `npm run build` génère un bundle SPA optimisé dans `/dist`. Activer la compression Brotli/Gzip sur le reverse proxy (Nginx / Cloudflare / Caddy).

---

## 6. Check-list sécurité avant ouverture publique
- [ ] `APP_ENV=production` et `SESSION_SECRET` unique défini.
- [ ] Migrations `001` → `005` exécutées et `supabaseActive: true` sur `/api/v1/health`.
- [ ] Aucun compte `ADMIN` ou `SUPER_ADMIN` avec mot de passe faible.
- [ ] Vérifier que les comptes `SUPPLIER` et `COURIER` reçoivent `403` sur `/api/v1/bootstrap`, `/api/v1/dashboard`, `/api/v1/suborders/:id/candidates` et `/api/v1/communications/preview`.
- [ ] Suite automatisée des 6 scénarios exécutée et verte : `npm test`.
- [ ] Vérification statique et compilation vertes : `npm run lint && npm run build`.
- [ ] HTTPS obligatoire sur le domaine public et sauvegardes Supabase actives.
