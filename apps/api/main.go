package main

import (
	"context"
	"log"
	"net/http"
	"strconv"
	"time"

	"snapkas/api/internal/config"
	"snapkas/api/internal/httpx"
	"snapkas/api/internal/transaction"

	"github.com/jackc/pgx/v5/pgxpool"
)

// readHeaderTimeout stops a slow client from holding a connection open.
const readHeaderTimeout = 10 * time.Second

// devUserID is the seeded user every request acts as until accounts exist.
const devUserID = "00000000-0000-4000-8000-000000000001"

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
	httpx.RegisterTransactions(mux, transaction.NewService(transaction.NewRepository(pool)), devUserID)
	server := &http.Server{
		Addr:              ":" + strconv.Itoa(cfg.Port),
		Handler:           mux,
		ReadHeaderTimeout: readHeaderTimeout,
	}
	if err := server.ListenAndServe(); err != nil {
		log.Fatal(err)
	}
}
