// Один интерфейс для экрана и пульта. На ноутбуке данные держит server.js, на сайте — сам браузер ведущего.
export const WEB = !!window.ELKA_WEB;
const params = new URLSearchParams(location.search);
export const EVENT = !WEB || params.has('event') || /pult/.test(location.pathname);

const post = (u, b = {}) => fetch(u, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(b) }).then(r => r.json());
function serverApi() {
  let st;
  return {
    state: async () => st = await (await fetch('/api/state')).json(),
    connect(h) {
      const es = new EventSource('/events');
      for (const t of ['hello', 'reset', 'state', 'photo', 'command']) es.addEventListener(t, e => h[t]?.(JSON.parse(e.data)));
    },
    settings: b => post('/api/settings', b), status: (id, status) => post('/api/status', { id, status }),
    command: cmd => post('/api/command', { cmd }), reset: title => post('/api/new', { title }),
    photo: async id => `/photo/${id}?e=${st.id}`, zip: async () => { location.href = '/api/zip'; },
  };
}

const code = () => [...crypto.getRandomValues(new Uint8Array(12))].map(b => 'abcdefghjkmnpqrstuvwxyz23456789'[b % 31]).join('');
const clean = (s, n) => String(s ?? '').replace(/[\p{Cc}\p{Cf}<>]/gu, '').replace(/\s+/g, ' ').trim().slice(0, n);
function webApi() {
  const KEY = 'elka-event', bc = new BroadcastChannel('elka'), MAX = 1500;
  let h = {}, online = false, stop, local, mem = new Map(); // mem — фото демо-страницы, не сохраняются
  const urls = new Map();
  const conf = () => {
    const store = EVENT ? localStorage : sessionStorage;
    let c; try { c = JSON.parse(store[KEY]); } catch { }
    if (!c) { c = { room: code(), title: EVENT ? 'С Новым годом!' : 'Ёлка в лицах', premod: false }; store[KEY] = JSON.stringify(c); }
    return c;
  };
  const setConf = c => { (EVENT ? localStorage : sessionStorage)[KEY] = JSON.stringify(c); };
  const dbp = EVENT ? new Promise((ok, no) => {
    const r = indexedDB.open('elka', 1); r.onupgradeneeded = () => r.result.createObjectStore('photos', { keyPath: 'id' }); r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error);
  }) : null;
  const tx = async (mode, f) => { const d = await dbp; return new Promise((ok, no) => { const t = d.transaction('photos', mode), r = f(t.objectStore('photos')); t.oncomplete = () => ok(r.result); t.onabort = t.onerror = e => { e.preventDefault?.(); no(t.error || r.error); }; }); };
  const all = async () => EVENT ? (await tx('readonly', s => s.getAll())).sort((a, b) => a.at - b.at) : [...mem.values()];
  const get = async id => EVENT ? tx('readonly', s => s.get(id)) : mem.get(id);
  const meta = ({ id, name, status, at }) => ({ id, name, status, at });
  const emit = (type, data = {}) => { h[type]?.(data); if (EVENT) bc.postMessage({ type, data }); };
  if (EVENT) bc.onmessage = e => { if (e.data.type === 'reset') { urls.clear(); hook(); } h[e.data.type]?.(e.data.data); };
  const short = () => { const c = conf(); return { id: c.room, title: c.title, premod: c.premod, url: new URL('guest.html#' + c.room, location.href.split('?')[0]).href, tunnel: online ? 'web' : 'starting', addresses: [] }; };

  async function receive(p, reply) {
    const c = conf(), id = String(p.rid || ''), img = String(p.img || '');
    if (!/^[a-z0-9]{8,40}$/.test(id) || !/^\/9j\/[A-Za-z0-9+/=]{600,240000}$/.test(img)) return;
    let ph = await get(id);
    if (!ph) {
      if ((EVENT ? await tx('readonly', s => s.count()) : mem.size) >= MAX) return reply({ error: 'full' });
      ph = { id, name: clean(p.name, 18) || 'Гость', status: c.premod ? 'wait' : 'ok', at: Date.now(), blob: new Blob([Uint8Array.from(atob(img), x => x.charCodeAt(0))], { type: 'image/jpeg' }) };
      let mine = true;
      if (EVENT) try { await tx('readwrite', s => s.add(ph)); } catch (e) { if (e?.name !== 'ConstraintError') return reply({ error: 'store' }); mine = false; } // экран и пульт получают одно и то же фото
      else mem.set(id, ph);
      if (mine) emit('photo', meta(ph));
    }
    reply({ ok: true, wait: ph.status === 'wait' });
  }
  function hook() {
    stop?.(); local?.close(); const room = conf().room;
    stop = ElkaNet.listen('elka-' + room, (ev, p) => { if (ev === 'selfie') receive(p, a => ElkaNet.send('elka-ack-' + p.rid, 'ack', a).catch(() => { })); }, on => { online = on; h.state?.(short()); });
    local = new BroadcastChannel('elka-room-' + room); // гость на этом же устройстве
    local.onmessage = e => { if (e.data.img) receive(e.data, a => local.postMessage({ ack: e.data.rid, ...a })); };
  }
  return {
    state: async () => ({ ...short(), photos: (await all()).map(meta) }),
    connect(handlers) { h = handlers; hook(); navigator.storage?.persist?.(); h.hello?.({}); },
    async settings(b) { const c = conf(); if ('title' in b) c.title = clean(b.title, 60) || 'С Новым годом!'; if ('premod' in b) c.premod = !!b.premod; setConf(c); emit('state', short()); },
    async status(id, status) { const p = await get(id); if (!p) return; p.status = status; if (EVENT) await tx('readwrite', s => s.put(p)); emit('photo', meta(p)); },
    async command(cmd) { emit('command', { cmd }); },
    async reset(title) { await tx('readwrite', s => s.clear()); setConf({ room: code(), title, premod: conf().premod }); urls.clear(); hook(); emit('reset'); },
    async photo(id) { if (!urls.has(id)) { const p = await get(id); if (!p) throw new Error('no photo'); urls.set(id, URL.createObjectURL(p.blob)); } return urls.get(id); },
    async zip() {
      const list = (await all()).filter(p => p.status === 'ok'); if (!list.length) return alert('На ёлке пока нет фото.');
      const T = Uint32Array.from({ length: 256 }, (_, n) => { for (let k = 0; k < 8; k++) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1; return n; });
      const out = [], dir = []; let off = 0, dl = 0;
      for (const [i, p] of list.entries()) {
        const d = new Uint8Array(await p.blob.arrayBuffer()), n = new TextEncoder().encode(`${String(i + 1).padStart(3, '0')}_${p.name.replace(/[\\/:*?"|.]/g, '')}.jpg`);
        let c = -1; for (const b of d) c = T[(c ^ b) & 255] ^ (c >>> 8); c = (c ^ -1) >>> 0;
        const a = new DataView(new ArrayBuffer(30)), z = new DataView(new ArrayBuffer(46));
        a.setUint32(0, 0x04034b50, true); z.setUint32(0, 0x02014b50, true); z.setUint16(4, 20, true); z.setUint32(42, off, true);
        for (const [v, o] of [[a, 4], [z, 6]]) { v.setUint16(o, 20, true); v.setUint16(o + 2, 0x800, true); v.setUint16(o + 8, 0x21, true); v.setUint32(o + 10, c, true); v.setUint32(o + 14, d.length, true); v.setUint32(o + 18, d.length, true); v.setUint16(o + 22, n.length, true); }
        out.push(a, n, d); dir.push(z, n); off += 30 + n.length + d.length; dl += 46 + n.length;
      }
      const e = new DataView(new ArrayBuffer(22)); e.setUint32(0, 0x06054b50, true); e.setUint16(8, list.length, true); e.setUint16(10, list.length, true); e.setUint32(12, dl, true); e.setUint32(16, off, true);
      const l = document.createElement('a'); l.href = URL.createObjectURL(new Blob([...out, ...dir, e], { type: 'application/zip' })); l.download = 'elka-foto.zip'; l.click(); setTimeout(() => URL.revokeObjectURL(l.href), 20000);
    },
  };
}
export const api = WEB ? webApi() : serverApi();
