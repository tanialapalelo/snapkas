package main

import (
	"context"
	"errors"
	"flag"
	"fmt"
	"log"
	"net"
	"net/http"
	"os"
	"os/exec"
	"os/signal"
	"strconv"
	"syscall"
	"time"

	"snapkas/api/internal/auth"
	"snapkas/api/internal/claude"
	"snapkas/api/internal/config"
	"snapkas/api/internal/extraction"
	"snapkas/api/internal/goal"
	"snapkas/api/internal/httpx"
	"snapkas/api/internal/report"
	"snapkas/api/internal/transaction"
	"snapkas/api/migrations"

	"github.com/jackc/pgx/v5/pgxpool"
)

const (
	// readHeaderTimeout stops a slow client from holding a connection open.
	readHeaderTimeout = 10 * time.Second
	// shutdownTimeout lets a save finish when the app is stopped.
	shutdownTimeout = 10 * time.Second
	healthTimeout   = 3 * time.Second
)

func main() {
	healthcheck := flag.Bool("healthcheck", false, "ask the running app whether it is healthy, for the container")
	reset := flag.String("reset-password", "", "give the account with this `email` a new random password and print it")
	flag.Parse()

	cfg, err := config.Load()
	if err != nil {
		log.Fatal(err)
	}
	switch {
	case *healthcheck:
		err = checkHealth(cfg)
	case *reset != "":
		err = resetPassword(cfg, *reset)
	default:
		err = serve(cfg)
	}
	if err != nil {
		log.Fatal(err)
	}
}

func serve(cfg config.Config) error {
	ctx, stop := signal.NotifyContext(context.Background(), os.Interrupt, syscall.SIGTERM)
	defer stop()

	pool, err := pgxpool.New(ctx, cfg.DatabaseURL)
	if err != nil {
		return err
	}
	defer pool.Close()
	if err := migrations.Up(ctx, pool); err != nil {
		return err
	}

	handler, err := routes(cfg, pool)
	if err != nil {
		return err
	}
	server := &http.Server{
		Addr: net.JoinHostPort(cfg.Host, strconv.Itoa(cfg.Port)),
		// Refuses writes that another website makes the browser send.
		Handler:           http.NewCrossOriginProtection().Handler(handler),
		ReadHeaderTimeout: readHeaderTimeout,
		ReadTimeout:       30 * time.Second,
		IdleTimeout:       2 * time.Minute,
	}
	failed := make(chan error, 1)
	go func() { failed <- server.ListenAndServe() }()
	select {
	case err := <-failed:
		return err
	case <-ctx.Done():
		grace, cancel := context.WithTimeout(context.Background(), shutdownTimeout)
		defer cancel()
		return server.Shutdown(grace)
	}
}

// routes wires every handler to its service.
func routes(cfg config.Config, pool *pgxpool.Pool) (http.Handler, error) {
	if len(cfg.AllowedEmails) == 0 {
		log.Print("ALLOWED_EMAILS is empty: nobody can sign up")
	}
	model, err := reader(cfg)
	if err != nil {
		return nil, err
	}
	mux := http.NewServeMux()
	mux.Handle("GET /health", httpx.HealthHandler(pool))
	accounts := auth.NewService(auth.NewRepository(pool), cfg.AllowedEmails, time.Now)
	guard := httpx.NewGuard(accounts)
	httpx.RegisterAuth(mux, accounts, cfg.SecureCookie)
	service := transaction.NewService(transaction.NewRepository(pool))
	httpx.RegisterTransactions(mux, guard, service)
	httpx.RegisterGoals(mux, guard, goal.NewService(goal.NewRepository(pool)))
	budget := httpx.NewBudget()
	httpx.RegisterExtractions(mux, model, guard, service, budget)
	httpx.RegisterReports(mux, model, guard, service, budget)
	if cfg.WebDir == "" {
		return mux, nil
	}
	return httpx.App(mux, os.DirFS(cfg.WebDir)), nil
}

type model interface {
	extraction.Extractor
	report.Writer
}

func reader(cfg config.Config) (model, error) {
	switch cfg.Extractor {
	case config.ExtractorFake:
		return extraction.Fake{}, nil
	case config.ExtractorAPI:
		return claude.NewAPI(cfg.AnthropicKey), nil
	}
	command, err := exec.LookPath("claude")
	if err != nil {
		return nil, errors.New("the claude command is not installed: install Claude Code, or set EXTRACTOR to api or fake")
	}
	return claude.New(command), nil
}

func checkHealth(cfg config.Config) error {
	path := "/health"
	if cfg.WebDir != "" {
		path = "/api/health"
	}
	ctx, cancel := context.WithTimeout(context.Background(), healthTimeout)
	defer cancel()
	address := "http://" + net.JoinHostPort("127.0.0.1", strconv.Itoa(cfg.Port)) + path
	request, err := http.NewRequestWithContext(ctx, http.MethodGet, address, nil)
	if err != nil {
		return err
	}
	answer, err := http.DefaultClient.Do(request)
	if err != nil {
		return err
	}
	defer func() { _ = answer.Body.Close() }()
	if answer.StatusCode != http.StatusOK {
		return fmt.Errorf("unhealthy: status %d", answer.StatusCode)
	}
	return nil
}

func resetPassword(cfg config.Config, email string) error {
	ctx := context.Background()
	pool, err := pgxpool.New(ctx, cfg.DatabaseURL)
	if err != nil {
		return err
	}
	defer pool.Close()
	password, err := auth.NewService(auth.NewRepository(pool), nil, time.Now).ResetPassword(ctx, email)
	if errors.Is(err, auth.ErrCredentials) {
		return errors.New("no account has that email")
	}
	if err != nil {
		return err
	}
	fmt.Println(password)
	return nil
}
