// Runs the website on this computer only: http://localhost:8080
const http = require('http'), fs = require('fs'), path = require('path');
const TYPES = { json: 'application/json', png: 'image/png', webmanifest: 'application/manifest+json', html: 'text/html; charset=utf-8', js: 'text/javascript; charset=utf-8' };
const FILES = ['index.html', 'app.js', 'manifest.webmanifest', 'icon-180.png', 'icon-192.png', 'icon-512.png', 'savings.js', 'parse.js', 'gmail.js', 'config.js', 'prices.json', 'history.json'];
http.createServer((q, r) => {
  const f = q.url.split(/[?#]/)[0].slice(1) || 'index.html';
  if (!FILES.includes(f)) { r.writeHead(404); return r.end('Not found'); }
  r.writeHead(200, { 'Content-Type': TYPES[f.split('.').pop()], 'Cache-Control': 'no-cache' });
  fs.createReadStream(path.join(__dirname, f)).pipe(r);
}).listen(8080, '127.0.0.1', () => console.log('Money tracker is running at http://localhost:8080\nKeep this window open.'));
