package place_test

import (
	"testing"

	"snapkas/api/internal/domain"
	"snapkas/api/internal/place"
)

func TestKey(t *testing.T) {
	for name, want := range map[string]string{
		"  KOPI  Senja ": "kopi senja", "Warung \"Bu Tini\" (2)": "warung bu tini 2", "Café Él": "café él", "☕": "", "": "",
	} {
		if got := place.Key(name); got != want {
			t.Errorf("Key(%q) = %q, want %q", name, got, want)
		}
	}
}

func TestRecall(t *testing.T) {
	const out, in, moved = domain.Expense, domain.Income, domain.Moved
	known := []domain.Place{ // the newest first
		{Key: "trsf 0912", Type: moved},
		{Key: "kopi senja", Type: out, CategoryID: "food"},
		{Key: "shopee", Type: in, CategoryID: "refunds"},
		{Key: "shopee", Type: out, CategoryID: "shopping"},
		{Key: "trsf 0912", Type: out, CategoryID: "other"},
		{Key: "toko", Type: out, CategoryID: "shopping"},
		{Key: "isi ulang galon", Type: out, CategoryID: "bills"},
	}
	for _, tc := range []struct {
		name     string
		way      domain.Type
		found    bool
		wantType domain.Type
		category string
	}{
		{"Kopi Senja", out, true, out, "food"},
		{"KOPI SENJA TEBET", out, true, out, "food"},
		{"Kopi Senja", in, false, "", ""},
		{"Kopi", out, false, "", ""},
		{"Toko Segar", out, false, "", ""}, // one word is too little to share
		{"Shopee", out, true, out, "shopping"},
		{"Shopee", in, true, in, "refunds"},
		{"TRSF 0912", out, true, moved, ""},
		{"TRSF 0912", in, true, moved, ""},
		{"Isi Ulang Galon", moved, true, out, "bills"}, // the reader took it for a top-up
		{"", out, false, "", ""},
	} {
		got, ok := place.Recall(known, tc.name, tc.way)
		if ok != tc.found || got.Type != tc.wantType || got.CategoryID != tc.category {
			t.Errorf("Recall(%q, %s) = %+v, %t", tc.name, tc.way, got, ok)
		}
	}
}
