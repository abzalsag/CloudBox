package main

import (
	"CloudBox/internal/delivery/http/handler"
	"CloudBox/pkg/token"
	"go.uber.org/zap"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"time"
)

func TestAuthRoutes(t *testing.T) {
	// No DB needed: invalid requests must be rejected before the use case.
	r := newRouter(zap.NewNop(), handler.NewAuthHandler(nil), token.NewManager("test-only-secret", time.Minute))
	for _, tt := range []struct {
		method, path, body string
		status             int
	}{
		{"GET", "/health", "", 200},
		{"GET", "/api/v1/me", "", 401},
		{"POST", "/api/v1/auth/register", "{", 400},
		{"POST", "/api/v1/auth/login", "{", 400},
		{"POST", "/api/v1/auth/refresh", "{", 400},
		{"POST", "/api/v1/auth/logout", "{", 400},
		{"GET", "/api/v1/files", "", 404},
	} {
		w := httptest.NewRecorder()
		req := httptest.NewRequest(tt.method, tt.path, strings.NewReader(tt.body))
		req.Header.Set("Content-Type", "application/json")
		r.ServeHTTP(w, req)
		if w.Code != tt.status {
			t.Errorf("%s %s = %d; want %d", tt.method, tt.path, w.Code, tt.status)
		}
	}
	_ = http.MethodGet
}
