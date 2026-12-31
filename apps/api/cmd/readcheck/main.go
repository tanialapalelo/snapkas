// Command readcheck sends every drawn sample through the real reader and says
// what it read right and wrong. Each picture is one request to Claude, so it
// runs only by hand: `make read-check`.
package main

import (
	"context"
	"encoding/json"
	"errors"
	"flag"
	"fmt"
	"io/fs"
	"log"
	"maps"
	"net/http"
	"os"
	"slices"
	"strings"
	"time"

	"snapkas/api/internal/config"
	"snapkas/api/internal/domain"
	"snapkas/api/internal/extraction"
	"snapkas/api/internal/reader"
	"snapkas/api/internal/samples"
)

const timeout = 90 * time.Second

// The categories every account starts with.
var categories = []domain.Category{
	{ID: "food", Name: "Food & drink", Type: domain.Expense},
	{ID: "transport", Name: "Transport", Type: domain.Expense},
	{ID: "shopping", Name: "Shopping", Type: domain.Expense},
	{ID: "bills", Name: "Bills", Type: domain.Expense},
	{ID: "other", Name: "Other", Type: domain.Expense},
	{ID: "salary", Name: "Salary", Type: domain.Income},
	{ID: "income", Name: "Other income", Type: domain.Income},
}

func main() {
	folder := flag.String("pictures", "internal/samples/pictures", "the `folder` with the pictures")
	only := flag.String("only", "", "read only the pictures with this `word` in their name")
	flag.Parse()
	wrong, err := run(os.DirFS(*folder), *only)
	if err != nil {
		log.Fatal(err)
	}
	if wrong > 0 {
		os.Exit(1)
	}
}

func run(pictures fs.FS, only string) (int, error) {
	kind, key, err := config.LoadExtractor()
	if err != nil {
		return 0, err
	}
	reads, err := reader.New(kind, key)
	if err != nil {
		return 0, err
	}
	names := slices.DeleteFunc(slices.Sorted(maps.Keys(samples.All())), func(name string) bool { return !strings.Contains(name, only) })
	if len(names) == 0 {
		return 0, fmt.Errorf("no picture has %q in its name", only)
	}
	fmt.Printf("Reading %d pictures with EXTRACTOR=%s, one request each.\n\n", len(names), kind)

	perfect, right, total := 0, 0, 0
	for _, name := range names {
		verdict, seconds, err := check(reads, pictures, name)
		if err != nil {
			fmt.Printf("FAILED  %-28s %v\n", name, err)
			continue
		}
		mark := "right"
		if len(verdict.Wrong) > 0 {
			mark = "WRONG"
		} else {
			perfect++
		}
		right, total = right+verdict.Right, total+verdict.Total
		fmt.Printf("%s   %-28s %d of %d rows, %.0f s\n", mark, name, verdict.Right, verdict.Total, seconds)
		for _, line := range verdict.Wrong {
			fmt.Printf("          - %s\n", line)
		}
		for _, line := range verdict.Notes {
			fmt.Printf("          (%s)\n", line)
		}
	}
	fmt.Printf("\n%d of %d pictures right, %d of %d rows. Lines in brackets are small differences.\n", perfect, len(names), right, total)
	return len(names) - perfect, nil
}

func check(reads extraction.Extractor, pictures fs.FS, name string) (samples.Verdict, float64, error) {
	var want samples.Rows
	raw, _ := samples.Answer(name)
	if err := json.Unmarshal(raw, &want); err != nil {
		return samples.Verdict{}, 0, fmt.Errorf("read the right answer: %w", err)
	}
	data, err := fs.ReadFile(pictures, name)
	if err != nil {
		return samples.Verdict{}, 0, fmt.Errorf("open the picture: %w", err)
	}
	ctx, cancel := context.WithTimeout(context.Background(), timeout)
	defer cancel()
	start := time.Now()
	answer, err := reads.Extract(ctx, extraction.Photo{Name: name, MediaType: http.DetectContentType(data), Data: data}, categories)
	if err != nil {
		return samples.Verdict{}, 0, err
	}
	seconds := time.Since(start).Seconds()

	// Compare what the app would show, after its own checks.
	reading, err := extraction.Parse(answer, categories)
	if err != nil && !errors.Is(err, extraction.ErrUnreadable) {
		return samples.Verdict{}, 0, err
	}
	got := samples.Rows{Cut: reading.Cut}
	for _, draft := range reading.Drafts {
		got.Rows = append(got.Rows, samples.Row{
			Type: string(draft.Type), Amount: int64(draft.Amount), Merchant: draft.Merchant,
			Date: draft.Date, Category: nameOf(draft.CategoryID), Source: draft.Source,
		})
	}
	return samples.Compare(want, got), seconds, nil
}

func nameOf(id string) string {
	for _, c := range categories {
		if c.ID == id {
			return c.Name
		}
	}
	return ""
}
