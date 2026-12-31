// Package demo invents three months of money for somebody who does not exist.
package demo

import (
	"fmt"
	"math/rand/v2"
	"time"

	"snapkas/api/internal/domain"
)

// The demo account. Anybody can read this, so it opens a demo database only.
const (
	Email    = "demo@snapkas.local"
	Password = "just a demo"
)

// Entry is a transaction with the name of its category.
type Entry struct {
	domain.Transaction
	Category string
}

const (
	months = 3
	// seed makes every demo of one day the same.
	seed = 20

	food, transport, shopping, bills, other = "Food & drink", "Transport", "Shopping", "Bills", "Other"
)

// monthly is what comes back on the same day of every month.
var monthly = []struct {
	day int
	Entry
}{
	{1, entry(domain.Expense, 2_100_000, "Kos Melati", bills, "BCA")},
	{5, entry(domain.Expense, 350_000, "Internet Rumah", bills, "BCA")},
	{12, entry(domain.Expense, 65_000, "Nonton Plus", bills, "GoPay")},
	{20, entry(domain.Expense, 102_500, "Token Listrik", bills, "ShopeePay")},
	{25, entry(domain.Income, 9_250_000, "PT Nusa Karya Digital", "Salary", "BCA")},
}

var lunches = []Entry{
	entry(domain.Expense, 28_000, "Warung Bu Tini", food, "GoPay"),
	entry(domain.Expense, 24_000, "Warung Bu Tini", food, "Cash"),
	entry(domain.Expense, 35_000, "Soto Pak Kumis", food, "OVO"),
	entry(domain.Expense, 42_000, "Ayam Geprek Mbak Nur", food, "ShopeePay"),
	entry(domain.Expense, 31_000, "Bakmi Naga", food, "GoPay"),
}

var weekends = []Entry{
	entry(domain.Expense, 187_400, "Toko Segar", shopping, "BCA"),
	entry(domain.Expense, 95_000, "Bioskop Galaksi", other, "GoPay"),
	entry(domain.Expense, 243_700, "Rumah Makan Sederhana Rasa", food, "BCA"),
	entry(domain.Expense, 129_000, "Toko Buku Ilalang", shopping, "BCA"),
	entry(domain.Expense, 63_500, "Apotek Sehat Jaya", other, "BCA"),
	entry(domain.Expense, 214_900, "Toko Serba Ada", shopping, "OVO"),
}

func entry(way domain.Type, amount domain.Rupiah, merchant, category, source string) Entry {
	return Entry{domain.Transaction{Type: way, Amount: amount, Merchant: merchant, Source: source}, category}
}

// Entries are three months up to now. The last quiet days stay empty.
func Entries(now time.Time, quiet int) []Entry {
	random := rand.New(rand.NewPCG(seed, seed)) //nolint:gosec // invented numbers, not secrets
	var list []Entry
	add := func(day time.Time, e Entry) {
		e.ID = fmt.Sprintf("%08x-0000-4000-8000-%012x", random.Uint32(), len(list))
		e.Date = day.Format(time.DateOnly)
		list = append(list, e)
	}
	// around moves an amount up to a fifth, in steps of 500 rupiah.
	around := func(e Entry) Entry {
		share := 0.8 + 0.4*random.Float64()
		e.Amount = domain.Rupiah(float64(e.Amount)*share/500) * 500
		return e
	}
	today := time.Date(now.Year(), now.Month(), now.Day(), 0, 0, 0, 0, time.UTC)
	first := time.Date(now.Year(), now.Month()-months+1, 1, 0, 0, 0, 0, time.UTC)
	for day := first; !day.After(today.AddDate(0, 0, -quiet)); day = day.AddDate(0, 0, 1) {
		for _, m := range monthly {
			if m.day == day.Day() {
				add(day, m.Entry)
			}
		}
		weekend := day.Weekday() == time.Saturday || day.Weekday() == time.Sunday
		if !weekend {
			add(day, entry(domain.Expense, 25_000, "Kopi Senja", food, "GoPay"))
			add(day, entry(domain.Expense, 7_000, "KRL Commuter", transport, "Cash"))
			add(day, around(lunches[random.IntN(len(lunches))]))
			if random.IntN(3) == 0 {
				add(day, around(entry(domain.Expense, 19_000, "Ojek Kilat", transport, "GoPay")))
			}
			continue
		}
		add(day, around(weekends[random.IntN(len(weekends))]))
		if random.IntN(2) == 0 {
			add(day, around(entry(domain.Expense, 48_000, "Martabak Bang Jo", food, "GoPay")))
		}
	}
	return list
}

// Repeats are the rent, the salary, and water that is asked about on the day of the demo.
// CategoryID holds the name of the category, as only the database knows ids.
// What else comes back every month is left for Snapkas to notice.
func Repeats(now time.Time) []domain.Repeat {
	comesBack := func(id string, index int) domain.Repeat {
		e := monthly[index]
		return domain.Repeat{
			ID: id, Type: e.Type, Amount: e.Amount, Merchant: e.Merchant, CategoryID: e.Category, Source: e.Source,
			Every: "month", Starts: time.Date(now.Year(), now.Month()-months+1, e.day, 0, 0, 0, 0, time.UTC).Format(time.DateOnly),
		}
	}
	return []domain.Repeat{
		comesBack("00000000-0000-4000-8000-0000000000c1", 0),
		comesBack("00000000-0000-4000-8000-0000000000c3", len(monthly)-1),
		{
			ID: "00000000-0000-4000-8000-0000000000c2", Type: domain.Expense, Amount: 22_000, Merchant: "Galon Air", CategoryID: food, Source: "Cash",
			Every: "week", Starts: now.AddDate(0, 0, -7).Format(time.DateOnly),
		},
	}
}

// Trip is a savings goal with a deposit in each month before this one.
func Trip(now time.Time) (domain.Goal, []domain.Deposit) {
	first := time.Date(now.Year(), now.Month(), 1, 0, 0, 0, 0, time.UTC)
	trip := domain.Goal{
		ID: "00000000-0000-4000-8000-0000000000a1", Name: "Labuan Bajo trip",
		Target: 12_000_000, Due: first.AddDate(0, 7, 0).Format("2006-01"),
	}
	var deposits []domain.Deposit
	for i := 1; i < months; i++ {
		deposits = append(deposits, domain.Deposit{
			ID: fmt.Sprintf("00000000-0000-4000-8000-0000000000b%d", i), Amount: 1_200_000,
			Date: first.AddDate(0, -i, 25).Format(time.DateOnly),
		})
	}
	return trip, deposits
}
