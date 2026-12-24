package main

import (
	"context"
	"log"
	"net/http"
	"strconv"
	"time"

	"snapkas/api/internal/config"
	"snapkas/api/internal/httpx"

	"github.com/jackc/pgx/v5/pgxpool"
)

// readHeaderTimeout stops a slow client from holding a connection open.
const readHeaderTimeout = 10 * time.Second

func main() {
	cfg, err := config.Load()
	if err != nil {
		log.Fatal(err)
	}

	pool, err := pgxpool.New(context.Background(), cfg.DatabaseURL)
	if err != nil {
		log.Fatal(err)
	}
	defer pool.Close()

	mux := http.NewServeMux()
	mux.Handle("GET /health", httpx.HealthHandler(pool))
	server := &http.Server{
		Addr:              ":" + strconv.Itoa(cfg.Port),
		Handler:           mux,
		ReadHeaderTimeout: readHeaderTimeout,
	}
	if err := server.ListenAndServe(); err != nil {
		log.Fatal(err)
	}
}
