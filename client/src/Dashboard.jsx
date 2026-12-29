import { useEffect, useRef, useState } from 'react';
import { api } from './api.js';
import { openDocument } from './App.jsx';
import { Avatar, Icon } from './ui.jsx';

const HEADINGS = { all: 'All documents', mine: 'My documents', shared: 'Shared with me' };
const relative = new Intl.RelativeTimeFormat('en', { numeric: 'auto' });

function timeAgo(iso) {
  const minutes = Math.round((new Date(iso) - Date.now()) / 60000);
  if (minutes > -1) return 'just now';
  if (minutes > -60) return relative.format(minutes, 'minute');
  if (minutes > -1440) return relative.format(Math.round(minutes / 60), 'hour');
  return relative.format(Math.round(minutes / 1440), 'day');
}

export default function Dashboard({ view }) {
  const [docs, setDocs] = useState(null);
  const [query, setQuery] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [dragging, setDragging] = useState(false);
  const fileInput = useRef(null);

  const load = () => api('/documents').then(setDocs).catch((e) => setError(e.message));
  useEffect(() => {
    load();
  }, []);

  async function run(action) {
    setBusy(true);
    setError('');
    try {
      await action();
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }

  const create = () => run(async () => openDocument((await api('/documents', { method: 'POST', body: {} })).id));

  function importFile(file) {
    if (!file || busy) return;
    run(async () => {
      if (file.size > 1_000_000) throw new Error('File is larger than 1 MB.');
      const form = new FormData();
      form.append('file', file);
      openDocument((await api('/import', { method: 'POST', body: form })).id);
    });
  }

  const remove = (doc) => {
    if (!window.confirm(`Delete "${doc.title}"? This cannot be undone.`)) return;
    run(async () => {
      await api(`/documents/${doc.id}`, { method: 'DELETE' });
      await load();
    });
  };

  const matching = (list) => list.filter((d) => d.title.toLowerCase().includes(query.trim().toLowerCase()));
  const list = !docs
    ? []
    : matching(
        view === 'mine' ? docs.owned : view === 'shared' ? docs.shared : [...docs.owned, ...docs.shared].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)),
      );

  return (
    <main
      className={`library ${dragging ? 'dragging' : ''}`}
      onDragOver={(e) => {
        e.preventDefault();
        setDragging(true);
      }}
      onDragLeave={(e) => !e.currentTarget.contains(e.relatedTarget) && setDragging(false)}
      onDrop={(e) => {
        e.preventDefault();
        setDragging(false);
        importFile(e.dataTransfer.files[0]);
      }}
    >
      <header className="library-head">
        <h1>{HEADINGS[view]}</h1>
        <label className="search">
          <Icon name="search" />
          <input type="search" placeholder="Search by title" aria-label="Search by title" value={query} onChange={(e) => setQuery(e.target.value)} />
        </label>
      </header>

      <div className="quick">
        <button className="quick-action" onClick={create} disabled={busy}>
          <span className="quick-icon solid"><Icon name="plus" size={20} /></span>
          <span>
            <strong>New document</strong>
            <span className="muted">Start with a blank page</span>
          </span>
        </button>
        <button className="quick-action" onClick={() => fileInput.current.click()} disabled={busy}>
          <span className="quick-icon"><Icon name="upload" size={20} /></span>
          <span>
            <strong>Import a file</strong>
            <span className="muted">Drop .txt, .md or .docx here, up to 1 MB. Images and tables are skipped.</span>
          </span>
        </button>
        <input
          ref={fileInput}
          type="file"
          accept=".txt,.md,.docx"
          hidden
          onChange={(e) => {
            importFile(e.target.files[0]);
            e.target.value = ''; // allow re-selecting the same file
          }}
        />
      </div>

      {error && <p className="error" role="alert">{error}</p>}

      {!docs ? (
        !error && <div className="skeleton" role="status" aria-label="Loading documents" />
      ) : list.length === 0 ? (
        <p className="empty">
          {query ? `No documents match "${query}".` : view === 'shared' ? 'Nothing has been shared with you yet.' : 'No documents yet. Create one or import a file.'}
        </p>
      ) : (
        <div className="table">
          <div className="row head" aria-hidden="true">
            <span>Name</span>
            <span>Owner</span>
            <span>Access</span>
            <span>Updated</span>
          </div>
          <ul>
            {list.map((d) => (
              <li key={d.id} className="row">
                <button className="doc-open" onClick={() => openDocument(d.id)}>
                  <Icon name="file" size={18} />
                  <span>{d.title}</span>
                </button>
                <span className="owner">
                  <Avatar name={d.ownerName} size={22} />
                  {d.role === 'owner' ? 'You' : d.ownerName}
                </span>
                <span>
                  <span className="chip">
                    {d.role === 'editor' ? 'Can edit' : d.role === 'viewer' ? 'View only' : d.sharedCount ? `Shared with ${d.sharedCount}` : 'Private'}
                  </span>
                </span>
                <time className="muted" dateTime={d.updatedAt} title={new Date(d.updatedAt).toLocaleString()}>{timeAgo(d.updatedAt)}</time>
                {d.role === 'owner' && (
                  <button className="icon-btn delete" onClick={() => remove(d)} aria-label={`Delete ${d.title}`} title="Delete">
                    <Icon name="trash" />
                  </button>
                )}
              </li>
            ))}
          </ul>
        </div>
      )}
    </main>
  );
}
