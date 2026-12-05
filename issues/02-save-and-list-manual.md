# 02: Save and list a transaction by hand

Tag: LEARN
Blocked by: 01

## What
The first full vertical slice, without the AI: a manual add form posts a transaction, the API stores it, and a plain list shows it. Migrations create `categories` and `transactions`, plus one seeded dev user and default categories (a stand-in until issue 05). The browser generates the UUID that becomes the primary key, so a retry never duplicates.

## Concepts
- Idempotent insert (`INSERT … ON CONFLICT DO NOTHING`) with a browser-made UUID
- Money as `BIGINT` rupiah end to end (`Rupiah` in Go, `lib/money` in TS)
- `handler → service → repository` with `pgx`, and Zod parsing of API responses

## Done when
- [ ] Migrations for `users`, `categories`, `transactions` and the index `(user_id, date)` run up and down; a dev user and default categories are seeded
- [ ] `POST /transactions` saves; posting the same UUID twice leaves one row and returns success both times
- [ ] `GET /transactions` returns the dev user's rows, newest first
- [ ] `lib/money` is the only place rupiah is formatted or parsed
- [ ] Browser check: add "Kopi, Rp 25.000, expense", it appears in the list; double-click Save, still one row
- [ ] Feedback loop passes; build log `02 - …md` written, Status.md updated

## Tests to write first
- `money.test.ts`: `formatRupiah(25000)` gives `Rp 25.000`; `parseRupiah("25.000")`, `"Rp25000"` and `"25000"` all give `25000`; garbage and negatives are rejected
- `repository_test` (real Postgres): `Create` then `List` returns the row
- `repository_test`: `Create` twice with the same UUID leaves exactly one row and no error
- `repository_test`: rows of another `user_id` never appear in `List`
- `service_test`: amount ≤ 0 is rejected before touching the repository
- Web: the add form sends the UUID it generated, and the same UUID on a second submit

## Content capture
Hammering the Save button and showing the row count stay at 1 in `psql`.
