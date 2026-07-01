const http = require('http');
const fs = require('fs');
const path = require('path');
const url = require('url');

const PORT = process.env.PORT || 3000;
const ROOT = __dirname;
const PUBLIC_DIR = path.join(ROOT, 'public');
const INTROS_DIR = path.join(ROOT, 'intros');

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.ogg': 'audio/ogg',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.json': 'application/json; charset=utf-8'
};

function send(res, status, data, headers) {
  res.writeHead(status, headers || {});
  res.end(data);
}

function serveStatic(reqPath, res) {
  const clean = reqPath === '/' ? '/index.html' : reqPath;
  const safePath = path.normalize(clean).replace(/^(\.\.[/\\])+/, '');
  const filePath = path.join(PUBLIC_DIR, safePath);
  if (!filePath.startsWith(PUBLIC_DIR)) return send(res, 403, 'Forbidden');
  fs.readFile(filePath, (err, data) => {
    if (err) return send(res, 404, 'Not found');
    const ext = path.extname(filePath);
    send(res, 200, data, { 'Content-Type': MIME[ext] || 'application/octet-stream' });
  });
}

function serveIntroFile(reqPath, res) {
  const rel = reqPath.replace(/^\/intros\//, '');
  const safePath = path.normalize(rel).replace(/^(\.\.[/\\])+/, '');
  const filePath = path.join(INTROS_DIR, safePath);
  if (!filePath.startsWith(INTROS_DIR)) return send(res, 403, 'Forbidden');
  fs.readFile(filePath, (err, data) => {
    if (err) return send(res, 404, 'Not found');
    send(res, 200, data, { 'Content-Type': 'audio/ogg' });
  });
}

function pickRandom(arr) {
  return arr[Math.floor(Math.random() * arr.length)];
}

function getRandomIntro(res) {
  fs.readdir(INTROS_DIR, { withFileTypes: true }, (err, entries) => {
    if (err) {
      return send(res, 500, JSON.stringify({ error: 'Не могу открыть папку /intros. Проверь, что она существует рядом с server.js.' }), { 'Content-Type': 'application/json; charset=utf-8' });
    }

    const folders = entries.filter(e => e.isDirectory()).map(e => e.name);
    const rootOgg = entries.filter(e => e.isFile() && e.name.toLowerCase().endsWith('.ogg')).map(e => e.name);

    const shuffledFolders = [...folders].sort(() => Math.random() - 0.5);
    let result = null;

    for (const folder of shuffledFolders) {
      try {
        const dir = path.join(INTROS_DIR, folder);
        const files = fs.readdirSync(dir).filter(f => f.toLowerCase().endsWith('.ogg'));
        if (files.length) {
          const file = pickRandom(files);
          result = `/intros/${encodeURIComponent(folder)}/${encodeURIComponent(file)}`;
          break;
        }
      } catch (e) { /* пропускаем нечитаемые папки */ }
    }

    if (!result && rootOgg.length) {
      result = `/intros/${encodeURIComponent(pickRandom(rootOgg))}`;
    }

    if (!result) {
      return send(res, 404, JSON.stringify({ error: 'В /intros нет ни одного .ogg файла (ни в подпапках, ни в корне).' }), { 'Content-Type': 'application/json; charset=utf-8' });
    }

    send(res, 200, JSON.stringify({ url: result }), { 'Content-Type': 'application/json; charset=utf-8' });
  });
}

const server = http.createServer((req, res) => {
  const parsed = url.parse(req.url);
  const pathname = decodeURIComponent(parsed.pathname);

  if (pathname === '/api/random-intro') return getRandomIntro(res);
  if (pathname.startsWith('/intros/')) return serveIntroFile(pathname, res);
  return serveStatic(pathname, res);
});

server.listen(PORT, () => {
  console.log('');
  console.log('  🐾  MEWGENICS FM запущено!');
  console.log('  ➜  Открой в браузере: http://localhost:' + PORT);
  console.log('');
});
