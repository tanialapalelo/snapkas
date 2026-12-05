# 07: Dashboard

Tag: LEARN
Blocked by: 06

## What
The "am I OK?" screen at `/me`: spent, income, left (income − spent) for the current month, the top 3 spending categories, and the most recent transactions. The numbers come from a deep, well-tested `report.Summarize` function in the API.

## Concepts
- Keeping business logic in a pure function that is easy to test (`report.Summarize`)
- SQL aggregation vs. computing in Go (choose, and explain why in the build log)
- Rendering server-provided numbers without recomputing them in the UI

## Done when
- [ ] `GET /summary?month=YYYY-MM` returns spent, income, left, top 3 categories
- [ ] Dashboard shows the four blocks plus recent transactions, with an empty state for a new month
- [ ] Saving a transaction updates the dashboard without a reload
- [ ] Browser check: the numbers match a hand calculation from the list
- [ ] Feedback loop passes; build log written, Status.md updated

## Tests to write first
- `report_test` (table-driven): empty input gives zeros and no categories
- `report_test`: `left = income − spent`, and can be negative
- `report_test`: top 3 are ordered by total spent; ties are broken deterministically; income is never counted as a category
- `report_test`: only transactions inside the month count (first and last day)
- Web: given a summary response, the dashboard renders spent, income and left with `formatRupiah`
- Web: a response with a negative `left` is shown clearly (not as `Rp -…` garbage)

## Content capture
Confirming a receipt and watching "left" and the top category change on the dashboard.
