// Ёлка в лицах — сервер без зависимостей.
// Два порта: гостевой (виден гостям, умеет только принимать селфи) и ведущий (только этот компьютер).
const http = require('http');
const fs = require('fs');
const path = require('path');
const os = require('os');
const zlib = require('zlib');
const crypto = require('crypto');
const { spawn } = require('child_process');

const GUEST_PORT = +process.env.GUEST_PORT || 8830;
const HOST_PORT = +process.env.HOST_PORT || 8831;
const DATA = process.env.ELKA_DATA || path.join(__dirname, 'data');
const PUB = path.join(__dirname, 'public');
const USE_TUNNEL = process.argv.includes('--internet');
const MAX_BODY = 700 * 1024;
const MAX_PHOTOS = 1500;

fs.mkdirSync(DATA, { recursive: true });

// ---------- событие ----------
let ev;
let tunnelUrl = '';
let tunnelState = USE_TUNNEL ? 'starting' : 'off';

const evDir = () => path.join(DATA, ev.id);
function save() {
  const f = path.join(evDir(), 'event.json');
  fs.writeFileSync(f + '.tmp', JSON.stringify(ev, null, 1));
  fs.renameSync(f + '.tmp', f);
  fs.writeFileSync(path.join(DATA, 'current.txt'), ev.id);
}
function newEvent(title) {
  const d = new Date();
  const p = n => String(n).padStart(2, '0');
  const id = `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}_${p(d.getHours())}${p(d.getMinutes())}_${crypto.randomBytes(2).toString('hex')}`;
  ev = { id, token: crypto.randomBytes(4).toString('hex'), title, premod: false, baseUrl: '', next: 1, photos: [] };
  fs.mkdirSync(evDir(), { recursive: true });
  save();
}
try {
  const id = fs.readFileSync(path.join(DATA, 'current.txt'), 'utf8').trim();
  ev = JSON.parse(fs.readFileSync(path.join(DATA, id, 'event.json'), 'utf8'));
} catch { newEvent('С Новым годом!'); }

function lanAddresses() {
  const out = [];
  for (const [name, list] of Object.entries(os.networkInterfaces()))
    for (const a of list || [])
      if (a.family === 'IPv4' && !a.internal && !a.address.startsWith('169.254.'))
        out.push({ name, address: a.address, virtual: /virtual|vethernet|wsl|docker|vmware|vbox|hyper-v|tailscale|vpn/i.test(name) });
  return out.sort((a, b) => a.virtual - b.virtual);
}
function guestUrl() {
  const base = tunnelUrl || ev.baseUrl || `http://${lanAddresses()[0]?.address || 'localhost'}:${GUEST_PORT}`;
  return `${base}/e/${ev.token}`;
}
const publicState = () => ({
  id: ev.id, title: ev.title, premod: ev.premod, url: guestUrl(), tunnel: tunnelState,
  addresses: lanAddresses(), port: GUEST_PORT, baseUrl: ev.baseUrl, photos: ev.photos,
});

// ---------- живые обновления ----------
const clients = new Set();
function push(type, data) {
  const s = `event: ${type}\ndata: ${JSON.stringify(data)}\n\n`;
  for (const c of clients) c.write(s);
}
setInterval(() => { for (const c of clients) c.write(': ping\n\n'); }, 20000).unref();

// ---------- утилиты ----------
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.woff2': 'font/woff2' };
const send = (res, code, body, type = 'application/json; charset=utf-8', extra = {}) => {
  res.writeHead(code, { 'Content-Type': type, 'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'no-referrer', ...extra });
  res.end(body);
};
const json = (res, code, o) => send(res, code, JSON.stringify(o));
function file(res, rel) {
  const f = path.join(PUB, rel);
  fs.readFile(f, (e, b) => e ? send(res, 404, 'Not found', 'text/plain')
    : send(res, 200, b, MIME[path.extname(f)] || 'application/octet-stream', { 'Cache-Control': /fonts|vendor/.test(rel) ? 'max-age=86400' : 'no-cache' }));
}
const ASSET = /^\/(fonts\/[\w.-]+\.woff2|vendor\/[\w.-]+\.(?:js|mjs)|[\w-]+\.(?:js|css))$/;
function body(req, limit = MAX_BODY) {
  return new Promise((ok, bad) => {
    const parts = []; let n = 0, over = false;
    req.on('data', c => { n += c.length; if (n > limit) { over = true; parts.length = 0; } else if (!over) parts.push(c); });
    req.on('end', () => {
      if (over) return bad(new Error('too large'));
      try { ok(JSON.parse(Buffer.concat(parts).toString('utf8') || '{}')); } catch (e) { bad(e); }
    });
    req.on('error', bad);
  });
}
const clean = (s, n) => String(s ?? '').replace(/[\p{Cc}\p{Cf}<>]/gu, '').replace(/\s+/g, ' ').trim().slice(0, n);

// ---------- гостевой порт ----------
const seen = new Map(); // requestId -> photo id: повторная отправка при плохой связи не даёт дубль
const guest = http.createServer(async (req, res) => {
  try {
    const u = new URL(req.url, 'http://x');
    if (req.method === 'GET') {
      if (u.pathname === `/e/${ev.token}`) return file(res, 'guest.html');
      if (/^\/(guest\.js|fonts\/[\w.-]+\.woff2)$/.test(u.pathname)) return file(res, u.pathname.slice(1));
      if (u.pathname === '/api/event') return u.searchParams.get('t') === ev.token ? json(res, 200, { title: ev.title }) : json(res, 404, { error: 'closed' });
      return send(res, 404, '<meta charset=utf-8><meta name=viewport content="width=device-width"><p style="font:18px sans-serif;padding:2em">Отсканируйте QR-код с экрана ещё раз.<br>Экрандағы QR-кодты қайта сканерлеңіз.</p>', MIME['.html']);
    }
    if (req.method === 'POST' && u.pathname === '/api/selfie') {
      const b = await body(req);
      if (b.t !== ev.token) return json(res, 404, { error: 'closed' });
      const rid = clean(b.rid, 40);
      if (rid && seen.has(rid)) return json(res, 200, seen.get(rid));
      if (ev.photos.length >= MAX_PHOTOS) return json(res, 429, { error: 'full' });
      const img = Buffer.from(String(b.img || ''), 'base64');
      if (img.length < 500 || img[0] !== 0xff || img[1] !== 0xd8 || img[2] !== 0xff) return json(res, 400, { error: 'image' });
      const p = { id: ev.next++, name: clean(b.name, 18) || 'Гость', status: ev.premod ? 'wait' : 'ok', at: Date.now() };
      fs.writeFileSync(path.join(evDir(), p.id + '.jpg'), img);
      ev.photos.push(p);
      save();
      const answer = { ok: true, wait: ev.premod };
      if (rid) { seen.set(rid, answer); if (seen.size > 3000) seen.delete(seen.keys().next().value); }
      push('photo', p);
      return json(res, 200, answer);
    }
    json(res, 405, { error: 'method' });
  } catch (e) { json(res, 400, { error: 'bad request' }); }
});
guest.requestTimeout = 60000;

// ---------- порт ведущего ----------
function zip(entries) {
  const out = [], dir = []; let off = 0;
  for (const { name, data } of entries) {
    const n = Buffer.from(name, 'utf8'), crc = zlib.crc32(data);
    const h = Buffer.alloc(30);
    h.writeUInt32LE(0x04034b50, 0); h.writeUInt16LE(20, 4); h.writeUInt16LE(0x800, 6);
    h.writeUInt16LE(0x21, 12); h.writeUInt32LE(crc, 14); h.writeUInt32LE(data.length, 18); h.writeUInt32LE(data.length, 22); h.writeUInt16LE(n.length, 26);
    const c = Buffer.alloc(46);
    c.writeUInt32LE(0x02014b50, 0); c.writeUInt16LE(20, 4); h.copy(c, 6, 4, 30); c.writeUInt32LE(off, 42);
    out.push(h, n, data); dir.push(c, n); off += 30 + n.length + data.length;
  }
  const d = Buffer.concat(dir), e = Buffer.alloc(22);
  e.writeUInt32LE(0x06054b50, 0); e.writeUInt16LE(entries.length, 8); e.writeUInt16LE(entries.length, 10); e.writeUInt32LE(d.length, 12); e.writeUInt32LE(off, 16);
  return Buffer.concat([...out, d, e]);
}
const HOSTS = new Set([`localhost:${HOST_PORT}`, `127.0.0.1:${HOST_PORT}`]);
const host = http.createServer(async (req, res) => {
  try {
    if (!HOSTS.has(req.headers.host)) return send(res, 403, 'Forbidden', 'text/plain');
    const u = new URL(req.url, 'http://x');
    if (req.method === 'GET') {
      if (u.pathname === '/') return file(res, 'screen.html');
      if (u.pathname === '/pult') return file(res, 'pult.html');
      if (ASSET.test(u.pathname)) return file(res, u.pathname.slice(1));
      if (u.pathname === '/api/state') return json(res, 200, publicState());
      if (u.pathname === '/events') {
        res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache', Connection: 'keep-alive' });
        res.write(`event: hello\ndata: {}\n\n`);
        clients.add(res); req.on('close', () => clients.delete(res));
        return;
      }
      const m = u.pathname.match(/^\/photo\/(\d+)$/);
      if (m) return fs.readFile(path.join(evDir(), m[1] + '.jpg'), (e, b) => e ? send(res, 404, '', 'text/plain') : send(res, 200, b, 'image/jpeg', { 'Cache-Control': 'no-cache' }));
      if (u.pathname === '/api/zip') {
        const list = ev.photos.filter(p => p.status === 'ok').map(p => ({
          name: `${String(p.id).padStart(3, '0')}_${p.name.replace(/[\\/:*?"|.]/g, '')}.jpg`,
          data: fs.readFileSync(path.join(evDir(), p.id + '.jpg')),
        }));
        return send(res, 200, zip(list), 'application/zip', { 'Content-Disposition': `attachment; filename="elka-${ev.id}.zip"` });
      }
      return send(res, 404, 'Not found', 'text/plain');
    }
    if (req.method === 'POST') {
      if (req.headers.origin && !HOSTS.has(req.headers.origin.replace('http://', ''))) return send(res, 403, 'Forbidden', 'text/plain');
      const b = await body(req);
      if (u.pathname === '/api/settings') {
        if ('title' in b) ev.title = clean(b.title, 60) || 'С Новым годом!';
        if ('premod' in b) ev.premod = !!b.premod;
        if ('baseUrl' in b && (b.baseUrl === '' || /^https?:\/\/[\w.:-]+$/.test(b.baseUrl))) ev.baseUrl = b.baseUrl;
        save(); push('state', publicState());
        return json(res, 200, publicState());
      }
      if (u.pathname === '/api/status') {
        const p = ev.photos.find(p => p.id === b.id);
        if (!p || !['ok', 'hidden'].includes(b.status)) return json(res, 400, { error: 'bad' });
        p.status = b.status; save(); push('photo', p);
        return json(res, 200, p);
      }
      if (u.pathname === '/api/command' && ['finale', 'tree'].includes(b.cmd)) { push('command', { cmd: b.cmd }); return json(res, 200, { ok: true }); }
      if (u.pathname === '/api/new') { newEvent(clean(b.title, 60) || 'С Новым годом!'); push('reset', {}); return json(res, 200, publicState()); }
    }
    json(res, 404, { error: 'not found' });
  } catch (e) { json(res, 400, { error: 'bad request' }); }
});

// ---------- интернет-адрес ----------
function startTunnel() {
  const bin = process.env.CLOUDFLARED || 'cloudflared';
  const t = spawn(bin, ['tunnel', '--no-autoupdate', '--url', `http://127.0.0.1:${GUEST_PORT}`], { stdio: ['ignore', 'pipe', 'pipe'], windowsHide: true });
  let buf = '';
  const read = d => {
    if (tunnelUrl) return;
    buf = (buf + d).slice(-8000);
    const m = buf.match(/https:\/\/(?!api\.)[a-z0-9-]+\.trycloudflare\.com/);
    if (m) { tunnelUrl = m[0]; tunnelState = 'on'; console.log('\n  Интернет-адрес гостей: ' + guestUrl()); push('state', publicState()); }
  };
  t.stdout.on('data', read); t.stderr.on('data', read);
  const lost = why => {
    if (tunnelState === 'retry') return;
    tunnelUrl = ''; tunnelState = 'retry'; push('state', publicState());
    console.log('  Туннель отключился (' + why + '), повтор через 5 секунд. QR сменится сам.');
    setTimeout(() => { tunnelState = 'starting'; startTunnel(); }, 5000);
  };
  t.on('error', e => lost(e.message)); t.on('exit', c => lost('код ' + c));
  process.once('exit', () => t.kill());
}
process.on('SIGINT', () => process.exit());

for (const s of [guest, host]) s.on('error', e => { console.error(e.code === 'EADDRINUSE' ? '\n  Программа уже запущена (порт занят). Откройте http://localhost:' + HOST_PORT : e); process.exit(1); });
guest.listen(GUEST_PORT, '0.0.0.0', () => host.listen(HOST_PORT, '127.0.0.1', () => {
  console.log(`\n  ЁЛКА В ЛИЦАХ\n\n  Экран для зала:  http://localhost:${HOST_PORT}\n  Пульт ведущего:  http://localhost:${HOST_PORT}/pult\n  Адрес гостей:    ${USE_TUNNEL ? 'получаю интернет-адрес...' : guestUrl() + '  (только в этом Wi-Fi)'}\n\n  Не закрывайте это окно до конца праздника.\n`);
  if (USE_TUNNEL) startTunnel();
}));
