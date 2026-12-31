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

// shortestName is how long a name must be to count when it is part of another,
// as "Grab" is of "GrabFood".
const shortestName = 4

// Alike is true when most words of the shorter name are in the longer one, or
// one name holds the other. "KOPI SENJA TEBET" is alike "Kopi Senja", while
// "Kopi Tuku" is not.
func Alike(a, b string) bool {
	first, second := Words(a), Words(b)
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
