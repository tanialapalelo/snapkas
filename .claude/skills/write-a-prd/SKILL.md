---
name: write-a-prd
description: Turn the grill-me conversation into the Snapkas PRD (the destination document), saved under issues/. Use after grill-me.
---

Write a Product Requirements Document from what we agreed (usually the grill-me conversation above). If something important is still unclear, ask before writing.

Save it as `issues/prd-v1.md` with these sections:

1. **Problem**: what's wrong today, from the user's point of view.
2. **Solution**: one paragraph.
3. **User stories**: "As a <who>, I want <what>, so that <why>". Numbered.
4. **Implementation decisions**: stack, data model (money as integer rupiah), AI call shape (model, structured JSON fields, never auto-save), auth, hosting. Each with a one-line why.
5. **Modules**: for `apps/web` and `apps/api`, the modules created. Mark the deep module(s) we test around (e.g. the extraction parser, the money/report math), with each interface in one line.
6. **Testing decisions**: what gets tested, with which tool, at which boundary. The feedback loop commands.
7. **Out of scope**: what we decided NOT to do (this is the definition of done). Include everything from `Developments/Plan.md` that didn't make v1.

Before writing, show me the proposed module list and wait for my OK. After writing: update the "Stack" and "Feedback loop" sections in `CLAUDE.md`, and copy the PRD into the vault as `00 PRD.md`.
