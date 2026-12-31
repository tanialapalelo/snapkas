package transaction

import (
	"testing"

	"snapkas/api/internal/domain"
)

func entry(id, merchant string, amount domain.Rupiah, date, source string) domain.Transaction {
	return domain.Transaction{ID: id, Type: domain.Expense, Merchant: merchant, Amount: amount, Date: date, Source: source}
}

func moved(id, merchant, date, source string) domain.Transaction {
	t := entry(id, merchant, 200_000, date, source)
	t.Type = domain.Moved
	return t
}

func TestMatch(t *testing.T) {
	coffee := entry("s1", "Kopi Senja", 25_000, "2026-12-30", "GoPay")
	refund := coffee
	refund.Type = domain.Income
	on := func(photo int, list ...domain.Transaction) []New {
		var entries []New
		for i, e := range list {
			e.ID = string(rune('a'+photo)) + string(rune('1'+i))
			entries = append(entries, New{Transaction: e, Photo: photo})
		}
		return entries
	}
	tests := []struct {
		name    string
		saved   []domain.Transaction
		entries []New
		// want maps a new entry to what it matches, with a "?" when only maybe.
		want map[string]string
	}{
		{"nothing saved", nil, on(0, coffee), map[string]string{}},
		{"the same again", []domain.Transaction{coffee}, on(0, coffee), map[string]string{"a1": "s1"}},
		{"a longer name on the bank's list, a day later", []domain.Transaction{coffee}, on(0, entry("", "KOPI SENJA TEBET", 25_000, "2026-12-31", "BCA")), map[string]string{"a1": "s1"}},
		{"two days later", []domain.Transaction{coffee}, on(0, entry("", "Kopi Senja", 25_000, "2027-01-01", "BCA")), map[string]string{}},
		{"the next morning's coffee, same wallet", []domain.Transaction{coffee}, on(0, entry("", "Kopi Senja", 25_000, "2026-12-31", "GoPay")), map[string]string{"a1": "s1?"}},
		{"another place", []domain.Transaction{coffee}, on(0, entry("", "Kopi Tuku", 25_000, "2026-12-30", "OVO")), map[string]string{"a1": "s1?"}},
		{"no place yet", []domain.Transaction{coffee}, on(0, entry("", "", 25_000, "2026-12-30", "")), map[string]string{"a1": "s1?"}},
		{"another amount", []domain.Transaction{coffee}, on(0, entry("", "Kopi Senja", 25_500, "2026-12-30", "GoPay")), map[string]string{}},
		{"the other direction", []domain.Transaction{coffee}, on(0, refund), map[string]string{}},
		{"two equal coffees on one picture", nil, on(0, coffee, coffee), map[string]string{}},
		{"one of the two is saved", []domain.Transaction{coffee}, on(0, coffee, coffee), map[string]string{"a1": "s1"}},
		{"two pictures of the same list", nil, append(on(0, coffee, coffee), on(1, coffee, coffee)...), map[string]string{"b1": "a1", "b2": "a2"}},
		{"three pictures", []domain.Transaction{coffee}, append(append(on(0, coffee), on(1, coffee)...), on(2, coffee)...), map[string]string{"a1": "s1", "b1": "s1", "c1": "s1"}},
		{"the sure pair is made first", []domain.Transaction{coffee}, on(0, entry("", "Parkir", 25_000, "2026-12-30", ""), coffee), map[string]string{"a2": "s1"}},
		{"the nearest date is taken first", []domain.Transaction{coffee, entry("s2", "Kopi Senja", 25_000, "2026-12-31", "BCA")}, on(0, entry("", "Kopi Senja", 25_000, "2026-12-31", "GoPay")), map[string]string{"a1": "s2"}},
		{"a top-up on the bank's and the wallet's list", nil, append(on(0, moved("", "TOP UP 0812", "2026-12-28", "BCA")), on(1, moved("", "Isi Saldo", "2026-12-28", "GoPay"))...), map[string]string{"b1": "a1"}},
		{"two top-ups from one bank", []domain.Transaction{moved("s1", "Top Up GoPay", "2026-12-28", "BCA")}, on(0, moved("", "Tarik Tunai", "2026-12-28", "BCA")), map[string]string{"a1": "s1?"}},
		{"a broken date", []domain.Transaction{coffee}, on(0, entry("", "Kopi Senja", 25_000, "30/12", "BCA")), map[string]string{}},
	}
	for _, tc := range tests {
		got := match(tc.entries, tc.saved)
		if len(got) != len(tc.want) {
			t.Errorf("%s: %+v, want %v", tc.name, got, tc.want)
			continue
		}
		for _, m := range got {
			with := m.With.ID
			if !m.Same {
				with += "?"
			}
			if tc.want[m.ID] != with || m.Saved != (m.With.ID[0] == 's') {
				t.Errorf("%s: %+v, want %v", tc.name, m, tc.want)
			}
		}
	}

	// A lost answer: the entries were saved, and the same ones are sent again.
	if got := match([]New{{Transaction: coffee}}, []domain.Transaction{coffee}); len(got) != 0 {
		t.Errorf("an entry matches itself: %+v", got)
	}
}

func TestAlike(t *testing.T) {
	for _, tc := range []struct {
		a, b string
		want bool
	}{
		{"Kopi Senja", "KOPI SENJA TEBET", true},
		{"Kopi Senja", "Kopi Tuku", false},
		{"Grab", "GrabFood", true},
		{"Warung Bu Tini", "WRG BU TINI", true},
		{"Raka P", "Raka Pradipta", true},
		{"KFC", "K.F.C.", false},
		{"OVO", "Novotel", false},
		{"Toko Segar", "Toko Buku Ilalang", false},
		{"", "", false},
		{"☕", "☕", false},
	} {
		if got := alike(tc.a, tc.b); got != tc.want || alike(tc.b, tc.a) != tc.want {
			t.Errorf("alike(%q, %q) = %t", tc.a, tc.b, got)
		}
	}
}
