# BabiSource — Backend Golang (Exportable Production)

Backend API REST modulaire en **Go 1.22+** aligné sur l'architecture cible de `docs/PROMPT_MASTER.md` (§3 & §20) et connecté directement à **Supabase PostgreSQL + Supabase Auth** (migrations `001_babisource_schema.sql` et `002_auth_rbac_rls.sql`).

> **Note environnement AI Studio** : l'aperçu AI Studio exécute le serveur Node.js/Express (`server.ts`) car Go n'est pas installé dans le conteneur. Ce dossier `/backend-go/` est conçu pour votre déploiement externe (Cloud Run, VPS, Docker, Railway, Fly.io).

## Variables d'environnement

```bash
PORT=8080
SUPABASE_URL=https://VOTRE_PROJET.supabase.co
SUPABASE_SERVICE_ROLE_KEY=votre_cle_service_role_serveur
ALLOWED_ORIGIN=https://app.babisource.ci
```

## Démarrage local

```bash
cd backend-go
go run ./cmd/api
```

## Build Docker

```bash
docker build -t babisource-api ./backend-go
docker run -p 8080:8080 --env-file .env babisource-api
```

## Architecture

- `cmd/api/main.go` : serveur HTTP, CORS restreint, en-têtes sécurité, arrêt gracieux.
- `internal/config/` : chargement typé de la configuration.
- `internal/domain/` : modèles entiers FCFA (XOF), rôles RBAC et machine à états des sous-commandes.
- `internal/middleware/` : vérification réelle des JWT **Supabase Auth** (`/auth/v1/user`) + contrôle de rôle via `public.user_roles`.
- `internal/handler/` : handlers REST `/api/v1/*` avec proxy PostgreSQL PostgREST paramétré (pas de concaténation SQL).
