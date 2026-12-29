// Нарисованные лица для показа клиенту: ни одного реального человека.
export const NAMES = ['Айгерим', 'Данияр', 'Ольга', 'Нұрлан', 'Мария', 'Ерлан', 'Әсел', 'Сергей', 'Жанар', 'Тимур', 'Анна', 'Бекзат', 'Елена', 'Арман', 'Дина', 'Қайрат', 'Светлана', 'Руслан', 'Сәуле', 'Игорь', 'Томирис', 'Алихан']; // чередуются Ж, М
export function demoFace(i) {
  let s = i * 7919 + 13; const r = () => (s = (s * 16807 + 11) % 2147483647) / 2147483647, pick = a => a[r() * a.length | 0];
  for (let k = 0; k < 4; k++) r();
  const c = document.createElement('canvas'); c.width = c.height = 256; const g = c.getContext('2d');
  const skin = pick(['#f6cfae', '#eebd95', '#dfa57a', '#f9dcc3', '#c98d62']), hair = pick(['#1c1512', '#2e1d14', '#5a3620', '#8c5a2b', '#d2a55c', '#3c3c42']), long = i % 2 === 0;
  const el = (x, y, a, b, f) => { g.fillStyle = f; g.beginPath(); g.ellipse(x, y, a, b, 0, 0, 7); g.fill(); };
  const bg = g.createLinearGradient(0, 0, 256, 256), h = pick([200, 350, 30, 160, 265]); bg.addColorStop(0, `hsl(${h} 45% 62%)`); bg.addColorStop(1, `hsl(${h} 50% 36%)`); g.fillStyle = bg; g.fillRect(0, 0, 256, 256);
  if (long) { el(128, 128, 82, 92, hair); g.fillRect(46, 128, 164, 100); }
  el(128, 268, 92, 62, pick(['#c92d43', '#1d3f58', '#1f7a4d', '#f0ead8', '#40264f']));
  g.fillStyle = skin; g.fillRect(104, 180, 48, 44); el(128, 136, 62, 74, skin); el(66, 140, 10, 15, skin); el(190, 140, 10, 15, skin);
  g.fillStyle = hair; g.beginPath(); g.moveTo(62, 130); g.bezierCurveTo(56, 34, 200, 34, 194, 130); g.bezierCurveTo(184, 92, long ? 150 : 170, 84, long ? 110 : 128, 88); g.bezierCurveTo(88, 90, 72, 100, 62, 130); g.fill();
  if (r() < .4) { const col = pick(['#d2293f', '#1f7a4d', '#2563a8']); g.fillStyle = col; g.beginPath(); g.moveTo(58, 92); g.quadraticCurveTo(110, -20, 226, 40); g.quadraticCurveTo(196, 50, 198, 92); g.fill(); g.fillStyle = '#fff'; g.beginPath(); g.roundRect(50, 80, 156, 28, 14); g.fill(); el(226, 44, 16, 16, '#fff'); }
  const wink = r() < .2;
  for (const x of [102, 154]) {
    g.strokeStyle = hair; g.lineWidth = 6; g.lineCap = 'round'; g.beginPath(); g.moveTo(x - 13, 117); g.quadraticCurveTo(x, 109, x + 13, 117); g.stroke();
    if (wink && x > 128) { g.lineWidth = 5; g.beginPath(); g.moveTo(x - 11, 137); g.quadraticCurveTo(x, 129, x + 11, 137); g.stroke(); } else { el(x, 136, 11, 9, '#fff'); el(x, 136, 7, 8, '#2a1a12'); el(x + 2, 133, 2.4, 2.4, '#fff'); }
  }
  g.globalAlpha = .3; el(90, 162, 14, 9, '#e8604c'); el(166, 162, 14, 9, '#e8604c'); g.globalAlpha = 1;
  g.strokeStyle = 'rgba(90,40,20,.45)'; g.lineWidth = 4; g.beginPath(); g.moveTo(128, 142); g.quadraticCurveTo(138, 160, 126, 161); g.stroke();
  g.fillStyle = '#7a1f22'; g.beginPath(); g.moveTo(102, 172); g.quadraticCurveTo(128, r() < .5 ? 178 : 172, 154, 172); g.quadraticCurveTo(150, 202, 128, 202); g.quadraticCurveTo(106, 202, 102, 172); g.fill();
  g.fillStyle = '#fff'; g.beginPath(); g.moveTo(107, 174); g.quadraticCurveTo(128, 179, 149, 174); g.lineTo(145, 183); g.quadraticCurveTo(128, 187, 111, 183); g.fill();
  if (r() < .25) { g.strokeStyle = '#1b1b1f'; g.lineWidth = 5; for (const x of [101, 155]) { g.beginPath(); g.arc(x, 137, 21, 0, 7); g.stroke(); } g.beginPath(); g.moveTo(122, 134); g.lineTo(134, 134); g.stroke(); }
  return c;
}
