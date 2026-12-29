import { randomUUID } from 'node:crypto';
import express from 'express';
import multer from 'multer';
import { requireUser, startSession, endSession } from './auth.js';
import { serializeContent } from './content.js';
import { importFile, MAX_UPLOAD_BYTES } from './importFile.js';
import { HttpError } from './errors.js';
import { EMPTY_DOC } from '../shared/extensions.js';

const RANK = { viewer: 1, editor: 2, owner: 3 };

function cleanTitle(title) {
  if (typeof title !== 'string' || !title.trim()) throw new HttpError(400, 'Title cannot be empty.');
  if (title.trim().length > 200) throw new HttpError(400, 'Title is limited to 200 characters.');
  return title.trim();
}

export function createApp(db) {
  const app = express();
  app.use(express.json({ limit: '2mb' }));
  const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: MAX_UPLOAD_BYTES, files: 1 } });
  const auth = requireUser(db);
  const one = async (sql, args) => (await db.execute({ sql, args })).rows[0];
  const all = async (sql, args = []) => (await db.execute({ sql, args })).rows.map((r) => ({ ...r }));

  /** Single place where document access is decided. */
  async function loadDocument(req, minimumRole) {
    const row = await one(
      `SELECT d.*, u.name AS owner_name,
              CASE WHEN d.owner_id = ? THEN 'owner' ELSE s.role END AS role
         FROM documents d
         JOIN users u ON u.id = d.owner_id
         LEFT JOIN shares s ON s.document_id = d.id AND s.user_id = ?
        WHERE d.id = ?`,
      [req.user.id, req.user.id, req.params.id],
    );
    // 404 rather than 403 for outsiders, so document ids are not confirmed.
    if (!row || !row.role) throw new HttpError(404, 'Document not found.');
    if (RANK[row.role] < RANK[minimumRole]) {
      throw new HttpError(403, minimumRole === 'owner' ? 'Only the owner can do this.' : 'You have view-only access.');
    }
    return row;
  }

  const present = (row) => ({
    id: row.id,
    title: row.title,
    content: JSON.parse(row.content),
    version: row.version,
    role: row.role,
    ownerName: row.owner_name,
    updatedAt: row.updated_at,
  });

  async function insertDocument(userId, title, content) {
    const id = randomUUID();
    const now = new Date().toISOString();
    await db.execute({
      sql: `INSERT INTO documents (id, owner_id, title, content, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?)`,
      args: [id, userId, title, serializeContent(content), now, now],
    });
    return id;
  }

  app.get('/api/users', async (_req, res) => res.json(await all('SELECT id, name, email FROM users ORDER BY name')));

  app.post('/api/login', async (req, res) => {
    const user = await one('SELECT id, name, email FROM users WHERE id = ?', [String(req.body?.userId ?? '')]);
    if (!user) throw new HttpError(400, 'Unknown user.');
    startSession(res, user.id);
    res.json({ ...user });
  });

  app.post('/api/logout', (_req, res) => {
    endSession(res);
    res.status(204).end();
  });

  app.get('/api/me', auth, (req, res) => res.json(req.user));

  app.get('/api/documents', auth, async (req, res) => {
    const columns = 'd.id, d.title, d.updated_at AS updatedAt, u.name AS ownerName';
    const owned = await all(
      `SELECT ${columns}, 'owner' AS role,
              (SELECT COUNT(*) FROM shares s WHERE s.document_id = d.id) AS sharedCount
         FROM documents d JOIN users u ON u.id = d.owner_id
        WHERE d.owner_id = ? ORDER BY d.updated_at DESC`,
      [req.user.id],
    );
    const shared = await all(
      `SELECT ${columns}, s.role
         FROM shares s JOIN documents d ON d.id = s.document_id JOIN users u ON u.id = d.owner_id
        WHERE s.user_id = ? ORDER BY d.updated_at DESC`,
      [req.user.id],
    );
    res.json({ owned, shared });
  });

  app.post('/api/documents', auth, async (req, res) => {
    const title = req.body?.title === undefined ? 'Untitled document' : cleanTitle(req.body.title);
    const id = await insertDocument(req.user.id, title, req.body?.content ?? EMPTY_DOC);
    res.status(201).json({ id });
  });

  app.post('/api/import', auth, upload.single('file'), async (req, res) => {
    if (!req.file) throw new HttpError(400, 'Choose a file to import.');
    // Multer decodes filenames as latin1; recover UTF-8 names.
    const name = Buffer.from(req.file.originalname, 'latin1').toString('utf8');
    const { title, content } = await importFile(name, req.file.buffer);
    res.status(201).json({ id: await insertDocument(req.user.id, title, content) });
  });

  app.get('/api/documents/:id', auth, async (req, res) => res.json(present(await loadDocument(req, 'viewer'))));

  app.patch('/api/documents/:id', auth, async (req, res) => {
    const doc = await loadDocument(req, 'editor');
    const { title, content, version } = req.body ?? {};
    if (title === undefined && content === undefined) throw new HttpError(400, 'Nothing to update.');
    const now = new Date().toISOString();
    const nextTitle = title === undefined ? null : cleanTitle(title);

    if (content === undefined) {
      await db.execute({
        sql: 'UPDATE documents SET title = ?, updated_at = ? WHERE id = ?',
        args: [nextTitle, now, doc.id],
      });
    } else {
      if (!Number.isInteger(version)) throw new HttpError(400, 'A version number is required.');
      // The version check is part of the UPDATE, so two concurrent saves cannot both win.
      const result = await db.execute({
        sql: `UPDATE documents SET content = ?, title = COALESCE(?, title), version = version + 1, updated_at = ?
               WHERE id = ? AND version = ?`,
        args: [serializeContent(content), nextTitle, now, doc.id, version],
      });
      if (!result.rowsAffected) throw new HttpError(409, 'Someone else saved a newer version of this document.');
    }
    const saved = await loadDocument(req, 'editor');
    res.json({ title: saved.title, version: saved.version, updatedAt: saved.updated_at });
  });

  app.delete('/api/documents/:id', auth, async (req, res) => {
    const doc = await loadDocument(req, 'owner');
    await db.batch(
      [
        { sql: 'DELETE FROM shares WHERE document_id = ?', args: [doc.id] },
        { sql: 'DELETE FROM documents WHERE id = ?', args: [doc.id] },
      ],
      'write',
    );
    res.status(204).end();
  });

  const listShares = (documentId) =>
    all(
      `SELECT u.id AS userId, u.name, u.email, s.role FROM shares s JOIN users u ON u.id = s.user_id
        WHERE s.document_id = ? ORDER BY u.name`,
      [documentId],
    );

  app.get('/api/documents/:id/shares', auth, async (req, res) => {
    const doc = await loadDocument(req, 'owner');
    res.json(await listShares(doc.id));
  });

  app.put('/api/documents/:id/shares', auth, async (req, res) => {
    const doc = await loadDocument(req, 'owner');
    const email = String(req.body?.email ?? '').trim().toLowerCase();
    const role = req.body?.role;
    if (!['viewer', 'editor'].includes(role)) throw new HttpError(400, 'Role must be viewer or editor.');
    const target = await one('SELECT id FROM users WHERE email = ?', [email]);
    if (!target) throw new HttpError(404, 'No user with that email.');
    if (target.id === doc.owner_id) throw new HttpError(400, 'You already own this document.');
    await db.execute({
      sql: `INSERT INTO shares (document_id, user_id, role) VALUES (?, ?, ?)
            ON CONFLICT (document_id, user_id) DO UPDATE SET role = excluded.role`,
      args: [doc.id, target.id, role],
    });
    res.json(await listShares(doc.id));
  });

  app.delete('/api/documents/:id/shares/:userId', auth, async (req, res) => {
    const doc = await loadDocument(req, 'owner');
    await db.execute({ sql: 'DELETE FROM shares WHERE document_id = ? AND user_id = ?', args: [doc.id, req.params.userId] });
    res.json(await listShares(doc.id));
  });

  app.use('/api', () => {
    throw new HttpError(404, 'Not found.');
  });

  app.use((err, _req, res, _next) => {
    if (err instanceof multer.MulterError) {
      const tooBig = err.code === 'LIMIT_FILE_SIZE';
      return res.status(tooBig ? 413 : 400).json({ error: tooBig ? 'File is larger than 1 MB.' : 'Upload failed.' });
    }
    if (err.type === 'entity.too.large') return res.status(413).json({ error: 'Document is too large.' });
    if (err.type === 'entity.parse.failed') return res.status(400).json({ error: 'Request body is not valid JSON.' });
    if (err instanceof HttpError) return res.status(err.status).json({ error: err.message });
    console.error(err);
    res.status(500).json({ error: 'Something went wrong on the server.' });
  });

  return app;
}
