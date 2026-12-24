package main

import (
	"context"
	"errors"
	"fmt"
	"log"
	"net/http"
	"net/http/httputil"
	"net/url"
	"os"
	"os/signal"
	"syscall"
	"time"
)

func getenv(key, fallback string) string {
	if value := os.Getenv(key); value != "" {
		return value
	}
	return fallback
}

func newProxy(upstream string) (*httputil.ReverseProxy, error) {
	target, err := url.Parse(upstream)
	if err != nil || target.Host == "" || (target.Scheme != "http" && target.Scheme != "https") ||
		target.User != nil || target.RawQuery != "" || target.Fragment != "" || (target.Path != "" && target.Path != "/") {
		return nil, fmt.Errorf("CLOUDBOX_UPSTREAM must be an HTTP(S) origin")
	}

	proxy := &httputil.ReverseProxy{
		Rewrite: func(req *httputil.ProxyRequest) {
			req.SetURL(target)
			req.SetXForwarded()
		},
	}
	return proxy, nil
}

func newGateway(upstream string, authUpstream ...string) (http.Handler, error) {
	proxy, err := newProxy(upstream)
	if err != nil {
		return nil, err
	}
	mux := http.NewServeMux()
	if len(authUpstream) > 0 && authUpstream[0] != "" {
		authProxy, err := newProxy(authUpstream[0])
		if err != nil {
			return nil, fmt.Errorf("AUTH_UPSTREAM: %w", err)
		}
		mux.Handle("/api/v1/auth/", authProxy)
		mux.Handle("/api/v1/me", authProxy)
	}
	mux.HandleFunc("GET /health", func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Content-Type", "application/json")
		w.Header().Set("Cache-Control", "no-store")
		_, _ = w.Write([]byte("{\"status\":\"ok\",\"service\":\"gateway\"}\n"))
	})
	mux.Handle("/api/v1/", proxy)
	return mux, nil
}

func main() {
	h, err := newGateway(getenv("CLOUDBOX_UPSTREAM", "http://127.0.0.1:8080"), os.Getenv("AUTH_UPSTREAM"))
	if err != nil {
		log.Fatal(err)
	}
	srv := &http.Server{
		Addr:              getenv("GATEWAY_ADDR", "127.0.0.1:8081"),
		Handler:           h,
		ReadHeaderTimeout: 10 * time.Second,
		IdleTimeout:       60 * time.Second,
	}
	ctx, stop := signal.NotifyContext(context.Background(), os.Interrupt, syscall.SIGTERM)
	defer stop()
	go func() {
		<-ctx.Done()
		shutdownCtx, cancel := context.WithTimeout(context.Background(), 10*time.Second)
		defer cancel()
		if err := srv.Shutdown(shutdownCtx); err != nil {
			log.Printf("shutdown: %v", err)
		}
	}()
	log.Printf("CloudBox gateway listening on %s", srv.Addr)
	if err := srv.ListenAndServe(); err != nil && !errors.Is(err, http.ErrServerClosed) {
		log.Fatal(err)
	}
}
