// Package place knows when two names mean the same shop or person.
package place

import (
	"slices"
	"strings"
	"unicode"

	"snapkas/api/internal/domain"
)

// Words are the letters and digits of a name, in lower case.
func Words(name string) []string {
	return strings.FieldsFunc(strings.ToLower(name), func(r rune) bool { return !unicode.IsLetter(r) && !unicode.IsDigit(r) })
}

// Key is the form a place is remembered by. The web app makes the same one.
func Key(name string) string { return strings.Join(Words(name), " ") }

// shortestPrefix is how many words two names must share at their start before
// the longer one counts as a branch of the other: "Kopi Senja Tebet".
const shortestPrefix = 2

// Recall returns what the user chose last for a name in a direction. Money that
// was called moved once is moved again, whichever way it goes.
func Recall(known []domain.Place, name string, way domain.Type) (domain.Place, bool) {
	latest := func(match func(key string) bool) (domain.Place, bool) {
		var same []domain.Place
		for _, p := range known { // the newest first
			if match(p.Key) {
				same = append(same, p)
			}
		}
		if len(same) == 0 {
			return domain.Place{}, false
		}
		if way == domain.Moved || same[0].Type == domain.Moved {
			return same[0], true
		}
		if at := slices.IndexFunc(same, func(p domain.Place) bool { return p.Type == way }); at >= 0 {
			return same[at], true
		}
		return domain.Place{}, false
	}
	key := Key(name)
	if key == "" {
		return domain.Place{}, false
	}
	if p, ok := latest(func(k string) bool { return k == key }); ok {
		return p, true
	}
	return latest(func(k string) bool { return branch(k, key) || branch(key, k) })
}

func branch(long, short string) bool {
	return strings.HasPrefix(long, short+" ") && strings.Count(short, " ") >= shortestPrefix-1
}
