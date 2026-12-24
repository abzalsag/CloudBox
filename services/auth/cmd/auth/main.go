package main

import (
	"context"
	"errors"
	"log"
	"net/http"
	"os"
	"os/signal"
	"syscall"
	"time"

	"github.com/gin-gonic/gin"
	"github.com/jackc/pgx/v5/pgxpool"
	"go.uber.org/zap"

	"CloudBox/internal/config"
	"CloudBox/internal/delivery/http/handler"
	"CloudBox/internal/delivery/http/middleware"
	"CloudBox/internal/repository/postgres"
	"CloudBox/internal/usecase/auth"
	"CloudBox/pkg/hasher"
	"CloudBox/pkg/logger"
	"CloudBox/pkg/token"
)

func newRouter(l *zap.Logger, h *handler.AuthHandler, parser middleware.TokenParser) *gin.Engine {
	r := gin.New()
	// Never trust arbitrary X-Forwarded-For supplied by a client.
	_ = r.SetTrustedProxies(nil)
	r.Use(gin.Recovery(), middleware.Logger(l))
	r.GET("/health", func(c *gin.Context) {
		c.JSON(http.StatusOK, gin.H{"status": "ok", "service": "auth"})
	})
	g := r.Group("/api/v1/auth")
	g.POST("/register", h.Register)
	g.POST("/login", h.Login)
	g.POST("/refresh", h.Refresh)
	g.POST("/logout", h.Logout)
	r.GET("/api/v1/me", middleware.Auth(parser), h.Me)
	return r
}

func main() {
	cfg, err := config.Load()
	if err != nil {
		log.Fatal(err)
	}
	l, err := logger.New(cfg.Env)
	if err != nil {
		log.Fatal(err)
	}
	defer func() { _ = l.Sync() }()
	ctx, stop := signal.NotifyContext(context.Background(), os.Interrupt, syscall.SIGTERM)
	defer stop()

	pool, err := pgxpool.New(ctx, cfg.DatabaseURL)
	if err != nil {
		l.Fatal("db connect", zap.Error(err))
	}
	defer pool.Close()
	if err = pool.Ping(ctx); err != nil {
		l.Fatal("db ping", zap.Error(err))
	}
	store := postgres.NewStore(pool)
	manager := token.NewManager(cfg.JWTSecret, cfg.AccessTTL)
	uc := auth.NewUsecase(postgres.NewUserRepo(store), postgres.NewRefreshTokenRepo(store), store,
		hasher.Bcrypt{}, manager, cfg.AccessTTL, cfg.RefreshTTL)
	if cfg.Env == "prod" {
		gin.SetMode(gin.ReleaseMode)
	}
	addr := os.Getenv("AUTH_ADDR")
	if addr == "" {
		addr = "127.0.0.1:8082"
	}
	srv := &http.Server{Addr: addr, Handler: newRouter(l, handler.NewAuthHandler(uc), manager),
		ReadHeaderTimeout: 10 * time.Second, IdleTimeout: 60 * time.Second}
	go func() {
		<-ctx.Done()
		shutdown, cancel := context.WithTimeout(context.Background(), 10*time.Second)
		defer cancel()
		if err := srv.Shutdown(shutdown); err != nil {
			l.Error("shutdown", zap.Error(err))
		}
	}()
	l.Info("auth service started", zap.String("addr", addr))
	if err := srv.ListenAndServe(); err != nil && !errors.Is(err, http.ErrServerClosed) {
		l.Fatal("http server", zap.Error(err))
	}
}
