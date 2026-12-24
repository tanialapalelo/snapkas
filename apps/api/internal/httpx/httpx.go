package httpx

import (
	"context"
	"log"
	"net/http"
	"time"
)

type Pinger interface {
	Ping(ctx context.Context) error
}

// pingTimeout bounds the database ping, so a hung database answers 503
// instead of piling up health checks.
const pingTimeout = 2 * time.Second

// HealthHandler answers 200 when the database answers a ping and 503 when not.
func HealthHandler(pinger Pinger) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		ctx, cancel := context.WithTimeout(r.Context(), pingTimeout)
		defer cancel()

		if err := pinger.Ping(ctx); err != nil {
			log.Printf("health: database ping failed: %v", err)
			w.WriteHeader(http.StatusServiceUnavailable)
		}
	}
}
