const T = {
  ru: { h1: 'Повесьте своё лицо на ёлку', sub: 'Сделайте селфи, и через пару секунд оно появится шариком на большом экране.', cam: 'Сделать селфи', gal: 'Выбрать фото из галереи',
    consent: 'Фото и имя увидят все гости в зале. Они сохранятся в фотоархиве организатора. Отправляйте только своё фото или фото с согласия человека.',
    drag: 'Двигайте фото пальцем, чтобы лицо было в центре', name: 'Ваше имя', send: 'Повесить на ёлку', sending: 'Отправляю…', again: 'Выбрать другое фото', more: 'Добавить ещё одно селфи',
    needName: 'Напишите имя, чтобы вас узнали.', net: 'Не отправилось. Проверьте интернет и нажмите ещё раз.', screen: 'Экран с ёлкой не отвечает. Попросите ведущего открыть его и нажмите ещё раз.', closed: 'Этот праздник уже закрыт. Отсканируйте QR с экрана ещё раз.', full: 'На ёлке закончились места.', bad: 'Это фото не открылось. Попробуйте другое.',
    d: n => `${n}, смотрите на экран!`, dp: 'Ваш шарик уже летит на ёлку.', dw: 'Шарик появится после проверки ведущим.' },
  kk: { h1: 'Жүзіңізді шыршаға іліңіз', sub: 'Селфи жасаңыз, бірнеше секундтан кейін ол үлкен экранда шар болып пайда болады.', cam: 'Селфи жасау', gal: 'Галереядан фото таңдау',
    consent: 'Фото мен есімді залдағы барлық қонақ көреді. Олар ұйымдастырушының фотомұрағатында сақталады. Тек өз фотоңызды немесе адамның келісімімен түсірілген фотоны жіберіңіз.',
    drag: 'Бет ортада тұруы үшін фотоны саусақпен жылжытыңыз', name: 'Есіміңіз', send: 'Шыршаға ілу', sending: 'Жіберілуде…', again: 'Басқа фото таңдау', more: 'Тағы бір селфи қосу',
    needName: 'Сізді тануы үшін есіміңізді жазыңыз.', net: 'Жіберілмеді. Интернетті тексеріп, қайта басыңыз.', screen: 'Шырша экраны жауап бермейді. Жүргізушіден оны ашуды сұрап, қайта басыңыз.', closed: 'Бұл мереке жабылған. Экрандағы QR-кодты қайта сканерлеңіз.', full: 'Шыршада орын қалмады.', bad: 'Бұл фото ашылмады. Басқасын таңдаңыз.',
    d: n => `${n}, экранға қараңыз!`, dp: 'Шарыңыз шыршаға ұшып барады.', dw: 'Шар жүргізуші тексергеннен кейін шығады.' },
};
const $ = s => document.querySelector(s);
const store = { get(k) { try { return localStorage[k]; } catch { } }, set(k, v) { try { localStorage[k] = v; } catch { } } };
const WEB = !!window.ELKA_WEB, token = WEB ? location.hash.slice(1).replace(/[^a-z0-9]/g, '') : location.pathname.split('/').pop();
let lang = store.get('lang') || (/^kk/.test(navigator.language) ? 'kk' : 'ru');
let img = null, zoom = 1, cx = 0, cy = 0, rid = '', lastErr = '', result = null;

function setLang(l) {
  lang = l; store.set('lang', l); document.documentElement.lang = l;
  document.querySelectorAll('[data-t]').forEach(e => { e.textContent = T[l][e.dataset.t]; });
  document.querySelectorAll('[data-l]').forEach(b => b.setAttribute('aria-pressed', b.dataset.l === l));
  $('#zoom').setAttribute('aria-label', l === 'ru' ? 'Масштаб' : 'Масштаб');
  if (lastErr) $('#err').textContent = T[l][lastErr];
  if (result) showDone();
}
document.querySelectorAll('[data-l]').forEach(b => b.onclick = () => setLang(b.dataset.l));
const show = n => { [1, 2, 3].forEach(i => { $('#s' + i).hidden = i !== n; }); scrollTo(0, 0); };
const error = k => { lastErr = k; $('#err').hidden = !k; $('#err').textContent = k ? T[lang][k] : ''; };

const cv = $('#cv'), g = cv.getContext('2d');
function draw() {
  if (!img) return;
  const s = 512 / Math.min(img.naturalWidth, img.naturalHeight) * zoom;
  const w = img.naturalWidth * s, h = img.naturalHeight * s;
  cx = Math.max(256 - w / 2, Math.min(w / 2 - 256, cx));
  cy = Math.max(256 - h / 2, Math.min(h / 2 - 256, cy));
  g.fillStyle = '#12384d'; g.fillRect(0, 0, 512, 512);
  g.drawImage(img, 256 - w / 2 + cx, 256 - h / 2 + cy, w, h);
}
function pick(e) {
  const f = e.target.files[0]; e.target.value = '';
  if (!f) return;
  const url = URL.createObjectURL(f), im = new Image();
  im.onload = () => {
    img = im; zoom = 1; cx = 0; cy = 0; $('#zoom').value = 1;
    rid = Date.now().toString(36) + Math.random().toString(36).slice(2);
    error(''); show(2); draw(); URL.revokeObjectURL(url);
  };
  im.onerror = () => alert(T[lang].bad);
  im.src = url;
}
$('#cam').onchange = $('#gal').onchange = pick;
$('#zoom').oninput = e => { const z = +e.target.value; cx *= z / zoom; cy *= z / zoom; zoom = z; draw(); };

const pts = new Map(); let pinch = 0;
const dist = () => { const [a, b] = [...pts.values()]; return Math.hypot(a.x - b.x, a.y - b.y); };
cv.onpointerdown = e => { cv.setPointerCapture(e.pointerId); pts.set(e.pointerId, { x: e.clientX, y: e.clientY }); if (pts.size === 2) pinch = dist(); };
cv.onpointermove = e => {
  const p = pts.get(e.pointerId); if (!p) return;
  if (pts.size === 1) { const k = 512 / cv.clientWidth; cx += (e.clientX - p.x) * k; cy += (e.clientY - p.y) * k; }
  p.x = e.clientX; p.y = e.clientY;
  if (pts.size === 2) { const d = dist(), z = Math.max(1, Math.min(4, zoom * d / pinch)); pinch = d; cx *= z / zoom; cy *= z / zoom; zoom = z; $('#zoom').value = z; }
  draw();
};
cv.onpointerup = cv.onpointercancel = e => pts.delete(e.pointerId);

// Сайт: отправляем селфи прямо на экран и ждём его ответа, чтобы не сказать «готово» зря
function sendWeb(name) {
  const c = document.createElement('canvas'); c.width = c.height = 400; c.getContext('2d').drawImage(cv, 0, 0, 400, 400);
  const msg = { rid, name, img: c.toDataURL('image/jpeg', .8).split(',')[1] };
  return new Promise(ok => {
    const bc = new BroadcastChannel('elka-room-' + token); let sent = false, over = false, passed = false, timers = [];
    const end = a => { if (over) return; over = true; timers.forEach(clearTimeout); stop(); bc.close(); ok(a); };
    bc.onmessage = e => { if (e.data.ack === rid) end(e.data); };
    const push = async () => { // повтор только после того, как прошлая отправка закончилась: слабый интернет не забиваем
      const good = await ElkaNet.send('elka-' + token, 'selfie', msg).then(() => passed = true, () => false);
      if (!over) timers.push(setTimeout(push, good ? 9000 : 2500));
    };
    const stop = ElkaNet.listen('elka-ack-' + rid, (ev, a) => { if (ev === 'ack') end(a); }, on => { if (on && !sent) { sent = true; push(); } });
    bc.postMessage(msg);
    timers.push(setTimeout(() => end({ error: passed ? 'screen' : 'net' }), 40000));
  });
}
function showDone() {
  $('#doneH').textContent = T[lang].d(result.name);
  $('#doneP').textContent = result.wait ? T[lang].dw : T[lang].dp;
}
$('#name').value = store.get('name') || '';
function finish(name, wait) { result = { name, wait }; $('#done').getContext('2d').drawImage(cv, 0, 0); showDone(); show(3); if (parent !== window) parent.postMessage('elka-done', location.origin); }
$('#send').onclick = async () => {
  const name = $('#name').value.trim();
  if (!name) { error('needName'); $('#name').focus(); return; }
  store.set('name', name); error('');
  const b = $('#send'); b.disabled = true; b.textContent = T[lang].sending;
  const ctl = new AbortController(), timer = setTimeout(() => ctl.abort(), 30000);
  try {
    if (WEB) {
      const j = await sendWeb(name);
      if (j.error) error(T.ru[j.error] ? j.error : 'net'); else finish(name, j.wait);
      return;
    }
    const r = await fetch('/api/selfie', { method: 'POST', signal: ctl.signal, headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ t: token, rid, name, img: cv.toDataURL('image/jpeg', .86).split(',')[1] }) });
    const j = await r.json();
    if (!r.ok) error(['closed', 'full'].includes(j.error) ? j.error : 'net');
    else finish(name, j.wait);
  } catch { error('net'); } finally { clearTimeout(timer); b.disabled = false; b.textContent = T[lang].send; }
};
$('#again').onclick = () => show(1);
$('#more').onclick = () => { result = null; $('#name').value = ''; show(1); };

setLang(lang);
if (WEB) { $('#title').textContent = 'Ёлка в лицах'; if (!token) location.replace('./'); }
else fetch('/api/event?t=' + token).then(r => r.json()).then(j => { $('#title').textContent = j.title || ''; }).catch(() => { });
