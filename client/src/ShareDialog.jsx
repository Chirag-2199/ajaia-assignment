import { useEffect, useRef, useState } from 'react';
import { api } from './api.js';
import { Avatar } from './ui.jsx';

export default function ShareDialog({ docId, users, onClose }) {
  const dialog = useRef(null);
  const [shares, setShares] = useState([]);
  const [email, setEmail] = useState('');
  const [role, setRole] = useState('editor');
  const [error, setError] = useState('');
  const path = `/documents/${docId}/shares`;

  useEffect(() => {
    if (!dialog.current.open) dialog.current.showModal();
    api(path).then(setShares).catch((e) => setError(e.message));
  }, [path]);

  async function update(request) {
    setError('');
    try {
      setShares(await request());
      return true;
    } catch (e) {
      setError(e.message);
      return false;
    }
  }

  const grant = (targetEmail, targetRole) => update(() => api(path, { method: 'PUT', body: { email: targetEmail, role: targetRole } }));

  async function submit(e) {
    e.preventDefault();
    if (await grant(email, role)) setEmail('');
  }

  return (
    <dialog ref={dialog} onClose={onClose}>
      <h2>Share document</h2>
      <form onSubmit={submit} className="share-form">
        <input type="email" list="people" required placeholder="Email address" aria-label="Email address" value={email} onChange={(e) => setEmail(e.target.value)} />
        <datalist id="people">
          {users.map((u) => <option key={u.id} value={u.email}>{u.name}</option>)}
        </datalist>
        <select aria-label="Permission" value={role} onChange={(e) => setRole(e.target.value)}>
          <option value="editor">Can edit</option>
          <option value="viewer">Can view</option>
        </select>
        <button className="primary">Share</button>
      </form>
      <p className="muted small">Demo accounts: {users.map((u) => u.email).join(', ')}</p>
      {error && <p className="error" role="alert">{error}</p>}
      <ul className="share-list">
        {shares.length === 0 && <li className="muted">Only you have access.</li>}
        {shares.map((s) => (
          <li key={s.userId}>
            <Avatar name={s.name} size={30} />
            <span>{s.name} <span className="muted small">{s.email}</span></span>
            <select aria-label={`Permission for ${s.name}`} value={s.role} onChange={(e) => grant(s.email, e.target.value)}>
              <option value="editor">Can edit</option>
              <option value="viewer">Can view</option>
            </select>
            <button onClick={() => update(() => api(`${path}/${s.userId}`, { method: 'DELETE' }))}>Remove</button>
          </li>
        ))}
      </ul>
      <button className="done" onClick={() => dialog.current.close()}>Done</button>
    </dialog>
  );
}
