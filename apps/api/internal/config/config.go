package config

import (
	"fmt"
	"os"
	"strconv"
)

type Config struct {
	DatabaseURL string
	Port        int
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
	return Config{DatabaseURL: dbURL, Port: port}, nil
}
