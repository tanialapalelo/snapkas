package main

import (
	"context"
	"log"
	"net"
	"net/http"
	"os/exec"
	"strconv"
	"time"

	"snapkas/api/internal/auth"
	"snapkas/api/internal/claude"
	"snapkas/api/internal/config"
	"snapkas/api/internal/extraction"
	"snapkas/api/internal/goal"
	"snapkas/api/internal/httpx"
	"snapkas/api/internal/report"
	"snapkas/api/internal/transaction"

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
	if len(cfg.AllowedEmails) == 0 {
		log.Print("ALLOWED_EMAILS is empty: nobody can sign up")
	}
	accounts := auth.NewService(auth.NewRepository(pool), cfg.AllowedEmails, time.Now)
	guard := httpx.NewGuard(accounts)
	httpx.RegisterAuth(mux, accounts)
	service := transaction.NewService(transaction.NewRepository(pool))
	httpx.RegisterTransactions(mux, guard, service)
	httpx.RegisterGoals(mux, guard, goal.NewService(goal.NewRepository(pool)))
	var model interface {
		extraction.Extractor
		report.Writer
	} = extraction.Fake{}
	if !cfg.FakeExtractor {
		command, err := exec.LookPath("claude")
		if err != nil {
			log.Fatal("the claude command is not installed: install Claude Code, or set EXTRACTOR=fake")
		}
		model = claude.New(command)
	}
	budget := httpx.NewBudget()
	httpx.RegisterExtractions(mux, model, guard, service, budget)
	httpx.RegisterReports(mux, model, guard, service, budget)
	server := &http.Server{
		Addr: net.JoinHostPort(cfg.Host, strconv.Itoa(cfg.Port)),
		// Refuses writes that another website makes the browser send.
		Handler:           http.NewCrossOriginProtection().Handler(mux),
		ReadHeaderTimeout: readHeaderTimeout,
		ReadTimeout:       30 * time.Second,
		IdleTimeout:       2 * time.Minute,
	}
	if err := server.ListenAndServe(); err != nil {
		log.Fatal(err)
	}
}
