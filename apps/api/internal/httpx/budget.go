package httpx

import (
	"context"
	"errors"
	"slices"
	"sync"
	"time"
)

// Every photo starts a CLI process and uses the maintainer's subscription.
const (
	maxReading    = 3
	photosPerHour = 60
)

var errPhotoLimit = errors.New("too many photos this hour, try again later")

type photoBudget struct {
	slots chan struct{}
	mu    sync.Mutex
	used  map[string][]time.Time
}

func newPhotoBudget() *photoBudget {
	return &photoBudget{slots: make(chan struct{}, maxReading), used: map[string][]time.Time{}}
}

// take counts one photo for user and waits for a free slot. The caller must
// call release when the photo has been read.
func (b *photoBudget) take(ctx context.Context, user string) (release func(), err error) {
	if !b.count(user, time.Now()) {
		return nil, errPhotoLimit
	}
	select {
	case b.slots <- struct{}{}:
		return func() { <-b.slots }, nil
	case <-ctx.Done():
		return nil, ctx.Err()
	}
}

func (b *photoBudget) count(user string, now time.Time) bool {
	b.mu.Lock()
	defer b.mu.Unlock()
	recent := slices.DeleteFunc(b.used[user], func(at time.Time) bool { return now.Sub(at) >= time.Hour })
	if len(recent) >= photosPerHour {
		b.used[user] = recent
		return false
	}
	b.used[user] = append(recent, now)
	return true
}
