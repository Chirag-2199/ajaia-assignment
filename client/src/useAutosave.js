import { useCallback, useEffect, useRef, useState } from 'react';
import { api } from './api.js';

const DELAY = 800;

/** Debounced content saving with one request in flight at a time and version checks. */
export function useAutosave(id, initialVersion) {
  const [status, setStatus] = useState('saved'); // saved | unsaved | saving | error | conflict
  const [message, setMessage] = useState('');
  const version = useRef(initialVersion);
  const pending = useRef(null);
  const timer = useRef(null);
  const inFlight = useRef(false);
  const blocked = useRef(false);

  const flush = useCallback(async () => {
    clearTimeout(timer.current);
    if (inFlight.current || blocked.current || !pending.current) return;
    const content = pending.current;
    pending.current = null;
    inFlight.current = true;
    setStatus('saving');
    try {
      const saved = await api(`/documents/${id}`, { method: 'PATCH', body: { content, version: version.current } });
      version.current = saved.version;
      inFlight.current = false;
      setMessage('');
      if (pending.current) flush();
      else setStatus('saved');
    } catch (e) {
      inFlight.current = false;
      pending.current ??= content; // never drop the user's text
      setMessage(e.message);
      if ([401, 403, 404, 409].includes(e.status)) {
        blocked.current = true; // retrying cannot succeed
        setStatus(e.status === 409 ? 'conflict' : 'error');
      } else {
        setStatus('error');
        timer.current = setTimeout(flush, 4000);
      }
    }
  }, [id]);

  const queue = useCallback(
    (content) => {
      pending.current = content;
      if (blocked.current) return;
      setStatus('unsaved');
      clearTimeout(timer.current);
      timer.current = setTimeout(flush, DELAY);
    },
    [flush],
  );

  useEffect(() => {
    const warn = (e) => {
      if (pending.current || inFlight.current) e.preventDefault();
    };
    window.addEventListener('beforeunload', warn);
    return () => {
      window.removeEventListener('beforeunload', warn);
      flush(); // save when navigating back to the list
    };
  }, [flush]);

  return { status, message, queue, flush };
}
