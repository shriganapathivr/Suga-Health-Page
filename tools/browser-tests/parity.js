// Screenshot each page in the phase-1 build and in the React app, then pixel-diff them.
const { chromium } = require('playwright-core');
const fs = require('fs');
const { PNG } = require('pngjs');
const pixelmatch = require('pixelmatch');
const OLD = 'http://localhost:8080/';
const NEW = process.env.NEW || 'http://localhost:5173/';
const pages = JSON.parse(process.argv[2]); // [[oldPath, newPath, name], ...]
const widths = (process.env.WIDTHS || '1366,390').split(',').map(Number);
(async () => {
  const b = await chromium.launch({ channel: 'msedge' });
  fs.mkdirSync('parity', { recursive: true });
  const results = [];
  for (const w of widths) {
    const mk = async () => b.newContext({ viewport: { width: w, height: 900 }, deviceScaleFactor: 1, ...(w < 500 ? { isMobile: true, hasTouch: true } : {}) });
    const oldCtx = await mk();
    await oldCtx.addInitScript(() => localStorage.setItem('suga_staff_session_v1', JSON.stringify({ doctor: { email: 'doctor@suga.health', at: Date.now() }, pharmacy: { email: 'pharmacy@suga.health', at: Date.now() } })));
    const newCtx = await mk();
    const np = await newCtx.newPage();
    for (const portal of new Set(pages.map((p) => p[3] || 'doctor'))) {
      if (portal === 'none') continue;
      const email = portal === 'doctor' ? 'doctor@suga.health' : 'pharmacy@suga.health';
      const password = portal === 'doctor' ? 'Doctor@2026' : 'Pharmacy@2026';
      const r = await np.request.post(NEW + 'api/auth/staff/login', { data: { portal, email, password } });
      if (!r.ok()) throw new Error('login failed ' + portal);
    }
    const op = await oldCtx.newPage();
    const errs = [];
    np.on('pageerror', (e) => errs.push(e.message));
    np.on('console', (m) => { if (m.type() === 'error') errs.push('console: ' + m.text().slice(0, 200)); });
    for (const [o, n, name] of pages) {
      const shot = async (p, url, file) => {
        await p.goto(url);
        await p.waitForLoadState('networkidle').catch(() => {});
        await p.waitForTimeout(700);
        await p.evaluate(() => document.fonts && document.fonts.ready);
        await p.screenshot({ path: file, fullPage: true });
      };
      const fo = `parity/${name}-${w}-old.png`, fn = `parity/${name}-${w}-new.png`;
      await shot(op, OLD + o, fo);
      await shot(np, NEW + n, fn);
      const A = PNG.sync.read(fs.readFileSync(fo)), B = PNG.sync.read(fs.readFileSync(fn));
      const W = Math.max(A.width, B.width), H = Math.max(A.height, B.height);
      const pad = (img) => { if (img.width === W && img.height === H) return img; const out = new PNG({ width: W, height: H }); out.data.fill(255); PNG.bitblt(img, out, 0, 0, img.width, img.height, 0, 0); return out; };
      const a = pad(A), c = pad(B), diff = new PNG({ width: W, height: H });
      const n2 = pixelmatch(a.data, c.data, diff.data, W, H, { threshold: 0.1 });
      fs.writeFileSync(`parity/${name}-${w}-diff.png`, PNG.sync.write(diff));
      results.push({ page: name, width: w, size: `${A.width}x${A.height} vs ${B.width}x${B.height}`, diffPixels: n2, pct: +(100 * n2 / (W * H)).toFixed(3) });
    }
    if (errs.length) results.push({ errors: [...new Set(errs)].slice(0, 10) });
    await oldCtx.close(); await newCtx.close();
  }
  console.log(JSON.stringify(results, null, 1));
  await b.close();
})().catch((e) => { console.error(e); process.exit(1); });
