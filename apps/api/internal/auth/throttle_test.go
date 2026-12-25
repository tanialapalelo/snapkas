package auth

import (
	"fmt"
	"testing"
	"time"
)

func TestAFloodOfEmailsDoesNotResetTheGuessedOne(t *testing.T) {
	var limit throttle
	now := time.Now()
	for range maxFailures {
		limit.allow("target", now)
	}
	for i := range 2 * maxTrackedKeys {
		limit.allow(fmt.Sprint("junk", i), now)
	}
	if limit.allow("target", now) {
		t.Error("the target got a fresh start")
	}
	if len(limit.failures) > maxTrackedKeys {
		t.Errorf("tracking %d keys", len(limit.failures))
	}
}
