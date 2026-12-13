// Live updates: every open portal keeps one Server-Sent Events connection and refetches when told
// something it shows has changed. Replaces the old cross-tab localStorage "storage" events.
const clients = new Set();

export function eventsHandler(req, res) {
  res.set({ 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache', Connection: 'keep-alive', 'X-Accel-Buffering': 'no' });
  res.flushHeaders();
  res.write('retry: 3000\n\n');
  const client = { res, patientId: req.patient ? req.patient.id : null, staff: !!req.staff };
  clients.add(client);
  const ping = setInterval(() => res.write(': ping\n\n'), 25000);
  req.on('close', () => { clearInterval(ping); clients.delete(client); });
}

// topics: 'patients' | 'orders' | 'inventory' | 'messages' | 'prescriptions' | 'escalations' | ...
// patientId: when given, patients only hear about their own changes.
export function publish(topics, patientId = null) {
  const data = `data: ${JSON.stringify({ topics: [].concat(topics), at: Date.now() })}\n\n`;
  for (const c of clients) {
    if (c.staff || (patientId && c.patientId === patientId)) c.res.write(data);
  }
}
