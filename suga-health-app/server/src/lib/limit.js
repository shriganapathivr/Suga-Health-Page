// Small in-memory rate limiter for sign-in endpoints (per IP). Use a shared store if you run several servers.
const hits = new Map();

function recent(key, windowMs) {
  const now = Date.now();
  const list = (hits.get(key) || []).filter((t) => now - t < windowMs);
  hits.set(key, list);
  return list;
}
function refuse(res, list, windowMs) {
  res.set('Retry-After', String(Math.ceil((windowMs - (Date.now() - list[0])) / 1000)));
  return res.status(429).json({ error: 'Too many attempts. Please wait a few minutes and try again.' });
}

// Counts every request (e.g. sending a one-time code, so nobody can flood a phone with texts).
export function limit(name, max, windowMs) {
  return (req, res, next) => {
    const key = name + ':' + (req.ip || 'unknown');
    const list = recent(key, windowMs);
    if (list.length >= max) return refuse(res, list, windowMs);
    list.push(Date.now());
    next();
  };
}

// Counts only failures (wrong password, wrong code): the route calls req.failedAttempt().
export function limitFailures(name, max, windowMs) {
  return (req, res, next) => {
    const key = name + ':' + (req.ip || 'unknown');
    const list = recent(key, windowMs);
    if (list.length >= max) return refuse(res, list, windowMs);
    req.failedAttempt = () => list.push(Date.now());
    next();
  };
}

// Tests reset the limiter between runs.
export const resetLimits = () => hits.clear();
