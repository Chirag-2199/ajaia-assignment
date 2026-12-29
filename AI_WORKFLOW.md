# AI workflow note

## Tools used
Claude (Claude Sonnet 5.6, agentic session with a code workspace).

## Where AI sped up the work
Claude was given the assignment brief and produced the first complete version: stack and scope choices, frontend, backend, tests, deployment config and draft documentation. It also rebuilt the UI after my feedback, fixed a Windows test failure and guided the deployment.

## What was changed or rejected
- I rejected the first UI as dated, and a restyle of it as still not professional enough. It was then rebuilt with a sidebar layout, a document table and a new editor.
- Running the tests on Windows exposed a cleanup failure (locked database file) that had not appeared in Claude's Linux environment. Claude supplied a fix and I re-ran the tests.

## How correctness and UX were checked
By Claude, during the build:
- `npm test`: API tests for permissions and revocation, formatting round-trip, stale-save rejection, input validation and file import
- A scripted Chromium run (not included in the repository): formatting survives reload, sharing between two users, view-only mode, save conflict, and `.docx` / `.md` import
- Visual review of selected screenshots, including a phone-width view

By me:
- Ran `npm test` on Windows (4 passing)
- Deployed to Vercel with a Turso database and tested the live app