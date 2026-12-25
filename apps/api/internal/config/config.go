package config

import (
	"fmt"
	"os"
	"strconv"
	"strings"
)

type Config struct {
	// Host is where the API listens. Loopback unless told otherwise.
	Host string
	// AllowedEmails (ALLOWED_EMAILS, comma separated) may sign up. Nobody else.
	AllowedEmails []string
	DatabaseURL   string
	Port          int
	// FakeExtractor (EXTRACTOR=fake) answers every photo with the same
	// draft, so QA and local work need no Claude. Otherwise the signed-in
	// Claude Code CLI reads it.
	FakeExtractor bool
}

func Load() (Config, error) {
	dbURL, _ := os.LookupEnv("DATABASE_URL")
	if dbURL == "" {
		return Config{}, fmt.Errorf("DATABASE_URL is required")
	}

	portStr, _ := os.LookupEnv("PORT")
	if portStr == "" {
		return Config{}, fmt.Errorf("something went wrong, no PORT")
	}

	port, err := strconv.Atoi(portStr)
	if err != nil {
		return Config{}, fmt.Errorf("PORT not a number, you typed %q: %w", portStr, err)
	}
	if port < 1 || port > 65535 {
		return Config{}, fmt.Errorf("PORT out of range, you typed %d", port)
	}
	cfg := Config{DatabaseURL: dbURL, Port: port, Host: os.Getenv("HOST")}
	if cfg.Host == "" {
		cfg.Host = "127.0.0.1"
	}
	for _, email := range strings.Split(os.Getenv("ALLOWED_EMAILS"), ",") {
		if email = strings.TrimSpace(email); email != "" {
			cfg.AllowedEmails = append(cfg.AllowedEmails, email)
		}
	}
	switch extractor := os.Getenv("EXTRACTOR"); extractor {
	case "fake":
		cfg.FakeExtractor = true
	case "", "claude":
	default:
		return Config{}, fmt.Errorf("EXTRACTOR must be claude or fake, you typed %q", extractor)
	}
	return cfg, nil
}
