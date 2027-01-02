# Snapkas

Snap a receipt or a payment screenshot, check what Claude read, save, done.

<img src="apps/web/public/app-home.png" width="300" alt="Snapkas on a phone: what is left this month, what each of the last seven days took, and the entries of today">

## What it does

- **One number.** The yellow field says what is left until the end of the month, and what that is a day. Rent that is still to be paid and what your goals need are taken off already. A salary that comes back every month counts from the 1st, so the number does not jump on payday.
- **One screenshot, many entries.** A bank or wallet history gives every complete row on it, thirty at most. You check them in one list and press one button. Nothing is saved before that.
- **Never twice.** Before saving, each row is compared with what is there: the same amount and direction, at most a day apart. When the place fits too it is left out, and you can still save it. When only the amount fits, Snapkas asks.
- **One line is enough.** Type `kopi 25rb gopay`, `bensin 35.000 kemarin` or `gaji 9,25jt` and press Enter. It is read by fixed rules on your device, so it is instant and free. What the rules do not cover is asked, never guessed.
- **It remembers you.** A place keeps the last category you gave it, also over what Claude suggests. The five things you record most are buttons on Home: one tap fills them in, a second one saves, and Undo waits ten seconds.
- **What comes back asks you.** Rent, internet or a salary can repeat every week, month or year. On the day it waits on Home: "Internet Rp 350.000. Paid?" Nothing is saved before you say yes. After three similar months Snapkas asks once whether something repeats.
- **Two minutes a week.** After more than three days without an entry, Home offers to fill the gap from a screenshot. "This week" gives three facts: what you spent, the category furthest from your normal week, and what is left for each day. Both are worked out by code, not by Claude.
- **How it was.** The Report shows any week, month or year next to the one before: what each day took, how it added up, and where it went.
- **Your own categories.** Name them, give them an emoji, an order and a limit for the month. The Report shows how much of a limit is used, and nothing warns you. One that has entries can be merged, never deleted.
- **Your data is yours.** "Download everything" in Settings gives one CSV with every entry and every goal deposit, for Google Sheets.
- **Share to Snapkas.** Installed on an Android phone, Snapkas is in the share menu of your screenshots, ten at a time. This needs a small service worker that handles the shared pictures and nothing else: no page and no entry is stored on the phone. An iPhone does not offer this; choose the picture or paste it.
- **Money you only move.** Top-ups, cash from an ATM and transfers between your own accounts are "Moved". They stay visible and count in no total.

## Try the demo

You need Docker (Colima or Docker Desktop) running, Go and pnpm. Once: `cp .env.example .env`.

```sh
make demo
```

Open <http://localhost:5174> and log in as `demo@snapkas.local` with the password `just a demo`. You see three invented months, with a salary on the 25th. The demo has its own database, which is made new at every start, and a pretend photo reader, so it never touches your entries and never asks Claude.

- The pictures to try are in `apps/api/internal/samples/pictures`.
- The pretend reader looks at the file name. Any picture with one of these words in its name gives that case: `history`, `cut`, `topup`, `doubt`, `mixed`, `many`, `slow`, `nonsense`, `error`.
- `make demo QUIET=6` leaves the last six days empty, as if you forgot to record.

## Run it on your laptop

You need Docker (Colima or Docker Desktop) running, Go, pnpm, and the `claude` CLI signed in.

Once: add a line `ALLOWED_EMAILS=you@example.com` to your `.env` file. Only those emails can sign up.

Every time, from this folder:

```sh
make dev
```

Open <http://localhost:5173> and sign up (the first time) or log in. Stop it with `Ctrl+C`.

Start with what comes back every month: in Settings, under "What repeats", add your salary, rent and the like. Without an income the month can only show what you spent, not what is left.

### Copies of your entries

`make dev` copies your entries to a new file in `~/snapkas-backups` at every start, before a new version can change anything. `make backup` makes one at any time. Old copies are never deleted, so clear them out yourself now and then.

To go back, stop Snapkas and name the copy. What was there until then is kept beside it, in a database of its own:

```sh
make restore FILE=~/snapkas-backups/snapkas-2027-01-02_090000.dump
```

A copy holds your money and your login, so keep it off shared folders. It is on the same laptop: put one on another disk sometimes too.

### Forgot your password?

`make password EMAIL=you@example.com` prints a new one and logs out every device. Log in with it, then choose your own in Settings.

## Checks

| Command | What it does |
|---|---|
| `make db && make check` | Lint, unit and API tests. Run before every commit. |
| `make e2e` | Browser tests on a throwaway database with the fake photo reader. |
| `make read-check` | Sends the drawn sample pictures through the real reader and prints what it read right and wrong. One request to Claude for each picture. `ONLY=gopay` reads only the pictures with that word in their name. |
| `make samples` | Takes the sample pictures again after a change to their pages. |

The first `make e2e` needs a browser: `pnpm --dir apps/web exec playwright install chromium`.

## Using it from a phone

Sign up on the laptop first. Then run the command above with `WEB_FLAGS=--host` added after `make dev`, and open the "Network" address it prints on your phone. It is plain HTTP, so anyone on that network could read your password: do this only at home.

Installing it, and with it the share menu, needs HTTPS. So that works once Snapkas is online, and on the laptop itself.

## Putting it online

`docs/deploy.md`: one container plus Postgres, with an API key instead of the `claude` CLI.

## Docs

Spec: `issues/prd-v1.md` · Quality bar: `docs/standards.md` · Factory: `docs/factory.md`
