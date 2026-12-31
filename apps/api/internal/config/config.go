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
	// Extractor (EXTRACTOR) says who reads the photos.
	Extractor string
	// AnthropicKey (ANTHROPIC_API_KEY) is only read for ExtractorAPI.
	AnthropicKey string
	// WebDir (WEB_DIR) holds the built web app. Without it only the API is
	// served, as in development, where Vite serves the pages.
	WebDir string
	// SecureCookie (SECURE_COOKIE=true) keeps the session off plain HTTP. Set
	// it wherever the app is behind HTTPS.
	SecureCookie bool
}

// The values of EXTRACTOR.
const (
	// ExtractorCLI is the signed-in Claude Code CLI on this machine.
	ExtractorCLI = "claude"
	// ExtractorAPI is the Claude API, paid per photo.
	ExtractorAPI = "api"
	// ExtractorFake answers every photo with the same draft, so QA and local
	// work need no Claude.
	ExtractorFake = "fake"
)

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
	cfg := Config{
		DatabaseURL: dbURL, Port: port, Host: os.Getenv("HOST"),
		Extractor: os.Getenv("EXTRACTOR"), WebDir: os.Getenv("WEB_DIR"),
	}
	if cfg.Host == "" {
		cfg.Host = "127.0.0.1"
	}
	for _, email := range strings.Split(os.Getenv("ALLOWED_EMAILS"), ",") {
		if email = strings.TrimSpace(email); email != "" {
			cfg.AllowedEmails = append(cfg.AllowedEmails, email)
		}
	}
	switch cfg.Extractor {
	case "":
		cfg.Extractor = ExtractorCLI
	case ExtractorCLI, ExtractorFake:
	case ExtractorAPI:
		if cfg.AnthropicKey = os.Getenv("ANTHROPIC_API_KEY"); cfg.AnthropicKey == "" {
			return Config{}, fmt.Errorf("EXTRACTOR=api needs ANTHROPIC_API_KEY")
		}
	default:
		return Config{}, fmt.Errorf("EXTRACTOR must be claude, api or fake, you typed %q", cfg.Extractor)
	}
	if secure := os.Getenv("SECURE_COOKIE"); secure != "" {
		if cfg.SecureCookie, err = strconv.ParseBool(secure); err != nil {
			return Config{}, fmt.Errorf("SECURE_COOKIE must be true or false, you typed %q", secure)
		}
	}
	return cfg, nil
}
