package transaction

import (
	"strings"
	"time"
	"unicode"

	"snapkas/api/internal/domain"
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

// known is something a new entry can be the same as. It stands for one payment,
// so it matches one new entry of each picture.
type known struct {
	domain.Transaction
	saved bool
	photo int
	// usedBy remembers the pictures that already matched it.
	usedBy map[int]bool
}

// match compares each new entry with what is saved and with the pictures before
// its own. The surest pairs are made first, so of two equal coffees on a picture
// the one that is saved takes one, and the other stays new.
func match(entries []New, saved []domain.Transaction) []Match {
	own := map[string]bool{}
	for _, e := range entries {
		own[e.ID] = true
	}
	var all []*known
	for _, t := range saved {
		if !own[t.ID] { // a repeated save must not find itself
			all = append(all, &known{Transaction: t, saved: true, photo: -1, usedBy: map[int]bool{}})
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
				if !near(e.Transaction, k.Transaction, step.sameDay) || samePayment(e.Transaction, k.Transaction) != step.same {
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

// near is the same amount in the same direction, at most a day apart: a bank
// often writes a payment down on the next day. One wallet does not give a
// payment two dates, so there another day is another payment, such as the coffee
// of every morning.
func near(a, b domain.Transaction, sameDay bool) bool {
	if a.Amount != b.Amount || a.Type != b.Type {
		return false
	}
	if sameDay || (a.Source != "" && strings.EqualFold(a.Source, b.Source)) {
		return a.Date == b.Date
	}
	first, errA := time.Parse(time.DateOnly, a.Date)
	second, errB := time.Parse(time.DateOnly, b.Date)
	return errA == nil && errB == nil && first.Sub(second).Abs() <= 24*time.Hour
}

// samePayment looks at the names of two entries that are near.
func samePayment(a, b domain.Transaction) bool {
	if a.Type == domain.Moved && a.Source != "" && b.Source != "" && !strings.EqualFold(a.Source, b.Source) {
		return true // a top-up is on the bank's list and on the wallet's
	}
	return alike(a.Merchant, b.Merchant)
}

// shortestName is how long a name must be to count when it is part of another,
// as "Grab" is of "GrabFood".
const shortestName = 4

// alike is true when most words of the shorter name are in the longer one, or
// one name holds the other. "KOPI SENJA TEBET" is alike "Kopi Senja", while
// "Kopi Tuku" is not.
func alike(a, b string) bool {
	first, second := words(a), words(b)
	if len(first) == 0 || len(second) == 0 {
		return false
	}
	short, long := strings.Join(first, ""), strings.Join(second, "")
	if len(short) > len(long) {
		short, long = long, short
	}
	if len(short) >= shortestName && strings.Contains(long, short) {
		return true
	}
	if len(first) > len(second) {
		first, second = second, first
	}
	in := map[string]bool{}
	for _, w := range second {
		in[w] = true
	}
	shared := 0
	for _, w := range first {
		if in[w] {
			shared++
		}
	}
	return shared*2 > len(first)
}

// words are the letters and digits of a name, in lower case.
func words(name string) []string {
	return strings.FieldsFunc(strings.ToLower(name), func(r rune) bool { return !unicode.IsLetter(r) && !unicode.IsDigit(r) })
}
