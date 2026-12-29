# Ajaia Docs

A lightweight collaborative document editor: rich-text editing with autosave, file import, sharing with view/edit roles, and SQLite persistence.

## Run locally

Requires Node.js 20 or newer. No accounts or external services needed.

```bash
npm install
npm run dev          # UI on http://localhost:5173, API on :3001
```

Production-style, on one port:

```bash
npm run build
npm start            # http://localhost:3001
```

Tests: `npm test`

Data is stored in `data/app.db`. Delete the `data` folder to reset.

## Test accounts

Sign-in is mocked on purpose: click an account, no password.

| Name | Email |
|---|---|
| Alice Sharma | alice@example.com |
| Bob Mehta | bob@example.com |
| Carol Iyer | carol@example.com |

**Try sharing:** sign in as Alice, create a document, **Share** it with `bob@example.com`, then **Switch user** to Bob and open it under **Shared with me**. Use a private window to be both users at once.

## Features

- Create, rename, delete, autosave (Ctrl/Cmd+S saves immediately)
- Bold, italic, underline, headings 1-3, bulleted and numbered lists, undo/redo
- Import `.txt`, `.md`, `.docx` (up to 1 MB) as a new document. Sample files are in `samples/`. Images and tables are not imported.
- Owner can grant "Can edit" or "Can view", change it, or remove it
- A stale save is refused, and the user can keep their text as a copy

## Deploy (Vercel + Turso, free tiers)

1. Create a database at https://app.turso.tech. Copy its `libsql://` URL and create an auth token.
2. Push this folder to a GitHub repository and import it in Vercel.
3. Set environment variables `DATABASE_URL`, `DATABASE_AUTH_TOKEN` and `SESSION_SECRET` (output of `openssl rand -hex 32`).
4. Deploy, then run the sharing walkthrough above on the live URL.

Tables and test accounts are created automatically. Any Node host also works (`npm install && npm run build`, then `npm start`) with the same variables plus `NODE_ENV=production`. Without a hosted database, data is lost when a host with a temporary disk restarts.

**Note:** because sign-in is mocked, anyone with the live URL can use any test account. Do not put real content in it.

## Known limits

- No real-time co-editing; concurrent saves produce a conflict notice
- A title rename by two people at once: the last one wins
- No real authentication, sign-up or rate limiting
- No images, tables, version history or export
