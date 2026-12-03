// NEON OVERDRIVE — servidor estático mínimo (solo Node.js, sin dependencias)
// Uso:  node server.js          -> sirve en http://127.0.0.1:8080
//       node server.js --open   -> además abre el navegador predeterminado
'use strict';
const http = require('http');
const fs = require('fs');
const path = require('path');
const { exec } = require('child_process');

const ROOT = __dirname;
const START_PORT = Number(process.env.PORT) || 8080;
const HOST = '0.0.0.0'; // accesible desde el móvil en la misma red Wi-Fi
const os = require('os');

function lanAddresses() {
  const out = [];
  for (const list of Object.values(os.networkInterfaces())) {
    for (const a of list || []) if (a.family === 'IPv4' && !a.internal) out.push(a.address);
  }
  return out;
}

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
};

const server = http.createServer((req, res) => {
  let pathname;
  try {
    pathname = decodeURIComponent(new URL(req.url, 'http://localhost').pathname);
  } catch {
    res.writeHead(400); return res.end('Bad request');
  }
  if (pathname.endsWith('/')) pathname += 'index.html';
  const file = path.normalize(path.join(ROOT, pathname));
  if (!file.startsWith(ROOT + path.sep)) {
    res.writeHead(403); return res.end('Forbidden');
  }
  fs.stat(file, (err, st) => {
    if (err || !st.isFile()) {
      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
      return res.end('404 — no encontrado');
    }
    res.writeHead(200, {
      'Content-Type': MIME[path.extname(file).toLowerCase()] || 'application/octet-stream',
      'Cache-Control': 'no-cache',
    });
    fs.createReadStream(file).pipe(res);
  });
});

function openBrowser(url) {
  const cmd = process.platform === 'win32' ? `start "" "${url}"`
    : process.platform === 'darwin' ? `open "${url}"` : `xdg-open "${url}"`;
  exec(cmd, (e) => { if (e) console.log('No se pudo abrir el navegador automáticamente:', e.message); });
}

function listen(port) {
  server.once('error', (e) => {
    if (e.code === 'EADDRINUSE' && port < START_PORT + 20) listen(port + 1);
    else { console.error(e); process.exit(1); }
  });
  server.listen(port, HOST, () => {
    const url = `http://127.0.0.1:${port}`;
    console.log('\n  ███ NEON OVERDRIVE ███');
    console.log(`  Servidor listo en ${url}`);
    for (const ip of lanAddresses()) console.log(`  Desde el móvil (misma Wi-Fi): http://${ip}:${port}`);
    console.log('  Pulsa Ctrl+C para detenerlo.\n');
    if (process.argv.includes('--open')) openBrowser(url);
  });
}

listen(START_PORT);
