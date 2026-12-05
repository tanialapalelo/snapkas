# 05: Auth

Tag: LEARN
Blocked by: 04

## What
Replace the seeded dev user with real accounts: sign-up and login with email + password, logout, a `HttpOnly` session cookie stored in Postgres, sign-up limited to `ALLOWED_EMAILS`, and default categories seeded at sign-up. Protected routes on the web and every API query scoped by the session's `user_id`. This touches the code from 02–04, so expect to refactor. It is large (~5 h): do the API first, then the forms.

## Concepts
- Password hashing (argon2id or bcrypt) and server-side sessions with cookies (`HttpOnly`, `SameSite=Lax`)
- Auth middleware that puts the user in `context`
- A DB transaction (create user + seed categories together)

## Done when
- [ ] Sign-up fails for an email not in `ALLOWED_EMAILS`; succeeds for one that is, and the user has default categories
- [ ] Login sets the cookie; logout deletes the session row; an expired or unknown session gives 401
- [ ] The dev-user seed is gone; every existing endpoint requires a session and scopes by `user_id`
- [ ] Web: sign-up and login forms, a route guard that redirects to login, logout button
- [ ] Browser check: sign up, snap, confirm, log out, log in again, data is still there; a second account sees nothing of the first
- [ ] Feedback loop passes; build log written, Status.md updated

## Tests to write first
- `auth_test`: `SignUp` rejects an email outside `ALLOWED_EMAILS` (case-insensitive match)
- `auth_test`: `SignUp` rejects a duplicate email and a weak/empty password
- `auth_test` (real Postgres): `SignUp` creates the user and all default categories, or neither (transaction rollback)
- `auth_test`: wrong password and unknown email return the same error
- `auth_test`: `UserFromSession` fails for an expired session and for a deleted one
- `repository_test`: user A can never read, update or delete user B's transaction (by id, list, and report inputs)
- Web: the guard redirects to `/login` when `/me` returns 401

## Content capture
Two browsers side by side: account A saves a transaction, account B's list stays empty.
