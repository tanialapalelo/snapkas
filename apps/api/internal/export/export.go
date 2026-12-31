// Package export writes everything a user recorded as one table, for a
// spreadsheet such as Google Sheets.
package export

import (
	"encoding/csv"
	"io"
	"strconv"
	"strings"

	"snapkas/api/internal/domain"
)

// kinds are the directions in the words of the pages.
var kinds = map[string]string{"expense": "Spent", "income": "Income", "moved": "Moved", "goal": "Saved for a goal"}

// Row is one entry, or one deposit to a goal.
type Row struct {
	Date string
	// Kind is a domain.Type, or "goal".
	Kind     string
	Amount   domain.Rupiah
	Place    string
	Category string
	Source   string
}

// Write writes a header and then the rows.
func Write(w io.Writer, rows []Row) error {
	table := [][]string{{"Date", "Type", "Amount", "Place", "Category", "Paid with"}}
	for _, r := range rows {
		table = append(table, []string{r.Date, kinds[r.Kind], strconv.FormatInt(int64(r.Amount), 10), text(r.Place), text(r.Category), text(r.Source)})
	}
	return csv.NewWriter(w).WriteAll(table)
}

// text keeps a spreadsheet from running a name as a formula: the name of a shop
// can come from a picture that somebody else made.
func text(s string) string {
	if s != "" && strings.ContainsRune("=+-@\t\r\n", rune(s[0])) {
		return "'" + s
	}
	return s
}
