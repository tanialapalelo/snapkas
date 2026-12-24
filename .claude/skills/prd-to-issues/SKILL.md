---
name: prd-to-issues
description: Split the Snapkas PRD into issue files using vertical slices (tracer bullets). Use after write-a-prd.
---

Break `issues/prd-v1.md` into issues, one markdown file each: `issues/NN-<short-name>.md`.

**Vertical slices only.** Each slice cuts through every layer it needs (screen → API → DB → AI) and ends in something Tania can click in the browser. Never slice by layer ("all the backend first"). The first real slice is the thinnest possible core loop: pick a photo → AI extracts → review → confirm → it appears in a list.

Write each one in the shape of `docs/issue-tracker.md`: one ticket is one pull request that can be reviewed in one sitting. The agent sees only the ticket and the repo.

Keep v1 to **≤ 8 issues**. First show the proposed list (title, tag, blocked by, rough hours) and wait for my OK. Point out any slice that looks horizontal or too big (> half a day). After OK: write the files and fill the table in the vault `Status.md`.
