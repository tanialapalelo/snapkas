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
