package main

import (
	"context"
	"log"
	"net/http"
	"os/exec"
	"strconv"
	"time"

	"snapkas/api/internal/claude"
	"snapkas/api/internal/config"
	"snapkas/api/internal/extraction"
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
	service := transaction.NewService(transaction.NewRepository(pool))
	httpx.RegisterTransactions(mux, service, devUserID)
	var extractor extraction.Extractor = extraction.Fake{}
	if !cfg.FakeExtractor {
		command, err := exec.LookPath("claude")
		if err != nil {
			log.Fatal("the claude command is not installed: install Claude Code, or set EXTRACTOR=fake")
		}
		extractor = claude.New(command)
	}
	httpx.RegisterExtractions(mux, extractor, service, devUserID)
	server := &http.Server{
		Addr:              ":" + strconv.Itoa(cfg.Port),
		Handler:           mux,
		ReadHeaderTimeout: readHeaderTimeout,
	}
	if err := server.ListenAndServe(); err != nil {
		log.Fatal(err)
	}
}
