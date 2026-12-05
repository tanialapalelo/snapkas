---
name: prd-to-issues
description: Split the Snapkas PRD into issue files using vertical slices (tracer bullets). Use after write-a-prd.
---

Break `issues/prd-v1.md` into issues, one markdown file each: `issues/NN-<short-name>.md`.

**Vertical slices only.** Each slice cuts through every layer it needs (screen → API → DB → AI) and ends in something Tania can click in the browser. Never slice by layer ("all the backend first"). The first real slice is the thinnest possible core loop: pick a photo → AI extracts → review → confirm → it appears in a list.

Each issue file contains:
- `# NN: <title>`
- `Tag:` `LEARN` (Tania writes it; the tutor gives hints only) or `SETUP` (tooling/config; the tutor may give exact commands, Tania still runs them and writes the files). There is no AFK tag in this repo.
- `Blocked by:` issue numbers or `none`
- `What`: 2–4 sentences.
- `Concepts`: the 1–3 things she'll learn (e.g. "multipart upload", "structured output", "DB transaction").
- `Done when`: checkable bullets (tests pass + a browser check + build log written).
- `Tests to write first`: test names and what they assert (no test code).
- `Content capture`: one moment worth screen-recording.

Keep v1 to **≤ 8 issues**. First show the proposed list (title, tag, blocked by, rough hours) and wait for my OK. Point out any slice that looks horizontal or too big (> half a day). After OK: write the files and fill the table in the vault `Status.md`.
