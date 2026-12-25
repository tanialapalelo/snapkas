// Package domain holds the types every layer shares.
package domain

// Rupiah is a whole number of rupiah. Money is never a float.
type Rupiah int64

// Type says which way the money went.
type Type string

const (
	Expense Type = "expense"
	Income  Type = "income"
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
	ID         string `json:"id"`
	Type       Type   `json:"type"`
	Amount     Rupiah `json:"amount"`
	Merchant   string `json:"merchant"`
	Date       string `json:"date"`
	CategoryID string `json:"categoryId"`
	Source     string `json:"source"`
}

// Page is one slice of a month's transactions.
type Page struct {
	Transactions []Transaction `json:"transactions"`
	HasMore      bool          `json:"hasMore"`
	// DayTotals covers the whole month, since a day can span two pages.
	DayTotals map[string]Rupiah `json:"dayTotals"`
}

// Limits of one transaction.
const (
	MaxTextLength = 100
	// MaxAmount keeps amounts exact in JavaScript numbers.
	MaxAmount = 1_000_000_000_000
)
