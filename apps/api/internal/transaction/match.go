package transaction

import (
	"strings"
	"time"

	"snapkas/api/internal/domain"
	"snapkas/api/internal/place"
)

// New is an entry that waits to be saved.
type New struct {
	domain.Transaction
	// Photo numbers the picture it came from. Two equal rows on one picture are
	// two payments; the same row on two pictures is one.
	Photo int `json:"photo"`
	// Anyway saves the entry although it looks like one that exists.
	Anyway bool `json:"anyway"`
	// Leave keeps the entry out. It still takes part in the comparison: of two
	// equal coffees on a picture, the one that is known must not free its match
	// for the other.
	Leave bool `json:"leave"`
}

// Match is an entry that may be the same payment as a new one.
type Match struct {
	// ID is the new entry's.
	ID string `json:"id"`
	// Same is true when the place fits too, not only the amount.
	Same bool `json:"same"`
	// With is what it looks like: saved before, or on an earlier picture.
	With domain.Transaction `json:"with"`
	// Saved is false when With is itself still waiting on an earlier picture.
	Saved bool `json:"saved"`
}

// Saved is an entry that exists.
type Saved struct {
	domain.Transaction
	// Due is true when it came from a repeat, and so has the day it was due.
	Due bool
}

// known is something a new entry can be the same as. It stands for one payment,
// so it matches one new entry of each picture.
type known struct {
	domain.Transaction
	// due marks an entry that has the day it was due, not the day it was paid.
	due   bool
	saved bool
	photo int
	// usedBy remembers the pictures that already matched it.
	usedBy map[int]bool
}

// match compares each new entry with what is saved and with the pictures before
// its own. The surest pairs are made first, so of two equal coffees on a picture
// the one that is saved takes one, and the other stays new.
func match(entries []New, saved []Saved) []Match {
	own := map[string]bool{}
	for _, e := range entries {
		own[e.ID] = true
	}
	var all []*known
	for _, t := range saved {
		if !own[t.ID] { // a repeated save must not find itself
			all = append(all, &known{Transaction: t.Transaction, due: t.Due, saved: true, photo: -1, usedBy: map[int]bool{}})
		}
	}
	for _, e := range entries {
		all = append(all, &known{Transaction: e.Transaction, photo: e.Photo, usedBy: map[int]bool{}})
	}

	found := make([]*Match, len(entries))
	// repeats are entries that are the same as an earlier one. They stand for no
	// payment of their own, so nothing is compared with them.
	repeats := map[string]bool{}
	for _, step := range []struct{ same, sameDay bool }{{true, true}, {true, false}, {false, true}, {false, false}} {
		for i, e := range entries {
			if found[i] != nil {
				continue
			}
			for _, k := range all {
				if !k.saved && (k.photo >= e.Photo || repeats[k.ID]) || k.usedBy[e.Photo] {
					continue
				}
				if !near(e.Transaction, *k, step.sameDay) || samePayment(e.Transaction, k.Transaction) != step.same {
					continue
				}
				found[i] = &Match{ID: e.ID, Same: step.same, With: k.Transaction, Saved: k.saved}
				k.usedBy[e.Photo] = true
				repeats[e.ID] = step.same
				break
			}
		}
	}
	matches := []Match{}
	for _, m := range found {
		if m != nil {
			matches = append(matches, *m)
		}
	}
	return matches
}

// dueDays is how far a payment can be from the day it was due.
const dueDays = 5

// near is the same amount in the same direction, at most a day apart: a bank
// often writes a payment down on the next day. One wallet does not give a
// payment two dates, so there another day is another payment, such as the coffee
// of every morning.
func near(a domain.Transaction, b known, sameDay bool) bool {
	if a.Amount != b.Amount || a.Type != b.Type {
		return false
	}
	days := 1
	switch {
	case sameDay:
		return a.Date == b.Date
	case b.due:
		days = dueDays
	case a.Source != "" && strings.EqualFold(a.Source, b.Source):
		return a.Date == b.Date
	}
	first, errA := time.Parse(time.DateOnly, a.Date)
	second, errB := time.Parse(time.DateOnly, b.Date)
	return errA == nil && errB == nil && first.Sub(second).Abs() <= time.Duration(days)*24*time.Hour
}

// samePayment looks at the names of two entries that are near.
func samePayment(a, b domain.Transaction) bool {
	if a.Type == domain.Moved && a.Source != "" && b.Source != "" && !strings.EqualFold(a.Source, b.Source) {
		return true // a top-up is on the bank's list and on the wallet's
	}
	return place.Alike(a.Merchant, b.Merchant)
}
