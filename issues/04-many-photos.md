# 04: Many photos

Tag: LEARN
Blocked by: 03

## What
Add photos in bulk: multi-select in the file picker, drag-drop, and paste (`Cmd+V`). Each photo becomes its own card in a queue; 2–3 uploads run in parallel. A photo that fails (network, timeout, invalid output) turns into an empty manual card, so one bad photo never blocks the others.

## Concepts
- Concurrency limiting on the client (a small parallel queue)
- Drag-drop and clipboard events (`DataTransfer`, `paste`)
- Per-item state (loading / ready / failed) with TanStack Query mutations

## Done when
- [ ] Picker accepts multiple files; drop and paste also add cards
- [ ] Never more than 3 extraction requests in flight at once
- [ ] A failed photo becomes a manual card with a short message; the others are unaffected
- [ ] Each card confirms independently; confirmed cards leave the queue
- [ ] Browser check: drop 5 photos, one of them a non-receipt or broken file
- [ ] Feedback loop passes; build log written, Status.md updated

## Tests to write first
- Queue: with 5 files and a limit of 3, exactly 3 requests start first and the 4th starts when one finishes
- Queue: a rejected request marks only its own card as failed
- Web: a failed card renders as a manual card with empty editable fields and its own UUID
- Web: pasting an image from the clipboard adds one card; pasting text adds none
- Web: non-image files dropped are ignored

## Content capture
Dropping five screenshots at once and watching the cards fill in parallel, with one turning into a manual card.
