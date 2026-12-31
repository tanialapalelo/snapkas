package auth

import (
	"sync"
	"time"
)

const (
	// maxFailures is high because it counts per email: a low number would let a
	// stranger who knows the email lock its owner out. It is still hopeless for
	// guessing a password. The proxy limits each visitor (docs/deploy.md).
	maxFailures    = 50
	failureWindow  = 15 * time.Minute
	maxTrackedKeys = 1000
)

// throttle stops password guessing. It lives in memory: a restart clears it,
// which is acceptable for one local process.
type throttle struct {
	mu       sync.Mutex
	failures map[string][]time.Time
}

// allow reports whether key may try, and records the attempt as a failure
// until succeeded clears it, so parallel guesses cannot slip through.
func (t *throttle) allow(key string, now time.Time) bool {
	t.mu.Lock()
	defer t.mu.Unlock()
	if t.failures == nil {
		t.failures = map[string][]time.Time{}
	}
	if _, known := t.failures[key]; !known && len(t.failures) >= maxTrackedKeys {
		t.evict()
	}
	recent := t.failures[key][:0]
	for _, at := range t.failures[key] {
		if now.Sub(at) < failureWindow {
			recent = append(recent, at)
		}
	}
	if len(recent) >= maxFailures {
		t.failures[key] = recent
		return false
	}
	t.failures[key] = append(recent, now)
	return true
}

func (t *throttle) succeeded(key string) {
	t.mu.Lock()
	defer t.mu.Unlock()
	delete(t.failures, key)
}

// evict drops the key with the fewest attempts, so a flood of made-up emails
// cannot clear the record of the one being guessed.
func (t *throttle) evict() {
	victim, fewest := "", maxFailures+1
	for key, attempts := range t.failures {
		if len(attempts) < fewest {
			victim, fewest = key, len(attempts)
		}
	}
	delete(t.failures, victim)
}
