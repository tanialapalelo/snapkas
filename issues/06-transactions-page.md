# 06: Transactions page

Tag: LEARN
Blocked by: 05

## What
A proper transactions page under `/me/transactions`: grouped by day, filtered by month, paginated, with edit and delete. Cache is invalidated after confirm, edit and delete so every screen stays correct without a manual refresh. Manual add (from 02) moves here too.

## Concepts
- Pagination that is bounded and uses the `(user_id, date)` index
- TanStack Query cache invalidation after mutations
- Grouping and date handling without timezone surprises (a transaction's date is a calendar date)

## Done when
- [ ] `GET /transactions?month=YYYY-MM&page=N` returns a bounded page, sorted by date desc
- [ ] List grouped by day with a day subtotal; month picker changes the data
- [ ] Edit and delete work and the list updates without a reload; delete asks for confirmation in the UI
- [ ] `PUT`/`DELETE` of another user's id returns 404
- [ ] Browser check: edit an amount, delete a row, switch months
- [ ] Feedback loop passes; build log written, Status.md updated

## Tests to write first
- `repository_test`: `List` for a month excludes rows from the previous and next month (boundary: first and last day)
- `repository_test`: page size is capped even when the client asks for more
- `repository_test`: `Update` and `Delete` with another user's id affect zero rows
- `service_test`: `Update` rejects amount ≤ 0 and a category that is not the user's
- Web: transactions with different dates render under separate day headings, in order
- Web: after delete succeeds, the row disappears (cache invalidated)

## Content capture
Switching months and editing a row, with the day subtotal changing live.
