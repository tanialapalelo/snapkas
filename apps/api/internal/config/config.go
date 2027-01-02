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
	// SessionCookie is the name of the cookie that holds the session.
	SessionCookie string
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
	// ExtractorFake answers by the photo's file name, so the demo, QA and local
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
		WebDir: os.Getenv("WEB_DIR"),
	}
	if cfg.Host == "" {
		cfg.Host = "127.0.0.1"
	}
	for _, email := range strings.Split(os.Getenv("ALLOWED_EMAILS"), ",") {
		if email = strings.TrimSpace(email); email != "" {
			cfg.AllowedEmails = append(cfg.AllowedEmails, email)
		}
	}
	if cfg.Extractor, cfg.AnthropicKey, err = LoadExtractor(); err != nil {
		return Config{}, err
	}
	if secure := os.Getenv("SECURE_COOKIE"); secure != "" {
		if cfg.SecureCookie, err = strconv.ParseBool(secure); err != nil {
			return Config{}, fmt.Errorf("SECURE_COOKIE must be true or false, you typed %q", secure)
		}
	}
	cfg.SessionCookie = sessionCookie(cfg)
	return cfg, nil
}

func sessionCookie(cfg Config) string {
	switch {
	case cfg.SecureCookie:
		// Browsers take this name over HTTPS only, and from this address alone:
		// another app on the same domain cannot put a session of its own here.
		return "__Host-snapkas_session"
	case cfg.Extractor == ExtractorFake:
		// All ports of a laptop share their cookies. The demo must not sign you
		// out of your own Snapkas.
		return "snapkas_demo_session"
	}
	return "snapkas_session"
}

// LoadExtractor reads who reads the photos, and the key when that needs one.
func LoadExtractor() (kind, key string, err error) {
	switch kind = os.Getenv("EXTRACTOR"); kind {
	case "":
		return ExtractorCLI, "", nil
	case ExtractorCLI, ExtractorFake:
		return kind, "", nil
	case ExtractorAPI:
		if key = os.Getenv("ANTHROPIC_API_KEY"); key == "" {
			return "", "", fmt.Errorf("EXTRACTOR=api needs ANTHROPIC_API_KEY")
		}
		return kind, key, nil
	default:
		return "", "", fmt.Errorf("EXTRACTOR must be claude, api or fake, you typed %q", kind)
	}
}
