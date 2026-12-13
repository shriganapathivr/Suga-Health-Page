// Small JSON client for the suga.health API. Cookies carry the session.
export class ApiError extends Error {
  constructor(message, status, body) { super(message); this.status = status; this.body = body; }
}

async function call(method, path, body) {
  const res = await fetch('/api' + path, {
    method,
    credentials: 'same-origin',
    headers: body !== undefined ? { 'Content-Type': 'application/json' } : {},
    body: body !== undefined ? JSON.stringify(body) : undefined
  });
  let data = null;
  try { data = await res.json(); } catch { data = null; }
  if (res.status === 401) throw new ApiError((data && data.error) || 'Please sign in.', 401, data);
  if (!res.ok && res.status !== 400) throw new ApiError((data && data.error) || 'Something went wrong. Please try again.', res.status, data);
  // 400s carry the service's own { ok:false, error } / { success:false, message } result for the screen to show.
  return data;
}

export const api = {
  get: (p) => call('GET', p),
  post: (p, b = {}) => call('POST', p, b),
  put: (p, b = {}) => call('PUT', p, b),
  patch: (p, b = {}) => call('PATCH', p, b),
  del: (p) => call('DELETE', p, {})
};
