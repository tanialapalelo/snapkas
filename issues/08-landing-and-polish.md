# 08: Landing page and polish

Tag: LEARN
Blocked by: 07

## What
The public landing page at `/` that explains "snap → done" with a sign-up button, built from the Figma design and the tokens. Also finish the routes (`/me/...`), and give every screen a loading state and an error state. Last check before you start using it on your own receipts.

## Concepts
- Mapping design tokens into Tailwind and building a responsive page by hand
- Route structure and redirects (signed-in visitors at `/` go to `/me`)
- Honest loading and error states

## Done when
- [ ] `/` matches the Figma landing screen on a phone width and a desktop width
- [ ] Sign-up button leads to sign-up; a signed-in user at `/` is sent to `/me`
- [ ] Every data screen has a loading state and an error state with a retry
- [ ] Copy says photos are not stored
- [ ] Browser check on your phone over the LAN: snap a real receipt end to end
- [ ] Full feedback loop passes; build log written, Status.md updated; run `improve-codebase-architecture` before calling v1 done

## Tests to write first
- Web: signed-out visitor at `/` sees the landing page with a sign-up link
- Web: signed-in visitor at `/` is redirected to `/me`
- Web: a failed summary request shows the error state and the retry button refetches

## Content capture
The phone demo: open Snapkas over Wi-Fi, snap a real receipt, Confirm, see "left" change.
