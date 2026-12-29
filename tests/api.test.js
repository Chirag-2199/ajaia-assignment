import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { openDb } from '../server/db.js';
import { createApp } from '../server/app.js';

let server, base, dir, db;

before(async () => {
  dir = mkdtempSync(path.join(tmpdir(), 'docs-test-'));
  db = await openDb(`file:${path.join(dir, 'test.db')}`);
  server = createApp(db).listen(0);
  base = `http://127.0.0.1:${server.address().port}/api`;
});
after(() => {
  server.close();
  db.close();
  try {
    rmSync(dir, { recursive: true, force: true });
  } catch (err) {
    // Windows can keep the database file locked briefly; a leftover temp folder is harmless.
    if (err.code !== 'EBUSY' && err.code !== 'EPERM') throw err;
  }
});

async function signIn(userId) {
  const res = await fetch(`${base}/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ userId }),
  });
  const cookie = res.headers.get('set-cookie').split(';')[0];
  return async (method, url, body) => {
    const form = body instanceof FormData;
    const r = await fetch(base + url, {
      method,
      headers: { cookie, ...(body && !form ? { 'Content-Type': 'application/json' } : {}) },
      body: body && !form ? JSON.stringify(body) : body,
    });
    return { status: r.status, body: r.status === 204 ? null : await r.json() };
  };
}

const rich = {
  type: 'doc',
  content: [
    { type: 'heading', attrs: { level: 2 }, content: [{ type: 'text', text: 'Plan' }] },
    {
      type: 'bulletList', content: [{
        type: 'listItem', content: [{
          type: 'paragraph', content: [
            { type: 'text', marks: [{ type: 'bold' }, { type: 'underline' }], text: 'Ship' }]
        }]
      }]
    },
  ],
};

test('sharing controls who can read, edit and manage a document', async () => {
  const alice = await signIn('u_alice');
  const bob = await signIn('u_bob');
  const carol = await signIn('u_carol');
  const { body: { id } } = await alice('POST', '/documents', { title: 'Roadmap' });
  const url = `/documents/${id}`;

  assert.equal((await bob('GET', url)).status, 404);

  await alice('PUT', `${url}/shares`, { email: 'bob@example.com', role: 'viewer' });
  assert.equal((await bob('GET', url)).body.role, 'viewer');
  assert.equal((await bob('PATCH', url, { content: rich, version: 1 })).status, 403);
  assert.equal((await bob('GET', '/documents')).body.shared[0].id, id);
  assert.equal((await bob('GET', '/documents')).body.owned.length, 0);

  await alice('PUT', `${url}/shares`, { email: 'bob@example.com', role: 'editor' });
  assert.equal((await bob('PATCH', url, { content: rich, version: 1 })).status, 200);
  assert.equal((await bob('PUT', `${url}/shares`, { email: 'carol@example.com', role: 'editor' })).status, 403);
  assert.equal((await bob('DELETE', url)).status, 403);
  assert.equal((await carol('GET', url)).status, 404);

  await alice('DELETE', `${url}/shares/u_bob`);
  assert.equal((await bob('GET', url)).status, 404);
});

test('formatting survives a save and reopen; stale saves are rejected', async () => {
  const alice = await signIn('u_alice');
  const { body: { id } } = await alice('POST', '/documents', {});
  const url = `/documents/${id}`;
  assert.equal((await alice('PATCH', url, { content: rich, version: 1 })).body.version, 2);
  assert.deepEqual((await alice('GET', url)).body.content.content[0], rich.content[0]);
  assert.match(JSON.stringify((await alice('GET', url)).body.content), /underline/);
  assert.equal((await alice('PATCH', url, { content: rich, version: 1 })).status, 409);
});

test('invalid input is rejected', async () => {
  const alice = await signIn('u_alice');
  const { body: { id } } = await alice('POST', '/documents', {});
  const url = `/documents/${id}`;
  assert.equal((await alice('PATCH', url, { title: '   ' })).status, 400);
  assert.equal((await alice('PATCH', url, { content: { type: 'nope' }, version: 1 })).status, 400);
  const evil = {
    type: 'doc', content: [{
      type: 'paragraph', content: [
        { type: 'text', text: 'x', marks: [{ type: 'link', attrs: { href: 'javascript:alert(1)' } }] }]
    }]
  };
  assert.equal((await alice('PATCH', url, { content: evil, version: 1 })).status, 400);
  assert.equal((await alice('PUT', `${url}/shares`, { email: 'alice@example.com', role: 'editor' })).status, 400);
  assert.equal((await fetch(`${base}/documents`, { headers: { cookie: 'session=u_alice.forged' } })).status, 401);
});

test('markdown and text import create editable documents; other types are refused', async () => {
  const alice = await signIn('u_alice');
  const upload = (name, text) => {
    const form = new FormData();
    form.append('file', new Blob([text]), name);
    return alice('POST', '/import', form);
  };
  const md = await upload('Notes.md', '# Title\n\n- **one**\n- two\n\n<script>alert(1)</script>\n\n[bad](javascript:alert(1))');
  assert.equal(md.status, 201);
  const doc = (await alice('GET', `/documents/${md.body.id}`)).body;
  assert.equal(doc.title, 'Notes');
  assert.deepEqual(doc.content.content.slice(0, 2).map((n) => n.type), ['heading', 'bulletList']);
  assert.doesNotMatch(JSON.stringify(doc.content), /javascript:|<script/);

  const txt = await upload('a.txt', 'line one\n\n<b>literal</b>');
  const plain = (await alice('GET', `/documents/${txt.body.id}`)).body;
  assert.equal(plain.content.content[2].content[0].text, '<b>literal</b>');

  assert.equal((await upload('image.png', 'x')).status, 415);
  assert.equal((await upload('broken.docx', 'not a zip')).status, 400);
  assert.equal((await upload('big.txt', 'a'.repeat(1_000_001))).status, 413);
});
