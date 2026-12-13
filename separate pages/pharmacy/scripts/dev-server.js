const http = require('http');
const fs = require('fs');
const path = require('path');

const PORT = process.env.PORT || 8000;
const ROOT_DIR = path.resolve(__dirname, '..');

const MIME_TYPES = {
  '.html': 'text/html; charset=UTF-8',
  '.css': 'text/css; charset=UTF-8',
  '.js': 'text/javascript; charset=UTF-8',
  '.json': 'application/json; charset=UTF-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.svg': 'image/svg+xml',
  '.mp4': 'video/mp4',
  '.woff2': 'font/woff2',
  '.ico': 'image/x-icon'
};

const server = http.createServer((req, res) => {
  let reqPath = decodeURI(req.url.split('?')[0]);

  if (reqPath === '/' || reqPath === '') {
    reqPath = '/index.html';
  } else if (!path.extname(reqPath)) {
    const candidatePath = path.join(ROOT_DIR, reqPath + '.html');
    if (fs.existsSync(candidatePath)) {
      reqPath = reqPath + '.html';
    }
  }

  const filePath = path.resolve(ROOT_DIR, '.' + reqPath);
  if (!filePath.startsWith(ROOT_DIR)) {
    res.writeHead(403, { 'Content-Type': 'text/plain' });
    res.end('403 Forbidden');
    return;
  }

  fs.stat(filePath, (err, stats) => {
    if (err || !stats.isFile()) {
      res.writeHead(404, { 'Content-Type': 'text/html; charset=UTF-8' });
      res.end(`<!DOCTYPE html><html><head><title>404 Not Found</title></head><body style="font-family:sans-serif;padding:40px;background:#F6F6F2;"><h2>404 Not Found</h2><p>The requested path <code>${reqPath}</code> does not exist.</p><p><a href="/">Return to Pharmacy Operations Hub</a></p></body></html>`);
      return;
    }

    const ext = path.extname(filePath).toLowerCase();
    const contentType = MIME_TYPES[ext] || 'application/octet-stream';

    res.writeHead(200, {
      'Content-Type': contentType,
      'Access-Control-Allow-Origin': '*'
    });

    fs.createReadStream(filePath).pipe(res);
  });
});

server.listen(PORT, () => {
  console.log(`\n=================================================`);
  console.log(`[Suga.Health Pharmacy & Shipping Hub is LIVE]`);
  console.log(`- Local Server URL: http://localhost:${PORT}`);
  console.log(`- Pharmacy Hub:     http://localhost:${PORT}/index.html`);
  console.log(`- Shipping Page:    http://localhost:${PORT}/shipping.html`);
  console.log(`- Inventory Vault:  http://localhost:${PORT}/inventory.html`);
  console.log(`- Terms of Service: http://localhost:${PORT}/terms.html`);
  console.log(`- Privacy Policy:   http://localhost:${PORT}/privacy.html`);
  console.log(`=================================================\n`);
});
