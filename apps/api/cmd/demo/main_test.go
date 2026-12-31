package main

import (
	"context"
	"testing"
	"time"
)

func TestTheDemoRefusesARealDatabase(t *testing.T) {
	for _, address := range []string{
		"", "postgres://postgres@localhost:5433/snapkas", "postgres://postgres@localhost:5433/snapkas_demo_2",
		"postgres://postgres@localhost:5433/snapkas?x=_demo",
	} {
		if err := run(context.Background(), address, time.Now(), 0); err == nil {
			t.Errorf("%q was accepted", address)
		}
	}
}
