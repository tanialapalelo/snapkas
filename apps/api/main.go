package main

import (
	"context"
	"log"
	"net/http"
	"snapkas/api/internal/config"
	"snapkas/api/internal/httpx"
	"strconv"

	"github.com/jackc/pgx/v5/pgxpool"
)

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
	mux.Handle("/health", httpx.HealthHandler(pool))
	err = http.ListenAndServe(":"+strconv.Itoa(cfg.Port), mux)
	if err != nil {
		log.Fatal(err)
	}
}
