# 03: Core loop, one photo

Tag: LEARN
Blocked by: 02

## What
The heart of Snapkas: pick one photo, resize it in the browser (~1600 px), upload it as multipart, the API asks Claude Haiku 5.5 for structured JSON, `extraction.Parse` validates it, and the web shows one editable review card with doubtful fields highlighted. Nothing is saved until Confirm, which reuses the save endpoint from 02. The image is processed in memory and never stored. This is the biggest slice (~4.5 h); take a break between the API half and the card half.

## Concepts
- Multipart upload, request body size limit, and the official Anthropic Go SDK with a timeout on every call
- Structured output and never trusting model output (`extraction.Parse`)
- Controlled form state in a review card

## Done when
- [ ] `POST /extractions` (multipart) returns a validated draft: `type, amount, merchant, date, category, source, doubtful[]`
- [ ] Invalid or malformed model output returns a clear error, never a half-valid draft
- [ ] The Claude API key exists only in `apps/api/.env`
- [ ] Review card shows doubtful fields highlighted; Confirm saves with the card's UUID; the new transaction shows in the list
- [ ] Browser check with a real receipt and a real GoPay/bank screenshot
- [ ] Feedback loop passes (Claude faked in tests); build log written, Status.md updated

## Tests to write first
- `extraction_test` (table-driven, fixtures of real responses): valid expense parses; valid income parses
- `extraction_test`: rejects amount ≤ 0, unknown type, bad date, category not in the user's list, malformed JSON
- `extraction_test`: unknown `doubtful` field names are rejected or dropped (decide, then assert)
- `handler_test` (fake `Extractor`): oversize body gives 413; non-image gives 400; extractor timeout gives a mapped error
- Web: the review card highlights exactly the fields in `doubtful`
- Web: Confirm sends the card's UUID and the edited values, not the original draft
- `resizeImage` test: output is never larger than `maxPx` on its longest side

## Content capture
Snap a real receipt, watch the card fill itself, the yellow "check this" field, then Confirm.
