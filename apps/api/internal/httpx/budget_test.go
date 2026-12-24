package httpx

import (
	"context"
	"errors"
	"testing"
)

func TestPhotoBudget(t *testing.T) {
	budget := newPhotoBudget()
	gone, cancel := context.WithCancel(context.Background())
	cancel()

	var releases []func()
	for range maxReading {
		release, err := budget.take(context.Background(), "a")
		if err != nil {
			t.Fatal(err)
		}
		releases = append(releases, release)
	}
	if _, err := budget.take(gone, "a"); !errors.Is(err, context.Canceled) {
		t.Errorf("no free slot: %v", err)
	}
	for _, release := range releases {
		release()
	}
	for range photosPerHour {
		budget.count("a", budget.used["a"][0])
	}
	if _, err := budget.take(context.Background(), "a"); !errors.Is(err, errPhotoLimit) {
		t.Errorf("over the hour: %v", err)
	}
	if _, err := budget.take(context.Background(), "b"); err != nil {
		t.Errorf("another user: %v", err)
	}
}
