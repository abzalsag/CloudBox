package main

import (
	"io"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
)

func TestGatewayForwardsAPI(t *testing.T) {
	upstream := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.Method != http.MethodPost || r.URL.RequestURI() != "/api/v1/auth/login?x=1" {
			t.Errorf("unexpected request %s %s", r.Method, r.URL.RequestURI())
		}
		if r.Header.Get("Authorization") != "Bearer example" {
			t.Error("authorization was not forwarded")
		}
		body, _ := io.ReadAll(r.Body)
		if string(body) != "example" {
			t.Errorf("unexpected body %q", body)
		}
		w.Header().Set("Content-Type", "application/json")
		w.WriteHeader(http.StatusCreated)
		_, _ = w.Write([]byte("{}"))
	}))
	defer upstream.Close()
	h, err := newGateway(upstream.URL)
	if err != nil {
		t.Fatal(err)
	}
	req := httptest.NewRequest(http.MethodPost, "/api/v1/auth/login?x=1", strings.NewReader("example"))
	req.Header.Set("Authorization", "Bearer example")
	w := httptest.NewRecorder()
	h.ServeHTTP(w, req)
	if w.Code != 201 || w.Body.String() != "{}" || w.Header().Get("Content-Type") != "application/json" {
		t.Fatalf("unexpected response %d %s", w.Code, w.Body.String())
	}
}

func TestGatewayHealthAnd404(t *testing.T) {
	h, err := newGateway("http://127.0.0.1:8080")
	if err != nil {
		t.Fatal(err)
	}
	for _, tt := range []struct {
		path   string
		status int
	}{
		{"/health", 200}, {"/unknown", 404},
	} {
		w := httptest.NewRecorder()
		h.ServeHTTP(w, httptest.NewRequest(http.MethodGet, tt.path, nil))
		if w.Code != tt.status {
			t.Errorf("%s: %d", tt.path, w.Code)
		}
	}
}

func TestInvalidUpstream(t *testing.T) {
	for _, upstream := range []string{"", "localhost:8080", "ftp://example.com", "http://example.com/path", "http://a:b@example.com"} {
		if _, err := newGateway(upstream); err == nil {
			t.Errorf("accepted invalid upstream %q", upstream)
		}
	}
}

func TestGatewayAuthRouting(t *testing.T) {
	backend := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) { _, _ = w.Write([]byte("storage")) }))
	defer backend.Close()
	auth := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) { _, _ = w.Write([]byte("auth")) }))
	defer auth.Close()
	h, err := newGateway(backend.URL, auth.URL)
	if err != nil {
		t.Fatal(err)
	}
	for _, tt := range []struct{ path, want string }{
		{"/api/v1/auth/login", "auth"}, {"/api/v1/me", "auth"}, {"/api/v1/files", "storage"},
	} {
		w := httptest.NewRecorder()
		h.ServeHTTP(w, httptest.NewRequest("GET", tt.path, nil))
		if w.Body.String() != tt.want {
			t.Errorf("%s got %q", tt.path, w.Body.String())
		}
	}
}
