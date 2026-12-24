package config

import (
	"fmt"
	"os"
	"strconv"
)

type Config struct {
	DatabaseURL string
	Port        int
	// FakeExtractor (EXTRACTOR=fake) answers every photo with the same
	// draft, so QA and local work need no API key.
	FakeExtractor   bool
	AnthropicAPIKey string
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
	cfg := Config{DatabaseURL: dbURL, Port: port, AnthropicAPIKey: os.Getenv("ANTHROPIC_API_KEY")}
	switch extractor := os.Getenv("EXTRACTOR"); extractor {
	case "fake":
		cfg.FakeExtractor = true
	case "", "claude":
		if cfg.AnthropicAPIKey == "" {
			return Config{}, fmt.Errorf("ANTHROPIC_API_KEY is required, or set EXTRACTOR=fake")
		}
	default:
		return Config{}, fmt.Errorf("EXTRACTOR must be claude or fake, you typed %q", extractor)
	}
	return cfg, nil
}
