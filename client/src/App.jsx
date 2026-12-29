import { useEffect, useState } from 'react';
import { api } from './api.js';
import Dashboard from './Dashboard.jsx';
import DocumentPage from './DocumentPage.jsx';
import { Avatar, Icon } from './ui.jsx';

const docIdFromHash = () => window.location.hash.match(/^#\/doc\/([\w-]+)$/)?.[1] ?? null;
export const openDocument = (id) => (window.location.hash = id ? `/doc/${id}` : '');

const NAV = [
  { view: 'all', label: 'All documents', icon: 'files' },
  { view: 'mine', label: 'My documents', icon: 'user' },
  { view: 'shared', label: 'Shared with me', icon: 'users' },
];

function initialTheme() {
  try {
    const saved = localStorage.getItem('theme');
    if (saved) return saved;
  } catch {
    // storage can be unavailable; fall back to the system setting
  }
  return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
}

export default function App() {
  const [user, setUser] = useState(undefined); // undefined = still checking
  const [users, setUsers] = useState([]);
  const [docId, setDocId] = useState(docIdFromHash);
  const [view, setView] = useState('all');
  const [theme, setTheme] = useState(initialTheme);
  const [error, setError] = useState('');

  useEffect(() => {
    const onHash = () => setDocId(docIdFromHash());
    window.addEventListener('hashchange', onHash);
    api('/users').then(setUsers).catch((e) => setError(e.message));
    api('/me').then(setUser).catch(() => setUser(null));
    return () => window.removeEventListener('hashchange', onHash);
  }, []);

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
  }, [theme]);

  function toggleTheme() {
    const next = theme === 'dark' ? 'light' : 'dark';
    setTheme(next);
    try {
      localStorage.setItem('theme', next);
    } catch {
      // the choice just won't be remembered
    }
  }

  async function signIn(userId) {
    setError('');
    try {
      setUser(await api('/login', { method: 'POST', body: { userId } }));
    } catch (e) {
      setError(e.message);
    }
  }

  async function signOut() {
    openDocument(null);
    await api('/logout', { method: 'POST' }).catch(() => {});
    setView('all');
    setUser(null);
  }

  function show(nextView) {
    setView(nextView);
    openDocument(null);
  }

  if (user === undefined) return <div className="boot" role="status" aria-label="Loading" />;

  if (!user) {
    return (
      <main className="signin">
        <section className="signin-art" aria-hidden="true">
          <div className="sheet">
            <h2>Launch plan</h2>
            <p>Draft the brief, <mark>review it with the team</mark> and ship on Friday.</p>
            <ul>
              <li>Write in rich text</li>
              <li>Import Word, Markdown or text</li>
              <li>Share to view or edit</li>
            </ul>
          </div>
        </section>
        <section className="signin-panel">
          <span className="logo"><Icon name="logo" size={20} /></span>
          <h1>Sign in to Ajaia Docs</h1>
          <p className="muted">This is a demo. Choose a test account; there is no password.</p>
          {error && <p className="error" role="alert">{error}</p>}
          <div className="accounts">
            {users.map((u) => (
              <button key={u.id} className="account" onClick={() => signIn(u.id)}>
                <Avatar name={u.name} size={36} />
                <span>
                  <strong>{u.name}</strong>
                  <span className="muted">{u.email}</span>
                </span>
              </button>
            ))}
          </div>
        </section>
      </main>
    );
  }

  return (
    <div className="shell">
      <aside className="sidebar">
        <button className="brand" onClick={() => show('all')}>
          <span className="logo"><Icon name="logo" /></span>
          Ajaia Docs
        </button>
        <nav aria-label="Library">
          {NAV.map((item) => (
            <button key={item.view} className="nav-item" aria-current={!docId && view === item.view ? 'page' : undefined} onClick={() => show(item.view)}>
              <Icon name={item.icon} />
              {item.label}
            </button>
          ))}
        </nav>
        <div className="account-bar">
          <Avatar name={user.name} size={30} />
          <span className="account-name">{user.name}</span>
          <button className="icon-btn" onClick={toggleTheme} aria-label={theme === 'dark' ? 'Use light theme' : 'Use dark theme'} title="Theme">
            <Icon name={theme === 'dark' ? 'sun' : 'moon'} />
          </button>
          <button className="icon-btn" onClick={signOut} aria-label="Switch user" title="Switch user">
            <Icon name="logout" />
          </button>
        </div>
      </aside>
      <div className="content">
        {docId ? (
          <DocumentPage key={docId} id={docId} users={users.filter((u) => u.id !== user.id)} />
        ) : (
          <Dashboard view={view} />
        )}
      </div>
    </div>
  );
}
