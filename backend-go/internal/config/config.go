package config

import (
	"os"
	"strings"
)

type Config struct {
	Port                   string
	SupabaseURL            string
	SupabaseServiceRoleKey string
	AllowedOrigin          string
}

func Load() Config {
	port := os.Getenv("PORT")
	if port == "" {
		port = "8080"
	}
	sbURL := strings.TrimRight(os.Getenv("SUPABASE_URL"), "/")
	if sbURL == "" {
		sbURL = strings.TrimRight(os.Getenv("VITE_SUPABASE_URL"), "/")
	}
	return Config{
		Port:                   port,
		SupabaseURL:            sbURL,
		SupabaseServiceRoleKey: os.Getenv("SUPABASE_SERVICE_ROLE_KEY"),
		AllowedOrigin:          os.Getenv("ALLOWED_ORIGIN"),
	}
}
