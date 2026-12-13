// Live updates from the server (Server-Sent Events). Pages call useLive(topics, reload)
// and reload whenever another portal changes something they show.
import { useEffect, useRef } from 'react';

let source = null;
const listeners = new Set();

function ensure() {
  if (source) return;
  source = new EventSource('/api/events');
  source.onmessage = (e) => {
    let msg;
    try { msg = JSON.parse(e.data); } catch { return; }
    for (const l of listeners) l(msg.topics || []);
  };
}
// Call after signing in or out so the stream reconnects with the new session.
export function reconnectLive() {
  if (source) { source.close(); source = null; }
  if (listeners.size) ensure();
}

export function useLive(topics, reload) {
  const ref = useRef(reload);
  ref.current = reload;
  const key = [].concat(topics).join(',');
  useEffect(() => {
    const want = key.split(',');
    const l = (changed) => { if (changed.some((t) => want.includes(t))) ref.current(); };
    listeners.add(l);
    ensure();
    return () => {
      listeners.delete(l);
      if (!listeners.size && source) { source.close(); source = null; }
    };
  }, [key]);
}
