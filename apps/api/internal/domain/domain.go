// Package domain holds the types every layer shares.
package domain

import "time"

// Rupiah is a whole number of rupiah. Money is never a float.
type Rupiah int64

// Type says which way the money went.
type Type string

const (
	Expense Type = "expense"
	Income  Type = "income"
	// Moved is money between the user's own accounts, such as a top-up. It is in
	// no total.
	Moved Type = "moved"
)

// Category groups transactions of one type.
type Category struct {
	ID    string `json:"id"`
	Name  string `json:"name"`
	Type  Type   `json:"type"`
	Emoji string `json:"emoji"`
	// Limit is what it may cost in a month, 0 for none.
	Limit Rupiah `json:"limit"`
	// InUse means that entries or repeats have it, so it cannot be deleted.
	InUse bool `json:"inUse"`
}

// Transaction is one confirmed movement of money. Date is a calendar date,
// YYYY-MM-DD, so no timezone can move it.
type Transaction struct {
	ID       string `json:"id"`
	Type     Type   `json:"type"`
	Amount   Rupiah `json:"amount"`
	Merchant string `json:"merchant"`
	Date     string `json:"date"`
	// CategoryID is empty for moved money only.
	CategoryID string `json:"categoryId"`
	Source     string `json:"source"`
}

// Place is what the user chose last for a shop or person.
type Place struct {
	// Key is the name without capitals and signs.
	Key  string `json:"key"`
	Type Type   `json:"type"`
	// CategoryID is empty for moved money.
	CategoryID string `json:"categoryId"`
}

// Often is something the user records again and again, with its usual amount.
type Often struct {
	Merchant   string `json:"merchant"`
	Type       Type   `json:"type"`
	Amount     Rupiah `json:"amount"`
	CategoryID string `json:"categoryId"`
	Source     string `json:"source"`
}

// Habits are what makes the next entry shorter to write.
type Habits struct {
	// Places holds the newest choice first.
	Places []Place `json:"places"`
	// Often holds the most frequent first.
	Often []Often `json:"often"`
	// Sources are the wallets and banks the user names.
	Sources []string `json:"sources"`
	// Last is the date of the newest entry, or empty.
	Last string `json:"last"`
}

// Repeat is an entry that comes back, such as rent.
type Repeat struct {
	ID         string `json:"id"`
	Type       Type   `json:"type"`
	Amount     Rupiah `json:"amount"`
	Merchant   string `json:"merchant"`
	CategoryID string `json:"categoryId"`
	Source     string `json:"source"`
	// Every is week, month or year.
	Every string `json:"every"`
	// Starts is the first day it fell on, and decides all later ones.
	Starts string `json:"starts"`
	// Answered is the last day the user answered for.
	Answered string `json:"answered"`
}

// Due is one time of a repeat that waits for an answer.
type Due struct {
	RepeatID string `json:"repeatId"`
	Date     string `json:"date"`
	// Recorded is an entry that is there already and looks like this payment.
	Recorded *Transaction `json:"recorded"`
}

// Upcoming is what comes back, seen from one day.
type Upcoming struct {
	Repeats []Repeat `json:"repeats"`
	// Due holds the oldest open time of each repeat, the longest waiting first.
	Due []Due `json:"due"`
	// ToPay is what is still to be paid in the month of that day.
	ToPay Rupiah `json:"toPay"`
	// ToCome is the income, like a salary, that is still expected in that month.
	ToCome Rupiah `json:"toCome"`
	// Suggestion is something that came three months in a row, or nil.
	Suggestion *Repeat `json:"suggestion"`
}

// Filter narrows a list to the dates From..To, both included.
type Filter struct {
	From, To time.Time
	// Query matches the merchant, the source or the digits of the amount.
	Query      string
	Type       Type
	CategoryID string
}

// Amounts is money out and money in. Moved money is in neither.
type Amounts struct {
	Spent  Rupiah `json:"spent"`
	Income Rupiah `json:"income"`
}

// Page is one slice of the transactions that match a filter.
type Page struct {
	Transactions []Transaction `json:"transactions"`
	HasMore      bool          `json:"hasMore"`
	// DayTotals covers every match, since a day can span two pages.
	DayTotals map[string]Amounts `json:"dayTotals"`
}

// Day is the totals of one date.
type Day struct {
	Date string `json:"date"`
	Amounts
}

// CategoryTotal is what was spent in one category.
type CategoryTotal struct {
	CategoryID string `json:"categoryId"`
	Amount     Rupiah `json:"amount"`
}

// Stats is a range of dates in numbers. Days without entries are left out, and
// Categories holds expenses only, largest first.
type Stats struct {
	Days       []Day           `json:"days"`
	Categories []CategoryTotal `json:"categories"`
}

// Week is this week next to the normal one.
type Week struct {
	Spent Rupiah `json:"spent"`
	// Difference is the category that is furthest from a normal week up to the
	// same day, or nil when there are too few weeks to know one.
	Difference *WeekDifference `json:"difference"`
}

// WeekDifference is one category this week and in a normal one.
type WeekDifference struct {
	CategoryID string `json:"categoryId"`
	Spent      Rupiah `json:"spent"`
	Usual      Rupiah `json:"usual"`
}

// Goal is something being saved for.
type Goal struct {
	ID     string `json:"id"`
	Name   string `json:"name"`
	Target Rupiah `json:"target"`
	// Due is the month it is wanted by, YYYY-MM, or empty.
	Due string `json:"due"`
	// Saved and Months follow from the deposits and are never written.
	Saved  Rupiah      `json:"saved"`
	Months []MonthSave `json:"months"`
}

// MonthSave is what went into a goal in one month.
type MonthSave struct {
	Month  string `json:"month"`
	Amount Rupiah `json:"amount"`
}

// Deposit is one amount put towards a goal.
type Deposit struct {
	ID     string `json:"id"`
	Amount Rupiah `json:"amount"`
	Date   string `json:"date"`
}

// Limits of one transaction.
const (
	MaxTextLength = 100
	// MaxAmount keeps amounts exact in JavaScript numbers.
	MaxAmount = 1_000_000_000_000
)
