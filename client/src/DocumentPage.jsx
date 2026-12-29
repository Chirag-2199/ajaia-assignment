import { useEffect, useState } from 'react';
import { EditorContent, useEditor, useEditorState } from '@tiptap/react';
import { extensions } from '../../shared/extensions.js';
import { api } from './api.js';
import { openDocument } from './App.jsx';
import { useAutosave } from './useAutosave.js';
import Toolbar from './Toolbar.jsx';
import ShareDialog from './ShareDialog.jsx';
import { Avatar, Icon } from './ui.jsx';

export default function DocumentPage({ id, users }) {
  const [doc, setDoc] = useState(null);
  const [error, setError] = useState('');
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    setDoc(null);
    api(`/documents/${id}`).then(setDoc).catch((e) => setError(e.message));
  }, [id, reloadKey]);

  if (error) {
    return (
      <main className="canvas">
        <p className="error" role="alert">{error}</p>
        <button onClick={() => openDocument(null)}>Back to documents</button>
      </main>
    );
  }
  if (!doc) return <div className="skeleton canvas" role="status" aria-label="Loading document" />;
  return <Editor doc={doc} users={users} reload={() => setReloadKey((k) => k + 1)} />;
}

const STATUS = { saved: 'Saved', unsaved: 'Unsaved changes', saving: 'Saving…', error: 'Not saved', conflict: 'Not saved' };

function Editor({ doc, users, reload }) {
  const canEdit = doc.role !== 'viewer';
  const [title, setTitle] = useState(doc.title);
  const [savedTitle, setSavedTitle] = useState(doc.title);
  const [titleError, setTitleError] = useState('');
  const [sharing, setSharing] = useState(false);
  const { status, message, queue, flush } = useAutosave(doc.id, doc.version);

  const editor = useEditor({
    extensions,
    content: doc.content,
    editable: canEdit,
    editorProps: { attributes: { class: 'prose', 'aria-label': 'Document body' } },
    onUpdate: ({ editor }) => queue(editor.getJSON()),
  });
  const words = useEditorState({
    editor,
    selector: ({ editor }) => editor?.getText().split(/\s+/).filter(Boolean).length ?? 0,
  });

  useEffect(() => {
    const onKey = (e) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 's') {
        e.preventDefault();
        flush();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [flush]);

  async function rename() {
    const next = title.trim();
    setTitleError('');
    if (!next) return setTitle(savedTitle);
    if (next === savedTitle) return;
    try {
      const saved = await api(`/documents/${doc.id}`, { method: 'PATCH', body: { title: next }, keepalive: true });
      setSavedTitle(saved.title);
      setTitle(saved.title);
    } catch (e) {
      setTitleError(`Rename failed: ${e.message}`);
    }
  }

  async function saveCopy() {
    try {
      const { id } = await api('/documents', {
        method: 'POST',
        body: { title: `${savedTitle.slice(0, 190)} (my copy)`, content: editor.getJSON() },
      });
      openDocument(id);
    } catch (e) {
      setTitleError(e.message);
    }
  }

  return (
    <main className="editor">
      <header className="doc-bar">
        <button className="ghost" onClick={() => openDocument(null)}>
          <Icon name="back" />
          Documents
        </button>
        <span className="spacer" />
        {canEdit && <span className={`status ${status}`} role="status">{STATUS[status]}</span>}
        {doc.role === 'owner' && (
          <button className="primary" onClick={() => setSharing(true)}>
            <Icon name="users" />
            Share
          </button>
        )}
      </header>

      <div className="canvas">
        <input
          className="title"
          aria-label="Document title"
          value={title}
          maxLength={200}
          readOnly={!canEdit}
          onChange={(e) => setTitle(e.target.value)}
          onBlur={rename}
          onKeyDown={(e) => e.key === 'Enter' && e.target.blur()}
        />
        <div className="meta">
          <Avatar name={doc.ownerName} size={22} />
          <span>{doc.role === 'owner' ? 'You own this document' : `Shared by ${doc.ownerName}`}</span>
          {doc.role !== 'owner' && <span className="chip">{doc.role === 'viewer' ? 'View only' : 'You can edit'}</span>}
          <span className="muted">{words} {words === 1 ? 'word' : 'words'}</span>
        </div>
        {titleError && <p className="error" role="alert">{titleError}</p>}
        {status === 'conflict' && (
          <div className="banner" role="alert">
            <span>{message} Your changes are not saved.</span>
            <button onClick={saveCopy}>Save mine as a copy</button>
            <button onClick={() => window.confirm('Discard your unsaved changes?') && reload()}>Load latest</button>
          </div>
        )}
        {status === 'error' && <p className="error" role="alert">{message}</p>}
        <EditorContent editor={editor} />
      </div>

      {canEdit && editor && <Toolbar editor={editor} />}
      {sharing && <ShareDialog docId={doc.id} users={users} onClose={() => setSharing(false)} />}
    </main>
  );
}
