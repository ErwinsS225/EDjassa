package middleware

import (
	"context"
	"encoding/json"
	"net/http"
	"net/url"
	"strings"
	"time"

	"babisource-api/internal/config"
	"babisource-api/internal/domain"
)

type ctxKey string

const AuthUserKey ctxKey = "auth_user"

type AuthUser struct {
	ID    string          `json:"userId"`
	Email string          `json:"email"`
	Role  domain.RoleCode `json:"role"`
}

type Authenticator struct {
	cfg    config.Config
	client *http.Client
}

func NewAuthenticator(cfg config.Config) *Authenticator {
	return &Authenticator{
		cfg:    cfg,
		client: &http.Client{Timeout: 8 * time.Second},
	}
}

func (a *Authenticator) resolveSupabaseUser(ctx context.Context, bearer string) (*AuthUser, error) {
	req, err := http.NewRequestWithContext(ctx, http.MethodGet, a.cfg.SupabaseURL+"/auth/v1/user", nil)
	if err != nil {
		return nil, err
	}
	req.Header.Set("Authorization", "Bearer "+bearer)
	req.Header.Set("apikey", a.cfg.SupabaseServiceRoleKey)

	resp, err := a.client.Do(req)
	if err != nil || resp.StatusCode != http.StatusOK {
		return nil, http.ErrNoCookie
	}
	defer resp.Body.Close()

	var payload struct {
		ID    string `json:"id"`
		Email string `json:"email"`
	}
	if err := json.NewDecoder(resp.Body).Decode(&payload); err != nil || payload.ID == "" {
		return nil, http.ErrNoCookie
	}

	roleURL := a.cfg.SupabaseURL + "/rest/v1/user_roles?select=role_code&user_id=eq." + url.QueryEscape(payload.ID)
	rReq, err := http.NewRequestWithContext(ctx, http.MethodGet, roleURL, nil)
	if err != nil {
		return nil, err
	}
	rReq.Header.Set("Authorization", "Bearer "+a.cfg.SupabaseServiceRoleKey)
	rReq.Header.Set("apikey", a.cfg.SupabaseServiceRoleKey)

	rResp, err := a.client.Do(rReq)
	if err != nil || rResp.StatusCode != http.StatusOK {
		return nil, http.ErrNoCookie
	}
	defer rResp.Body.Close()

	var rows []struct {
		RoleCode domain.RoleCode `json:"role_code"`
	}
	if err := json.NewDecoder(rResp.Body).Decode(&rows); err != nil || len(rows) == 0 {
		return nil, http.ErrNoCookie
	}

	return &AuthUser{
		ID:    payload.ID,
		Email: payload.Email,
		Role:  rows[0].RoleCode,
	}, nil
}

func (a *Authenticator) RequirePermission(perm string, next http.HandlerFunc) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		authHeader := r.Header.Get("Authorization")
		if !strings.HasPrefix(authHeader, "Bearer ") {
			http.Error(w, `{"error":"Authentification requise."}`, http.StatusUnauthorized)
			return
		}
		token := strings.TrimSpace(strings.TrimPrefix(authHeader, "Bearer "))
		user, err := a.resolveSupabaseUser(r.Context(), token)
		if err != nil {
			http.Error(w, `{"error":"Session Supabase invalide ou rôle non attribué."}`, http.StatusUnauthorized)
			return
		}
		if perm != "" && !domain.HasPermission(user.Role, perm) {
			http.Error(w, `{"error":"Action refusée pour ce rôle."}`, http.StatusForbidden)
			return
		}
		ctx := context.WithValue(r.Context(), AuthUserKey, user)
		next(w, r.WithContext(ctx))
	}
}
