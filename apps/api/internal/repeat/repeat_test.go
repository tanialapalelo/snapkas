package repeat_test

import (
	"context"
	"errors"
	"fmt"
	"sync"
	"testing"

	"snapkas/api/internal/auth"
	"snapkas/api/internal/domain"
	"snapkas/api/internal/repeat"
	"snapkas/api/internal/testdb"
	"snapkas/api/internal/transaction"
)

func uuid(n int) string { return fmt.Sprintf("00000000-0000-4000-8000-%012x", n) }

type fixture struct {
	*testing.T
	repeats *repeat.Service
	entries *transaction.Service
	user    string
	bills   string
	salary  string
}

func setUp(t *testing.T) fixture {
	t.Helper()
	pool := testdb.New(t)
	user, err := auth.NewRepository(pool).CreateUser(context.Background(), "owner@example.com", "")
	if err != nil {
		t.Fatal(err)
	}
	f := fixture{T: t, repeats: repeat.NewService(repeat.NewRepository(pool)), entries: transaction.NewService(transaction.NewRepository(pool)), user: user.ID}
	categories, err := f.entries.Categories(context.Background(), user.ID)
	if err != nil {
		t.Fatal(err)
	}
	for _, c := range categories {
		switch c.Name {
		case "Bills":
			f.bills = c.ID
		case "Salary":
			f.salary = c.ID
		}
	}
	return f
}

func (f fixture) rent(starts string) domain.Repeat {
	return domain.Repeat{ID: uuid(1), Type: domain.Expense, Amount: 2_100_000, Merchant: "Kos Melati", CategoryID: f.bills, Source: "BCA", Every: "month", Starts: starts}
}

func (f fixture) save(r domain.Repeat, today string) {
	f.Helper()
	if err := f.repeats.Save(context.Background(), f.user, r, today); err != nil {
		f.Fatal(err)
	}
}

func (f fixture) upcoming(today string) domain.Upcoming {
	f.Helper()
	up, err := f.repeats.Upcoming(context.Background(), f.user, today)
	if err != nil {
		f.Fatal(err)
	}
	return up
}

func (f fixture) paid(id int, date string, amount domain.Rupiah) *domain.Transaction {
	return &domain.Transaction{ID: uuid(id), Type: domain.Expense, Amount: amount, Merchant: "Kos Melati", Date: date, CategoryID: f.bills, Source: "BCA"}
}

func (f fixture) count() int {
	f.Helper()
	page, err := f.entries.List(context.Background(), f.user, transaction.Search{From: "2026-07-01", To: "2027-06-30"}, 1)
	if err != nil {
		f.Fatal(err)
	}
	return len(page.Transactions)
}

func TestAnExpectedSalaryCountsUntilItIsIn(t *testing.T) {
	ctx := context.Background()
	f := setUp(t)
	salary := f.rent("2026-12-25")
	salary.Type, salary.Merchant, salary.CategoryID, salary.Amount = domain.Income, "PT Nusa", f.salary, 9_250_000
	f.save(salary, "2026-12-26")

	if up := f.upcoming("2027-01-01"); up.ToCome != 9_250_000 || up.ToPay != 0 || len(up.Due) != 0 {
		t.Errorf("on the 1st: %+v", up)
	}
	// It came a day early and was saved by hand.
	entry := domain.Transaction{ID: uuid(2), Type: domain.Income, Amount: 9_250_000, Merchant: "PT Nusa", Date: "2027-01-24", CategoryID: f.salary}
	if err := f.entries.Create(ctx, f.user, entry); err != nil {
		t.Fatal(err)
	}
	if up := f.upcoming("2027-01-24"); up.ToCome != 0 {
		t.Errorf("once it is in: %+v", up)
	}
}

func TestARepeatAsksOnItsDayAndSavesNothingByItself(t *testing.T) {
	ctx := context.Background()
	f := setUp(t)
	f.save(f.rent("2026-12-31"), "2026-12-31")

	if up := f.upcoming("2027-01-30"); len(up.Due) != 0 || up.ToPay != 2_100_000 {
		t.Errorf("the day before: %+v", up)
	}
	up := f.upcoming("2027-01-31")
	if len(up.Due) != 1 || up.Due[0].Date != "2027-01-31" || up.ToPay != 2_100_000 || f.count() != 0 {
		t.Fatalf("on the day: %+v, %d saved", up, f.count())
	}

	// A double press, and a reply that got lost.
	for range 2 {
		if err := f.repeats.Answer(ctx, f.user, uuid(1), "2027-01-31", f.paid(2, "2027-01-31", 2_100_000)); err != nil {
			t.Fatal(err)
		}
	}
	if up := f.upcoming("2027-01-31"); len(up.Due) != 0 || up.ToPay != 0 || f.count() != 1 {
		t.Errorf("after Yes: %+v, %d saved", up, f.count())
	}
	// Another tab with an id of its own.
	if err := f.repeats.Answer(ctx, f.user, uuid(1), "2027-01-31", f.paid(3, "2027-01-31", 2_100_000)); !errors.Is(err, repeat.ErrAnswered) || f.count() != 1 {
		t.Errorf("a second Yes: %v, %d saved", err, f.count())
	}

	// February has no 31st. Not this time.
	if up := f.upcoming("2027-02-28"); len(up.Due) != 1 || up.Due[0].Date != "2027-02-28" {
		t.Errorf("in February: %+v", up.Due)
	}
	if err := f.repeats.Answer(ctx, f.user, uuid(1), "2027-02-28", nil); err != nil {
		t.Fatal(err)
	}
	if up := f.upcoming("2027-03-31"); len(up.Due) != 1 || up.Due[0].Date != "2027-03-31" || f.count() != 1 {
		t.Errorf("in March: %+v, %d saved", up.Due, f.count())
	}
}

func TestAnswersFromManyTabsSaveOnce(t *testing.T) {
	f := setUp(t)
	f.save(f.rent("2026-12-01"), "2026-12-31")
	var wait sync.WaitGroup
	for tab := range 4 {
		wait.Go(func() {
			err := f.repeats.Answer(context.Background(), f.user, uuid(1), "2027-01-01", f.paid(10+tab, "2027-01-01", 2_100_000))
			if err != nil && !errors.Is(err, repeat.ErrAnswered) {
				t.Errorf("tab %d: %v", tab, err)
			}
		})
	}
	wait.Wait()
	if f.count() != 1 {
		t.Errorf("%d saved, want 1", f.count())
	}
}

func TestAnswerRefusesOtherDaysAndOtherUsers(t *testing.T) {
	ctx := context.Background()
	f := setUp(t)
	f.save(f.rent("2026-11-05"), "2026-11-05")
	for name, day := range map[string]string{"not its day": "2026-12-06", "a later one first": "2027-01-05", "no date": "soon"} {
		if err := f.repeats.Answer(ctx, f.user, uuid(1), day, nil); !errors.Is(err, repeat.ErrInvalid) {
			t.Errorf("%s: %v", name, err)
		}
	}
	bad := f.paid(2, "2026-12-05", 0)
	if err := f.repeats.Answer(ctx, f.user, uuid(1), "2026-12-05", bad); !errors.Is(err, repeat.ErrInvalid) {
		t.Errorf("no amount: %v", err)
	}
	foreign := f.paid(2, "2026-12-05", 1)
	foreign.CategoryID = uuid(99)
	if err := f.repeats.Answer(ctx, f.user, uuid(1), "2026-12-05", foreign); !errors.Is(err, transaction.ErrInvalid) {
		t.Errorf("a category of somebody else: %v", err)
	}
	if up := f.upcoming("2026-12-05"); len(up.Due) != 1 {
		t.Errorf("a refused answer moved the repeat on: %+v", up.Due)
	}

	stranger := uuid(77)
	if err := f.repeats.Answer(ctx, stranger, uuid(1), "2026-12-05", nil); !errors.Is(err, repeat.ErrNotFound) {
		t.Errorf("a stranger's answer: %v", err)
	}
	if err := f.repeats.Delete(ctx, stranger, uuid(1)); !errors.Is(err, repeat.ErrNotFound) {
		t.Errorf("a stranger's delete: %v", err)
	}
	if up, err := f.repeats.Upcoming(ctx, stranger, "2026-12-05"); err != nil || len(up.Repeats) != 0 {
		t.Errorf("a stranger sees %+v, %v", up, err)
	}
}

func TestRentThatIsRecordedAlreadyIsNotAskedForAgain(t *testing.T) {
	ctx := context.Background()
	f := setUp(t)
	f.save(f.rent("2026-12-01"), "2026-12-31")
	early := f.paid(5, "2026-12-30", 2_100_000)
	early.Merchant = "KOS MELATI IBU SRI"
	if err := f.entries.Create(ctx, f.user, *early); err != nil {
		t.Fatal(err)
	}
	up := f.upcoming("2027-01-01")
	if len(up.Due) != 1 || up.Due[0].Recorded == nil || up.Due[0].Recorded.ID != uuid(5) || up.ToPay != 0 {
		t.Errorf("due = %+v, to pay %d", up.Due, up.ToPay)
	}

	// The other way round: Yes on the 1st, and the bank's list shows the 4th.
	f.save(f.rent("2026-12-01"), "2026-12-31")
	if err := f.repeats.Answer(ctx, f.user, uuid(1), "2027-01-01", f.paid(6, "2027-01-01", 2_150_000)); err != nil {
		t.Fatal(err)
	}
	matches, err := f.entries.Matches(ctx, f.user, []transaction.New{{Transaction: *f.paid(7, "2027-01-04", 2_150_000)}})
	if err != nil || len(matches) != 1 || !matches[0].Same {
		t.Errorf("matches = %+v, %v", matches, err)
	}
}

func TestSaveNeverAsksAboutThePast(t *testing.T) {
	f := setUp(t)
	f.save(f.rent("2026-09-05"), "2026-12-05")
	if up := f.upcoming("2026-12-05"); len(up.Due) != 1 || up.Due[0].Date != "2026-12-05" {
		t.Errorf("made in December from an entry of September: %+v", up.Due)
	}
	// Another amount keeps what was answered; another day starts from today.
	changed := f.rent("2026-09-05")
	changed.Amount = 2_200_000
	f.save(changed, "2026-12-20")
	if up := f.upcoming("2026-12-20"); len(up.Due) != 1 || up.Repeats[0].Amount != 2_200_000 {
		t.Errorf("after a new amount: %+v", up)
	}
	changed.Starts = "2026-09-10"
	f.save(changed, "2026-12-20")
	if up := f.upcoming("2026-12-20"); len(up.Due) != 0 || up.Repeats[0].Answered != "2026-12-10" {
		t.Errorf("after a new day: %+v", up)
	}
}

func TestSuggestsWhatCameThreeMonthsInARowOnce(t *testing.T) {
	ctx := context.Background()
	f := setUp(t)
	id := 100
	add := func(merchant, date string, amount domain.Rupiah) {
		t.Helper()
		id++
		e := domain.Transaction{ID: uuid(id), Type: domain.Expense, Amount: amount, Merchant: merchant, Date: date, CategoryID: f.bills, Source: "BCA"}
		if err := f.entries.Create(ctx, f.user, e); err != nil {
			t.Fatal(err)
		}
	}
	for _, month := range []string{"2026-10", "2026-11", "2026-12"} {
		add("Internet Rumah", month+"-05", 350_000)
		add("Kopi", month+"-05", 25_000)
		add("Kopi", month+"-06", 25_000) // comes far more often than once a month
	}
	add("Two months only", "2026-11-05", 90_000)
	add("Two months only", "2026-12-05", 90_000)
	for i, month := range []string{"2026-10", "2026-11", "2026-12"} {
		add("Another amount", month+"-05", domain.Rupiah(100_000*(i+1)))
	}

	up := f.upcoming("2026-12-31")
	if up.Suggestion == nil || up.Suggestion.Merchant != "Internet Rumah" || up.Suggestion.Starts != "2026-12-05" || up.Suggestion.CategoryID != f.bills {
		t.Fatalf("suggestion = %+v", up.Suggestion)
	}
	accepted := *up.Suggestion
	accepted.ID = uuid(1)
	f.save(accepted, "2026-12-31")
	if up := f.upcoming("2026-12-31"); up.Suggestion != nil {
		t.Errorf("asked again about a repeat: %+v", up.Suggestion)
	}
	if err := f.repeats.Delete(ctx, f.user, uuid(1)); err != nil {
		t.Fatal(err)
	}
	if err := f.repeats.Decline(ctx, f.user, "INTERNET rumah"); err != nil {
		t.Fatal(err)
	}
	if up := f.upcoming("2026-12-31"); up.Suggestion != nil {
		t.Errorf("asked again after No: %+v", up.Suggestion)
	}
}

func TestDeletingARepeatKeepsItsEntries(t *testing.T) {
	ctx := context.Background()
	f := setUp(t)
	f.save(f.rent("2026-12-01"), "2026-12-31")
	if err := f.repeats.Answer(ctx, f.user, uuid(1), "2027-01-01", f.paid(2, "2027-01-01", 1)); err != nil {
		t.Fatal(err)
	}
	if err := f.repeats.Delete(ctx, f.user, uuid(1)); err != nil || f.count() != 1 {
		t.Errorf("%v, %d entries left", err, f.count())
	}
}
