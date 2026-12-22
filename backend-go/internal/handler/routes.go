package handler

import (
	"encoding/json"
	"net/http"
	"time"

	"babisource-api/internal/config"
	"babisource-api/internal/domain"
	"babisource-api/internal/middleware"
)

type Server struct {
	cfg    config.Config
	auth   *middleware.Authenticator
	client *http.Client
}

func NewServer(cfg config.Config) *Server {
	return &Server{
		cfg:    cfg,
		auth:   middleware.NewAuthenticator(cfg),
		client: &http.Client{Timeout: 10 * time.Second},
	}
}

func writeJSON(w http.ResponseWriter, status int, payload any) {
	w.Header().Set("Content-Type", "application/json; charset=utf-8")
	w.WriteHeader(status)
	_ = json.NewEncoder(w).Encode(payload)
}

func (s *Server) proxySupabaseGET(table string, w http.ResponseWriter, r *http.Request) {
	if s.cfg.SupabaseURL == "" || s.cfg.SupabaseServiceRoleKey == "" {
		writeJSON(w, http.StatusServiceUnavailable, map[string]string{
			"error": "SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY non configurés.",
		})
		return
	}
	req, err := http.NewRequestWithContext(
		r.Context(),
		http.MethodGet,
		s.cfg.SupabaseURL+"/rest/v1/"+table+"?select=*",
		nil,
	)
	if err != nil {
		writeJSON(w, http.StatusInternalServerError, map[string]string{"error": "Requête invalide."})
		return
	}
	req.Header.Set("Authorization", "Bearer "+s.cfg.SupabaseServiceRoleKey)
	req.Header.Set("apikey", s.cfg.SupabaseServiceRoleKey)

	resp, err := s.client.Do(req)
	if err != nil {
		writeJSON(w, http.StatusBadGateway, map[string]string{"error": "Erreur de connexion Supabase."})
		return
	}
	defer resp.Body.Close()

	var data any
	if err := json.NewDecoder(resp.Body).Decode(&data); err != nil {
		writeJSON(w, http.StatusBadGateway, map[string]string{"error": "Réponse Supabase illisible."})
		return
	}
	writeJSON(w, resp.StatusCode, data)
}

func (s *Server) RegisterRoutes(mux *http.ServeMux) {
	mux.HandleFunc("GET /api/v1/health", func(w http.ResponseWriter, _ *http.Request) {
		writeJSON(w, http.StatusOK, map[string]any{
			"status":   "ok",
			"runtime":  "go",
			"currency": "XOF",
			"timezone": "Africa/Abidjan",
		})
	})

	mux.HandleFunc("GET /api/v1/auth/me", s.auth.RequirePermission("", func(w http.ResponseWriter, r *http.Request) {
		user := r.Context().Value(middleware.AuthUserKey)
		writeJSON(w, http.StatusOK, map[string]any{"authenticated": true, "user": user})
	}))

	// Routes back-office protégées par permission RBAC
	mux.HandleFunc("GET /api/v1/suppliers", s.auth.RequirePermission("suppliers", func(w http.ResponseWriter, r *http.Request) {
		s.proxySupabaseGET("suppliers", w, r)
	}))
	mux.HandleFunc("GET /api/v1/products", s.auth.RequirePermission("catalog", func(w http.ResponseWriter, r *http.Request) {
		s.proxySupabaseGET("products", w, r)
	}))
	mux.HandleFunc("GET /api/v1/offers", s.auth.RequirePermission("catalog", func(w http.ResponseWriter, r *http.Request) {
		s.proxySupabaseGET("supplier_products", w, r)
	}))
	mux.HandleFunc("GET /api/v1/orders", s.auth.RequirePermission("orders", func(w http.ResponseWriter, r *http.Request) {
		s.proxySupabaseGET("orders", w, r)
	}))
	mux.HandleFunc("GET /api/v1/suborders", s.auth.RequirePermission("orders", func(w http.ResponseWriter, r *http.Request) {
		s.proxySupabaseGET("supplier_orders", w, r)
	}))
	mux.HandleFunc("GET /api/v1/payments", s.auth.RequirePermission("finance", func(w http.ResponseWriter, r *http.Request) {
		s.proxySupabaseGET("payments", w, r)
	}))
	mux.HandleFunc("GET /api/v1/settlements", s.auth.RequirePermission("finance", func(w http.ResponseWriter, r *http.Request) {
		s.proxySupabaseGET("supplier_settlements", w, r)
	}))
	mux.HandleFunc("GET /api/v1/audit-logs", s.auth.RequirePermission("audit", func(w http.ResponseWriter, r *http.Request) {
		s.proxySupabaseGET("audit_logs", w, r)
	}))

	// Validation de transition de machine à états (référence métier pour les mutations Go)
	mux.HandleFunc("POST /api/v1/suborders/validate-transition", s.auth.RequirePermission("orders", func(w http.ResponseWriter, r *http.Request) {
		var body struct {
			FromStatus string `json:"fromStatus"`
			ToStatus   string `json:"toStatus"`
		}
		if err := json.NewDecoder(r.Body).Decode(&body); err != nil {
			writeJSON(w, http.StatusBadRequest, map[string]string{"error": "JSON invalide."})
			return
		}
		allowed := domain.CanTransition(body.FromStatus, body.ToStatus)
		writeJSON(w, http.StatusOK, map[string]any{"allowed": allowed})
	}))
}
