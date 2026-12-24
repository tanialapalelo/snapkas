# Tickets

Tickets are GitHub issues. An agent sees the ticket and this repo, nothing else. The title is a Conventional Commit subject.

    ## What to build
    What is there now, what should be there instead, and where.

    ## Acceptance criteria
    - [ ] 3 to 8 points that a test or QA can check, each saying how

    ## Blocked by
    #N, or none

    ## Read first
    Sections of `issues/prd-v1.md` and the code to start from

One ticket is one pull request that can be reviewed in one sitting.

## Labels

| Label | Meaning | Who adds it |
|---|---|---|
| `ready-for-agent` | Starts the Developer agent | The maintainer |
| `hard` | Agents use a stronger model | The maintainer |
| `ready-for-human` | A person builds it | Anyone |
| `agent-pr` | Opened by the Developer agent | The factory |
| `fix-round-1`, `fix-round-2` | Fix rounds used | The factory |
| `needs-human` | Both rounds are used up; the factory has stopped here | The factory |

## What happens after the label
Label one ticket at a time. A second one waits, and a third pushes the second out of the queue without a message.

1. The Developer says on the ticket that it started, then opens a pull request.
2. The checks run. When they pass, QA tries the app and the Reviewer reads the code. Both write a comment.
3. If something fails, the Developer gets another round, at most two.
4. The maintainer reviews and merges. Agents cannot.

Agents read a ticket only if its author has access to this repository, and only the comments of such people.
