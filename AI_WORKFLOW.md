# AI workflow note

> Sections marked **[YOU]** must be written by the candidate. Delete this line and the markers before submitting.

## Tools used
Claude (Claude Sonnet 5.6, agentic session with a code workspace). **[YOU: add any others.]**

## Where AI sped up the work
Claude was given the assignment brief and produced the first complete version: stack and scope choices, frontend, backend, tests, deployment config and draft documentation.

## What was changed or rejected
**[YOU: list what you changed, simplified or rejected after reviewing the code and using the app.]**

## How correctness and UX were checked
By Claude, during the build:
- `npm test`: API tests for permissions and revocation, formatting round-trip, stale-save rejection, input validation and file import
- A scripted Chromium run: formatting survives reload, sharing between two users, view-only mode, save conflict, and `.docx` / `.md` import
- Visual review of selected screenshots, including a phone-width view

**[YOU: what you tested yourself, locally and on the live URL, and what you found.]**
