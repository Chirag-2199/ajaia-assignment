# Architecture note

## Shape
React + TipTap (ProseMirror) single-page app, an Express JSON API, and libSQL (SQLite locally, Turso when hosted). `shared/extensions.js` defines the document schema once; the editor, the file importer and server validation all use it.

## Priorities
1. **Not losing work.** Debounced autosave with one request in flight, a visible save state, a warning on tab close, and a version check inside the `UPDATE` so two saves cannot silently overwrite each other.
2. **Access control on the server.** One function, `loadDocument`, decides access for every document route. Outsiders get 404, insufficient roles get 403. The UI hides controls only for convenience.
3. **Faithful, safe formatting.** Documents are stored as ProseMirror JSON, not HTML. Anything the schema does not allow is rejected on save or dropped on import; link protocols are checked.

## Data model
- `users(id, name, email)`
- `documents(id, owner_id, title, content, version, created_at, updated_at)`
- `shares(document_id, user_id, role)`, primary key on the pair

## Tradeoffs
| Choice | Why | Cost |
|---|---|---|
| Autosave with conflict detection, not CRDT | Real-time sync needs a stateful server and much more testing | Simultaneous editors must reconcile by hand |
| Mocked sign-in with signed cookie | Lets reviewers test sharing in seconds | Not secure for real data |
| Import creates a new document | Predictable; never overwrites a draft | No insert into an existing draft |
| Whole document saved each time | Simple and reliable at a 1 MB cap | Inefficient for large documents |
| libSQL | Zero setup locally, hosted option for serverless | Hosted deploy needs a second account |

## Next, with 2-4 more hours
1. Real authentication
2. Version history with restore
3. Live presence, then Yjs for co-editing
4. Export to Markdown and PDF
5. Browser tests committed to the repository and run in CI
