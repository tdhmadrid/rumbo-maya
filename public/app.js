// SPA sin dependencias. Todo texto dinámico pasa por esc() antes de entrar al DOM.
const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const mxn = (cents) => new Intl.NumberFormat('es-MX', { style: 'currency', currency: 'MXN', minimumFractionDigits: cents % 100 ? 2 : 0, maximumFractionDigits: 2 }).format(cents / 100);
const fmtDate = (d) => new Date(d + 'T12:00:00').toLocaleDateString('es-MX', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
const fmtTime = (iso) => new Date(iso).toLocaleString('es-MX', { dateStyle: 'medium', timeStyle: 'short' });
const today = () => new Date().toISOString().slice(0, 10);

let cfg, me = null, pollTimer = null;

async function api(path, { method = 'GET', body } = {}) {
  const res = await fetch('/api' + path, {
    method, headers: body ? { 'Content-Type': 'application/json' } : {}, body: body ? JSON.stringify(body) : undefined,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw Object.assign(new Error(data.error || 'Algo salió mal'), { data, status: res.status });
  return data;
}
function toast(msg) {
  const t = $('#toast'); t.textContent = msg; t.hidden = false;
  clearTimeout(toast.t); toast.t = setTimeout(() => (t.hidden = true), 2600);
}
// ---------- íconos e ilustraciones (SVG propio, sin imágenes externas) ----------
const ICONS = {
  pin: '<path d="M12 21s-7-6.2-7-11a7 7 0 0 1 14 0c0 4.8-7 11-7 11z"/><circle cx="12" cy="10" r="2.5"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  users: '<circle cx="9" cy="8" r="3.2"/><path d="M3 20c0-3.3 2.7-6 6-6s6 2.7 6 6"/><circle cx="17" cy="9" r="2.5"/><path d="M16.5 14.2c2.6.4 4.5 2.6 4.5 5.3"/>',
  check: '<path d="M5 12.5l4.5 4.5L19 7.5"/>',
  bank: '<path d="M3 10l9-6 9 6M5 10v8M9.5 10v8M14.5 10v8M19 10v8M3 20h18"/>',
  card: '<rect x="3" y="5" width="18" height="14" rx="2.5"/><path d="M3 10h18M7 15h3"/>',
  store: '<path d="M4 9l1.5-5h13L20 9M4 9v11h16V9M4 9c0 1.7 1.3 3 2.7 3S9.3 10.7 9.3 9c0 1.7 1.3 3 2.7 3s2.7-1.3 2.7-3c0 1.7 1.3 3 2.7 3S20 10.7 20 9M10 20v-5h4v5"/>',
  coin: '<circle cx="12" cy="12" r="9"/><path d="M14.8 9.4c-.4-1-1.5-1.6-2.8-1.6-1.7 0-2.9.8-2.9 2s1.2 1.7 2.9 1.9c1.7.2 2.9.7 2.9 1.9s-1.200 2-2.900 2c-1.400 0-2.500-.6-2.900-1.700M12 6v1.800M12 16.200V18"/>',
  shield: '<path d="M12 3l7.5 3v5.500c0 4.500-3.200 8-7.500 9.500-4.300-1.500-7.500-5-7.500-9.500V6L12 3z"/><path d="M9 12l2.200 2.200L15.500 10"/>',
  compass: '<circle cx="12" cy="12" r="9"/><path d="M15.500 8.500l-2 5-5 2 2-5z"/>',
  drop: '<path d="M12 3s6 6.200 6 10.500a6 6 0 0 1-12 0C6 9.200 12 3 12 3z"/>',
  ruins: '<path d="M3 20h18M5 20l2-4h10l2 4M8 16l1.500-3.500h5L16 16M10.500 12.500L12 9l1.500 3.500"/>',
  waves: '<path d="M3 9c2.500-2 4.500 2 7 0s4.500 2 7 0c1.500-1.200 2.500-1.200 4-.5M3 15c2.500-2 4.500 2 7 0s4.500 2 7 0c1.500-1.200 2.500-1.200 4-.5"/>',
  car: '<path d="M4 17v-5l2-5h12l2 5v5M4 14h16M7 17v2.500M17 17v2.500"/><circle cx="7.500" cy="14" r=".6"/><circle cx="16.500" cy="14" r=".6"/>',
  utensils: '<path d="M7 3v8M5 3v5a2 2 0 0 0 4 0V3M7 11v10M17 3c-2 1.500-3 4-3 7h3v11"/>',
  lotus: '<path d="M12 20c-4-1.500-7-4.500-7-9 3 0 5 1.200 7 3.500 2-2.300 4-3.500 7-3.500 0 4.500-3 7.500-7 9zM12 14.500C10.500 12 10.500 8 12 4c1.500 4 1.500 8 0 10.500"/>',
  mountain: '<path d="M3 20l6-10 4 6 2.500-4L21 20z"/>',
  bed: '<path d="M3 18V7M3 14h18v4M21 14v-2a3 3 0 0 0-3-3h-7v5"/><circle cx="7" cy="11" r="1.500"/>',
  search: '<circle cx="11" cy="11" r="7"/><path d="M20 20l-3.500-3.500"/>',
  globe: '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c2.500 2.500 3.500 5.500 3.500 9s-1 6.500-3.500 9c-2.500-2.500-3.500-5.500-3.500-9S9.500 5.500 12 3z"/>',
  calendar: '<rect x="3.500" y="5" width="17" height="15" rx="2.500"/><path d="M3.500 10h17M8 3v4M16 3v4"/>',
  lock: '<rect x="5" y="11" width="14" height="9" rx="2.500"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>',
  sparkle: '<path d="M12 3l1.800 5.200L19 10l-5.200 1.800L12 17l-1.800-5.200L5 10l5.200-1.800z"/>',
  home: '<path d="M4 11l8-7 8 7M6 10v10h12V10"/>',
};
const icon = (n, size = 20) => `<svg class="ic" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONS[n] || ''}</svg>`;
const CAT_ICON = { tours: 'compass', cenotes: 'drop', arqueologia: 'ruins', acuaticas: 'waves', traslados: 'car', gastronomia: 'utensils', bienestar: 'lotus', aventura: 'mountain', hospedaje: 'bed' };
const METHOD_ICON = { spei: 'bank', card: 'card', oxxo: 'store', crypto: 'coin' };

let sceneUid = 0;
const H = (h, s, l, a = 1) => `hsl(${((h % 360) + 360) % 360} ${s}% ${l}% / ${a})`;
function palm(x, y, s, lean, col) {
  const tx = x + lean * s, ty = y - 78 * s;
  const fr = [[-46, 4], [-34, -18], [-12, -28], [14, -28], [36, -16], [48, 6]];
  return `<g stroke="${col}" fill="none" stroke-linecap="round"><path d="M${x} ${y}Q${x + lean * 0.2 * s} ${y - 40 * s} ${tx} ${ty}" stroke-width="${4.5 * s}"/>` +
    fr.map(([dx, dy]) => `<path d="M${tx} ${ty}Q${tx + dx * 0.5 * s} ${ty + (dy - 14) * s} ${tx + dx * s} ${ty + (dy + 12) * s}" stroke-width="${3.2 * s}"/>`).join('') + '</g>';
}
// kind: beach | ruins | cenote | under | boat | road | food | town
function scene(kind, hue = 190, seed = 1) {
  const id = 'sc' + ++sceneUid;
  const sx = 80 + ((seed * 67) % 240);
  const skyG = `<linearGradient id="${id}k" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${H(hue, 62, 64)}"/><stop offset=".6" stop-color="${H(hue - 25, 78, 80)}"/><stop offset="1" stop-color="${H(36, 96, 85)}"/></linearGradient>`;
  const seaG = `<linearGradient id="${id}s" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${H(hue, 72, 50)}"/><stop offset="1" stop-color="${H(hue + 8, 80, 28)}"/></linearGradient>`;
  const sun = `<circle cx="${sx}" cy="120" r="48" fill="${H(30, 100, 76, .3)}"/><circle cx="${sx}" cy="120" r="27" fill="${H(28, 100, 68)}"/>`;
  const dark = H(172, 48, 15);
  const waves = [0, 1, 2, 3].map((i) => `<path d="M${-20 + i * 30} ${170 + i * 22}q30 -9 60 0t60 0t60 0t60 0t60 0t60 0t60 0t60 0" fill="none" stroke="#fff" stroke-opacity="${0.28 - i * 0.04}" stroke-width="2"/>`).join('');
  const glint = [0, 1, 2, 3].map((i) => `<rect x="${sx - 22 + i * 4}" y="${152 + i * 9}" width="${44 - i * 8}" height="3" rx="1.500" fill="${H(30, 100, 78, .7)}"/>`).join('');
  let defs = skyG + seaG, b = '';
  if (kind === 'beach' || kind === 'boat') {
    b = `<rect width="400" height="260" fill="url(#${id}k)"/>${sun}<rect y="148" width="400" height="112" fill="url(#${id}s)"/>${glint}${waves}`;
    if (kind === 'beach') b += `<path d="M0 240Q110 208 230 228T400 214V260H0z" fill="${H(38, 62, 84)}"/><path d="M0 252Q120 232 250 246T400 238V260H0z" fill="${H(36, 55, 76)}"/>${palm(326, 236, 1.05, -34, dark)}${palm(364, 244, .8, 22, dark)}${palm(52, 246, .9, 26, dark)}`;
    else b += `<path d="M300 150q40 -34 100 -6v10H300z" fill="${H(150, 45, 24)}"/><g transform="translate(${150 + (seed * 11) % 80} 160)"><path d="M0 40q40 18 92 0l-10 -16H8z" fill="#fff"/><path d="M0 40q40 18 92 0l-4 -6q-42 12 -84 0z" fill="${H(hue + 160, 70, 55)}"/><path d="M46 22V-44l36 58z" fill="#fff"/><path d="M42 22V-30L10 22z" fill="#fff" fill-opacity=".85"/><path d="M46 22V-48" stroke="${H(25, 30, 28)}" stroke-width="2.500"/></g>`;
  } else if (kind === 'ruins') {
    const cx = 215;
    let py = '';
    for (let i = 0; i < 4; i++) {
      const w = 160 - i * 30, y = 214 - i * 22;
      py += `<rect x="${cx - w / 2}" y="${y - 22}" width="${w}" height="22" fill="${H(38, 28, 70 - i * 1)}"/><rect x="${cx}" y="${y - 22}" width="${w / 2}" height="22" fill="${H(34, 30, 58)}"/>`;
    }
    py += `<rect x="${cx - 18}" y="${214 - 88 - 24}" width="36" height="24" fill="${H(38, 26, 72)}"/><rect x="${cx}" y="${214 - 88 - 24}" width="18" height="24" fill="${H(34, 28, 58)}"/><rect x="${cx - 6}" y="${214 - 88 - 15}" width="12" height="15" fill="${H(30, 30, 24)}"/><path d="M${cx - 8} 214L${cx - 5} 126h10l3 88z" fill="${H(40, 30, 80)}" opacity=".7"/>`;
    b = `<rect width="400" height="260" fill="url(#${id}k)"/>${sun}<rect y="152" width="400" height="30" fill="${H(hue, 72, 52)}"/><path d="M0 194Q100 168 200 188T400 176V260H0z" fill="${H(150, 44, 26)}"/>${py}` +
      [[26, 196, 34], [70, 204, 28], [352, 194, 36], [388, 202, 28], [318, 210, 26]].map(([x, y, r]) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${H(148, 46, 17)}"/><circle cx="${x - 8}" cy="${y - 8}" r="${r * 0.6}" fill="${H(145, 46, 22)}"/>`).join('') +
      `<path d="M0 240Q150 222 400 238V260H0z" fill="${H(140, 42, 12)}"/>`;
  } else if (kind === 'cenote') {
    const roots = [70, 120, 262, 318].map((x, i) => `<path d="M${x} 0q${i % 2 ? 8 : -8} 40 ${i % 2 ? 2 : -3} ${70 + i * 12}" stroke="${H(150, 30, 30)}" stroke-width="2.500" fill="none"/>`).join('');
    defs = `<linearGradient id="${id}r" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${H(160, 35, 12)}"/><stop offset="1" stop-color="${H(180, 40, 24)}"/></linearGradient><linearGradient id="${id}w" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${H(172, 78, 62)}"/><stop offset="1" stop-color="${H(196, 85, 32)}"/></linearGradient><linearGradient id="${id}b" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff" stop-opacity=".55"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></linearGradient>`;
    b = `<rect width="400" height="260" fill="url(#${id}r)"/><ellipse cx="205" cy="26" rx="84" ry="24" fill="${H(hue, 70, 78)}"/><ellipse cx="205" cy="26" rx="52" ry="14" fill="${H(40, 95, 90)}"/>${roots}<polygon points="165,36 245,36 330,214 80,214" fill="url(#${id}b)"/><ellipse cx="205" cy="218" rx="190" ry="46" fill="url(#${id}w)"/><ellipse cx="205" cy="212" rx="120" ry="24" fill="none" stroke="#fff" stroke-opacity=".4" stroke-width="2"/><ellipse cx="205" cy="212" rx="70" ry="12" fill="none" stroke="#fff" stroke-opacity=".5" stroke-width="2"/>` +
      `<path d="M0 0v120q30 -10 44 -50 20 -36 30 -70z" fill="${H(165, 30, 8)}"/><path d="M400 0v110q-34 -8 -46 -46 -14 -32 -24 -64z" fill="${H(165, 30, 8)}"/>`;
  } else if (kind === 'under') {
    defs = `<linearGradient id="${id}u" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${H(188, 88, 58)}"/><stop offset="1" stop-color="${H(214, 82, 20)}"/></linearGradient>`;
    const fish = (x, y, s, c) => `<g transform="translate(${x} ${y}) scale(${s})"><ellipse rx="17" ry="9" fill="${c}"/><path d="M15 0l15 -9v18z" fill="${c}"/><circle cx="-8" cy="-2" r="2" fill="#10292b"/><path d="M-2 -9q6 8 0 18" stroke="#fff" stroke-opacity=".5" stroke-width="2.500" fill="none"/></g>`;
    b = `<rect width="400" height="260" fill="url(#${id}u)"/>` +
      [60, 150, 240, 330].map((x, i) => `<polygon points="${x},0 ${x + 34},0 ${x + 90 - i * 14},260 ${x - 10},260" fill="#fff" opacity=".07"/>`).join('') +
      fish(120, 100, 1.2, H(28, 98, 60)) + fish(210, 150, 1, H(48, 98, 62)) + fish(310, 84, .9, H(12, 90, 62)) + fish(70, 170, .7, H(48, 98, 62)) + fish(290, 170, 1.15, H(28, 98, 60)) +
      `<path d="M0 232q70 -26 140 -4t150 -6 110 -4V260H0z" fill="${H(38, 50, 62)}"/>` +
      [[40, 234, H(338, 72, 62)], [86, 240, H(280, 50, 62)], [330, 236, H(338, 72, 62)], [372, 240, H(20, 90, 62)]].map(([x, y, c]) => `<path d="M${x} ${y}c-6 -22 -16 -28 -12 -44M${x} ${y}c2 -22 12 -26 14 -42M${x} ${y}c0 -14 0 -22 -2 -34" stroke="${c}" stroke-width="6" stroke-linecap="round" fill="none"/>`).join('') +
      [[100, 60, 5], [112, 40, 3], [270, 90, 4], [284, 64, 6], [180, 50, 3]].map(([x, y, r]) => `<circle cx="${x}" cy="${y}" r="${r}" fill="none" stroke="#fff" stroke-opacity=".6" stroke-width="1.600"/>`).join('');
  } else if (kind === 'road') {
    b = `<rect width="400" height="260" fill="url(#${id}k)"/>${sun}<rect y="140" width="400" height="120" fill="${H(140, 42, 30)}"/><path d="M0 140Q100 124 200 136T400 130V150H0z" fill="${H(150, 40, 20)}"/><polygon points="192,140 208,140 340,260 60,260" fill="${H(220, 10, 26)}"/><polygon points="196,140 204,140 214,260 186,260" fill="none"/>` +
      [0, 1, 2, 3].map((i) => `<polygon points="${199 - 0.6 - i * 1.2},${150 + i * 28} ${201 + 0.6 + i * 1.2},${150 + i * 28} ${201 + 1.4 + i * 1.9},${166 + i * 28} ${199 - 1.4 - i * 1.9},${166 + i * 28}" fill="#fff" opacity=".85"/>`).join('') +
      palm(70, 200, 1.1, 22, dark) + palm(330, 206, 1.25, -26, dark) + palm(26, 232, .9, 18, dark);
  } else if (kind === 'food') {
    const flags = Array.from({ length: 10 }, (_, i) => `<path d="M${i * 44 - 2} 0h44l-22 38z" fill="${[H(330, 80, 62), H(28, 95, 58), H(175, 70, 42), H(48, 98, 60), H(280, 50, 58)][i % 5]}"/>`).join('');
    const taco = (x, y, r) => `<path d="M${x - r} ${y}a${r} ${r} 0 0 1 ${2 * r} 0z" fill="${H(40, 78, 70)}" stroke="${H(34, 60, 52)}" stroke-width="2"/><circle cx="${x - r * 0.45}" cy="${y - 2}" r="${r * 0.14}" fill="${H(130, 60, 40)}"/><circle cx="${x}" cy="${y - 4}" r="${r * 0.16}" fill="${H(8, 80, 52)}"/><circle cx="${x + r * 0.45}" cy="${y - 2}" r="${r * 0.14}" fill="${H(130, 60, 40)}"/>`;
    b = `<rect width="400" height="260" fill="${H(24, 92, 62)}"/><circle cx="60" cy="230" r="90" fill="${H(14, 90, 56)}" opacity=".5"/><circle cx="360" cy="40" r="80" fill="${H(40, 96, 66)}" opacity=".55"/><path d="M0 4q200 26 400 0" stroke="#fff" stroke-opacity=".6" fill="none" stroke-width="2"/>${flags}` +
      `<circle cx="200" cy="158" r="84" fill="#fff"/><circle cx="200" cy="158" r="68" fill="${H(40, 45, 95)}" stroke="${H(24, 40, 85)}" stroke-width="3"/>${taco(168, 170, 34)}${taco(228, 170, 34)}${taco(198, 138, 30)}` +
      `<circle cx="318" cy="205" r="26" fill="${H(100, 70, 45)}"/><circle cx="318" cy="205" r="20" fill="${H(90, 75, 70)}"/><path d="M318 205l-14 -9M318 205v-16M318 205l14 -9" stroke="${H(100, 70, 45)}" stroke-width="2"/><path d="M62 190q22 -30 34 4" stroke="${H(6, 82, 48)}" stroke-width="9" stroke-linecap="round" fill="none"/>`;
  } else { // town
    const cols = [hue, hue + 38, hue - 34, hue + 100, hue + 12];
    const ws = [84, 76, 92, 70, 84]; let x = -6, bl = '';
    ws.forEach((w, i) => {
      const h = [120, 138, 176, 112, 130][i], y = 226 - h;
      bl += `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${H(cols[i], 62, 74)}"/><rect x="${x}" y="${y}" width="${w}" height="8" fill="${H(cols[i], 55, 60)}"/>`;
      for (let r = 0; r < Math.floor(h / 52); r++) for (let c = 0; c < 2; c++) bl += `<path d="M${x + 14 + c * 36} ${y + 40 + r * 46}v-14a8 8 0 0 1 16 0v14z" fill="${H(cols[i] + 200, 35, 24)}"/>`;
      if (i === 2) bl += `<path d="M${x + w / 2 - 12} ${y}v-26a12 12 0 0 1 24 0v26z" fill="${H(cols[i], 55, 66)}"/><path d="M${x + w / 2 - 5} ${y - 6}v-14a5 5 0 0 1 10 0v14z" fill="${H(cols[i] + 200, 35, 24)}"/>`;
      bl += `<path d="M${x + w / 2 - 9} 226v-30a9 9 0 0 1 18 0v30z" fill="${H(25, 45, 30)}"/>`;
      x += w + 2;
    });
    b = `<rect width="400" height="260" fill="url(#${id}k)"/>${sun}${bl}<rect y="226" width="400" height="34" fill="${H(30, 28, 70)}"/>` + [0, 1, 2, 3, 4, 5, 6, 7].map((i) => `<path d="M${i * 54 - 10} 240h42M${i * 54 + 14} 250h42" stroke="${H(30, 24, 58)}" stroke-width="2"/>`).join('');
  }
  return `<svg class="art" viewBox="0 0 400 260" preserveAspectRatio="xMidYMid slice" role="img" aria-hidden="true"><defs>${defs}</defs>${b}</svg>`;
}
Object.assign(ICONS, {
  plane: '<path d="M2 16l8-4V5.500a2 2 0 0 1 4 0V12l8 4v2l-8-2v4l2 1.500V22l-4-1-4 1v-1.500L10 19v-4l-8 2z"/>',
  swap: '<path d="M7 4L3 8l4 4M3 8h14M17 20l4-4-4-4M21 16H7"/>',
  arrow: '<path d="M5 12h14M13 6l6 6-6 6"/>',
  suitcase: '<rect x="4" y="7" width="16" height="13" rx="2.500"/><path d="M9 7V5a1.500 1.500 0 0 1 1.500-1.500h3A1.500 1.500 0 0 1 15 5v2"/>',
});

// ---------- divisas ----------
let cur = 'MXN';
try { cur = localStorage.getItem('rm-cur') || 'MXN'; } catch {}
const CUR = { MXN: ['$', 'MXN'], USD: ['US$', 'USD'], EUR: ['€', 'EUR'] };
const fmtCur = (cents, c) => c === 'MXN' ? mxn(cents) : `${CUR[c][0]}${new Intl.NumberFormat('es-MX', { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(cents / 100)} ${c}`;
const convert = (mxnCents, c) => c === 'MXN' ? mxnCents : Math.round((mxnCents / cfg.currencies[c].rate) * (1 + cfg.fxFeeBps / 10000));
const money = (mxnCents) => fmtCur(convert(mxnCents, cur), cur);
const bmoney = (b) => fmtCur(b.charge_cents ?? b.total_cents, b.currency || 'MXN');
const feeTxt = () => (cfg.fxFeeBps / 100).toString().replace('.', ',') + ' %';
const curOk = (c, m) => c === 'MXN' || (m !== 'spei' && m !== 'oxxo');

// ---------- selector de lugares ----------
const PK_GROUPS = [['airport', 'Aeropuertos', 'Aeropuerto', 'plane'], ['zone', 'Ciudades y zonas', 'Ciudad o zona', 'pin'], ['port', 'Puertos y ferris', 'Puerto', 'waves']];
const pkMeta = (t) => PK_GROUPS.find((g) => g[0] === t) || PK_GROUPS[1];
const norm = (x) => x.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
function pkBtn(id) { const p = place(id), m = pkMeta(p.type); return `<span class="pk-ic">${icon(m[3], 20)}</span><span class="pk-txt"><b>${esc(p.short)}</b><small>${m[2]}</small></span>`; }
function placeField(label, name, value) {
  return `<div class="tf pk" data-pk="${name}"><label>${label}</label>
    <button type="button" class="pk-btn" aria-haspopup="listbox" aria-expanded="false">${pkBtn(value)}</button>
    <input type="hidden" name="${name}" value="${esc(value)}">
    <div class="pk-pop" hidden><div class="pk-top"><span>${label}</span><button type="button" class="pk-x" aria-label="Cerrar">✕</button></div>
      <div class="pk-search">${icon('search', 18)}<input type="text" placeholder="Busca un aeropuerto o ciudad…" autocomplete="off" aria-label="Buscar lugar"></div>
      <div class="pk-list" role="listbox"></div></div></div>`;
}
function pkSet(box, id) { box.querySelector('input[type=hidden]').value = id; box.querySelector('.pk-btn').innerHTML = pkBtn(id); }
function pkRender(box, q = '') {
  const cur = box.querySelector('input[type=hidden]').value, nq = norm(q.trim());
  const html = PK_GROUPS.map(([t, title, , ic]) => {
    const items = cfg.places.filter((p) => p.type === t && (!nq || norm(p.name).includes(nq)));
    return items.length ? `<div class="pk-g">${title}</div>${items.map((p) => `<button type="button" role="option" class="pk-it ${p.id === cur ? 'on' : ''}" data-id="${esc(p.id)}"><span class="pk-ic">${icon(ic, 18)}</span><span>${esc(p.name)}</span>${p.id === cur ? icon('check', 18) : ''}</button>`).join('')}` : '';
  }).join('');
  box.querySelector('.pk-list').innerHTML = html || `<div class="pk-empty">No encontramos ese lugar</div>`;
}
function pkClose() { $$('.pk.open').forEach((b) => { b.classList.remove('open'); b.querySelector('.pk-pop').hidden = true; b.querySelector('.pk-btn').setAttribute('aria-expanded', 'false'); }); document.body.classList.remove('pk-lock'); }
function bindPickers(root) {
  $$('.pk', root).forEach((box) => {
    const btn = box.querySelector('.pk-btn'), pop = box.querySelector('.pk-pop'), inp = box.querySelector('.pk-search input');
    const open = () => { pkClose(); pkRender(box); inp.value = ''; pop.hidden = false; box.classList.add('open'); btn.setAttribute('aria-expanded', 'true'); if (matchMedia('(max-width:860px)').matches) document.body.classList.add('pk-lock'); setTimeout(() => inp.focus({ preventScroll: true }), 30); };
    btn.onclick = () => (box.classList.contains('open') ? pkClose() : open());
    box.querySelector('.pk-x').onclick = pkClose;
    inp.oninput = () => pkRender(box, inp.value);
    inp.onkeydown = (e) => { if (e.key === 'Escape') { pkClose(); btn.focus(); } if (e.key === 'Enter') { e.preventDefault(); box.querySelector('.pk-it')?.click(); } };
    box.querySelector('.pk-list').onclick = (e) => { const it = e.target.closest('.pk-it'); if (!it) return; pkSet(box, it.dataset.id); pkClose(); btn.focus(); };
  });
}
if (!window.__pkBound) { window.__pkBound = true; document.addEventListener('click', (e) => { if (!e.target.closest('.pk')) pkClose(); }); }

// ---------- lugares, vehículos y formatos ----------
const place = (id) => cfg.places.find((p) => p.id === id) || { id, name: id, short: id, type: 'zone', scene: 'beach', hue: 190, seed: 1 };
const veh = (id) => cfg.vehicles.find((v) => v.id === id) || { id, name: id, maxPax: 4 };
const placeArt = (id) => { const p = place(id); return scene(p.scene, p.hue, p.seed); };
function routeArt(a, b) {
  const A = place(a), B = place(b);
  const p = A.type === 'airport' && B.type !== 'airport' ? B : B.type === 'airport' && A.type !== 'airport' ? A : B;
  return scene(p.scene, p.hue, p.seed);
}
const dur = (m) => (m >= 60 ? `${Math.floor(m / 60)} h${m % 60 ? ' ' + (m % 60) + ' min' : ''}` : `${m} min`);
const fmtShort = (d) => new Date(d + 'T12:00:00').toLocaleDateString('es-MX', { weekday: 'short', day: 'numeric', month: 'short' });
const routeLabel = (a, b) => `${esc(place(a).short)} → ${esc(place(b).short)}`;
const VEH_HINT = { sedan: 'Parejas y familias pequeñas', suv: 'Más espacio para equipaje', van: 'Familias y grupos', minibus: 'Grupos grandes' };

function vehicleArt(id) {
  const body = '#0a6c73', glass = '#c9ecea', tire = '#10292b';
  const wheel = (x) => `<circle cx="${x}" cy="62" r="11" fill="${tire}"/><circle cx="${x}" cy="62" r="4.500" fill="#d9e4e3"/>`;
  let b;
  if (id === 'sedan') b = `<path d="M8 62V50q0-9 11-11l22-4 17-15h44l20 15 20 5q6 2 6 10v12z" fill="${body}"/><path d="M62 35l12-11h26l15 11z" fill="${glass}"/><rect x="132" y="46" width="8" height="5" rx="2" fill="#ffb23f"/>${wheel(44)}${wheel(126)}`;
  else if (id === 'suv') b = `<path d="M8 62V44q0-9 11-12l12-3 9-15h70q11 0 15 12l17 9q6 3 6 10v17z" fill="${body}"/><path d="M52 29l8-11h26v11zM92 29V18h16l9 11z" fill="${glass}"/><rect x="146" y="44" width="8" height="5" rx="2" fill="#ffb23f"/>${wheel(44)}${wheel(128)}`;
  else if (id === 'van') b = `<path d="M6 62V28q0-11 12-11h98q10 0 16 10l15 13q4 4 4 10v12z" fill="${body}"/><path d="M22 26h20v16H22zM48 26h20v16H48zM74 26h20v16H74zM102 26h14l12 16h-26z" fill="${glass}"/><rect x="150" y="46" width="8" height="5" rx="2" fill="#ffb23f"/><path d="M6 50h148" stroke="#ffb23f" stroke-width="3"/>${wheel(40)}${wheel(128)}`;
  else b = `<path d="M4 62V26q0-8 8-8h124q9 0 15 9l12 15q4 4 4 10v10z" fill="${body}"/><path d="M14 26h18v15H14zM36 26h18v15H36zM58 26h18v15H58zM80 26h18v15H80zM102 26h18v15h-18zM124 26h10l10 15h-20z" fill="${glass}"/><path d="M4 50h156" stroke="#ffb23f" stroke-width="3"/>${wheel(34)}${wheel(132)}`;
  return `<svg viewBox="0 0 168 78" role="img" aria-label="${esc(veh(id).name)}">${b}<ellipse cx="86" cy="74" rx="76" ry="3" fill="#10292b" opacity=".12"/></svg>`;
}
const logoMark = `<svg width="34" height="34" viewBox="0 0 40 40" aria-hidden="true"><rect width="40" height="40" rx="12" fill="#0a6c73"/><circle cx="20" cy="17" r="7" fill="#ffb23f"/><path d="M5 27q5 -5 10 0t10 0 10 0v13H5z" fill="#fff" opacity=".95"/><path d="M5 31q5 -4 10 0t10 0 10 0" stroke="#0a6c73" stroke-width="1.800" fill="none" opacity=".35"/></svg>`;

// ---------- estructura ----------
function renderChrome() {
  document.title = `${cfg.name} · Traslados en la Península de Yucatán`;
  $('#brand').innerHTML = `${logoMark}<span>${esc(cfg.name)}</span>`;
  const bn = $('#sandbox-banner');
  bn.hidden = !(cfg.demo || cfg.mode === 'sandbox');
  bn.textContent = cfg.demo ? 'Demostración: rutas, precios, proveedores y pagos son de ejemplo y se pierden al recargar.' : 'Modo de pruebas: los pagos son simulados y no se cobra dinero real.';
  const links = [`<a href="#/">Reservar</a>`, `<a href="#/consultar">Mi reserva</a>`];
  if (me) {
    if (me.role === 'provider') links.push(`<a href="#/panel">Mi panel</a>`);
    if (me.role === 'admin') links.push(`<a href="#/admin">Admin</a>`);
    links.push(`<button id="logout">Salir (${esc(me.name.split(' ')[0])})</button>`);
  } else if (!cfg.demo) links.push(`<a href="#/proveedores">Para transportistas</a>`, `<a href="#/ingresar" class="cta">Ingresar</a>`);
  links.push(`<div class="curseg" role="group" aria-label="Moneda">${Object.keys(CUR).map((c) => `<button type="button" data-cur="${c}" aria-pressed="${c === cur}" class="${c === cur ? 'on' : ''}">${c}</button>`).join('')}</div>`);
  $('#nav').innerHTML = links.join('');
  $$('.curseg button').forEach((bt) => (bt.onclick = () => { cur = bt.dataset.cur; try { localStorage.setItem('rm-cur', cur); } catch {} renderChrome(); route(); }));
  const logout = $('#logout');
  if (logout) logout.onclick = async () => { await api('/auth/logout', { method: 'POST', body: {} }); me = null; renderChrome(); location.hash = '#/'; };

  const c = cfg.contact || {};
  const contact = [c.email && `<li>${icon('globe', 18)}<a href="mailto:${esc(c.email)}">${esc(c.email)}</a></li>`, c.phone && `<li>${icon('globe', 18)}<a href="tel:${esc(c.phone)}">${esc(c.phone)}</a></li>`,
    c.whatsapp && `<li>${icon('globe', 18)}<a href="https://wa.me/${esc(String(c.whatsapp).replace(/\D/g, ''))}">WhatsApp</a></li>`].filter(Boolean);
  $('#footer').innerHTML = `<div class="fgrid"><div><a class="brand" href="#/">${logoMark}<span>${esc(cfg.name)}</span></a><p>${esc(cfg.tagline)}.</p>${contact.length ? `<ul>${contact.join('')}</ul>` : ''}</div>
    <div><b style="color:#fff">Formas de pago</b><ul style="margin-top:10px">${cfg.methods.map((m) => `<li>${icon(METHOD_ICON[m.id], 18)}${esc(m.name)}</li>`).join('')}</ul></div></div>
    <div class="small">Precios por vehículo y no por persona. Base en pesos mexicanos (MXN); en USD y EUR se suma ${feeTxt()} de cargo por conversión.</div>`;
}

const view = (html) => { const a = $('#app'); a.innerHTML = html; a.style.animation = 'none'; void a.offsetWidth; a.style.animation = ''; window.scrollTo(0, 0); };
const fail = (e) => view(`<div class="panel narrow"><h2>Ups</h2><p class="error">${esc(e.message)}</p><a class="btn ghost" href="#/">Volver al inicio</a></div>`);
const cleanName = (s) => esc(String(s || '').replace(/^DEMO\s*·\s*/, 'Demo · '));
const initial = (s) => esc((s || '?').replace(/^DEMO\s*·\s*/, '').trim().charAt(0).toUpperCase());

// ---------- buscador de traslados ----------
function transferForm(v = {}) {
  const rt = v.rt === '1';
  return `<form class="tsearch" id="tf">
    <div class="r1">
      ${placeField('Origen', 'from', v.from || 'cun')}
      <button type="button" class="swap" id="tf-swap" aria-label="Invertir origen y destino">${icon('swap', 20)}</button>
      ${placeField('Destino', 'to', v.to || 'playa')}
    </div>
    <div class="r2">
      <div class="tf"><label for="tf-date">Fecha de ida</label><input id="tf-date" type="date" name="date" min="${today()}" value="${esc(v.date || '')}" required></div>
      <div class="tf"><label for="tf-pax">Pasajeros</label><select id="tf-pax" name="pax">${Array.from({ length: 14 }, (_, i) => `<option value="${i + 1}" ${String(i + 1) === String(v.pax || 2) ? 'selected' : ''}>${i + 1} ${i ? 'pasajeros' : 'pasajero'}</option>`).join('')}</select></div>
      <label class="rtline"><input type="checkbox" id="tf-rt" ${rt ? 'checked' : ''}> Viaje redondo</label>
      <button class="btn sun lg">${icon('search', 20)} Buscar</button>
    </div>
    <div class="r3" id="tf-rbox" ${rt ? '' : 'hidden'}><div class="tf"><label for="tf-rdate">Fecha de regreso</label><input id="tf-rdate" type="date" name="rdate" min="${today()}" value="${esc(v.rdate || '')}" ${rt ? 'required' : ''}></div></div>
  </form>`;
}
function bindTransferForm() {
  const f = $('#tf'), rt = $('#tf-rt');
  bindPickers(f);
  $('#tf-swap').onclick = () => { const a = f.from.value, b = f.to.value; pkSet($('[data-pk=from]', f), b); pkSet($('[data-pk=to]', f), a); };
  rt.onchange = () => { $('#tf-rbox').hidden = !rt.checked; f.rdate.required = rt.checked; if (rt.checked && !f.rdate.value && f.date.value) f.rdate.value = f.date.value; };
  f.date.onchange = () => { f.rdate.min = f.date.value || today(); if (f.rdate.value && f.rdate.value < f.date.value) f.rdate.value = f.date.value; };
  f.onsubmit = (e) => {
    e.preventDefault();
    if (f.from.value === f.to.value) return toast('Elige un origen y un destino distintos');
    const p = new URLSearchParams({ from: f.from.value, to: f.to.value, date: f.date.value, pax: f.pax.value });
    if (rt.checked) { p.set('rt', '1'); p.set('rdate', f.rdate.value); }
    location.hash = '#/traslados?' + p;
  };
}

// ---------- páginas ----------
async function pageHome() {
  const popular = await api('/routes/popular');
  view(`
    <section class="hero-home">${scene('beach', 196, 2)}
      <div class="hero-in">
        <span class="eyebrow">${icon('car', 16)} Traslados privados · Aeropuerto, hotel y más</span>
        <h1>Del aeropuerto a tu hotel, <em>a precio fijo</em></h1>
        <p class="lead">Traslados en Cancún, Playa del Carmen, Tulum y toda la Península de Yucatán. Elige tu vehículo, ve el total y reserva en minutos.</p>
        ${transferForm({})}
      </div>
    </section>
    <div class="trust">
      <div><span class="bub">${icon('coin', 24)}</span><p style="margin:0"><b>Precio fijo por vehículo</b><span>Lo que ves es lo que pagas, sin regatear ni sorpresas.</span></p></div>
      <div><span class="bub">${icon('shield', 24)}</span><p style="margin:0"><b>Transportistas aprobados</b><span>Revisamos a cada operador antes de publicarlo.</span></p></div>
      <div><span class="bub">${icon('card', 24)}</span><p style="margin:0"><b>Paga como prefieras</b><span>SPEI, tarjeta, efectivo en OXXO o cripto.</span></p></div>
    </div>
    <section class="sec"><div class="sec-h"><div><h2>Rutas populares</h2><p>Precio más bajo por vehículo, un sentido.</p></div></div>
      ${popular.length ? `<div class="grid">${popular.map((r) => `<a class="lcard" href="#/traslados?from=${esc(r.a)}&to=${esc(r.b)}&pax=2">
        <div class="ph">${routeArt(r.a, r.b)}<span class="catbadge">${icon('car', 14)}${r.offers} ${r.offers === 1 ? 'opción' : 'opciones'}</span><span class="pricetag"><small>Desde</small> ${money(r.from_cents)}</span></div>
        <div class="lbody"><h3>${routeLabel(r.a, r.b)}</h3><div class="mrow"><span>${icon('clock', 15)}${dur(r.min)}</span><span>${icon('swap', 15)}Ambos sentidos</span></div></div></a>`).join('')}</div>`
        : `<div class="empty"><b>Pronto habrá rutas publicadas</b>Estamos sumando transportistas.</div>`}</section>
    <section class="sec"><div class="sec-h"><div><h2>Elige tu vehículo</h2><p>El precio es por vehículo, no por persona.</p></div></div>
      <div class="vgrid">${cfg.vehicles.map((v) => `<div class="vcard"><div class="vart">${vehicleArt(v.id)}</div><b>${esc(v.name)}</b><span>Hasta ${v.maxPax} pasajeros</span><small>${esc(VEH_HINT[v.id] || '')}</small></div>`).join('')}</div></section>
    <section class="sec"><div class="sec-h"><h2>Reservar es fácil</h2></div>
      <div class="steps">
        <div class="step"><div class="n">1</div><b>Dinos tu ruta</b><p>Origen, destino, fecha y cuántos viajan. Comparamos vehículos y precios por ti.</p></div>
        <div class="step"><div class="n">2</div><b>Elige y reserva</b><p>Agregas tu vuelo y el hotel. Apartamos tu vehículo mientras pagas.</p></div>
        <div class="step"><div class="n">3</div><b>Paga y listo</b><p>Con la forma de pago que prefieras. Recibes tu código de reserva al instante.</p></div>
      </div></section>
    <section class="sec"><div class="sec-h"><div><h2>Formas de pago</h2><p>Pensadas para viajeros de aquí y de fuera.</p></div></div>
      <div class="pays">${cfg.methods.map((m) => `<div class="pay-tile"><span class="bub">${icon(METHOD_ICON[m.id], 24)}</span><p style="margin:0"><b>${esc(m.name)}</b><span>${esc(m.note)}</span></p></div>`).join('')}</div></section>
    ${cfg.demo ? '' : `<section class="band"><div><h2>¿Tienes vehículos?</h2><p>Publica tus rutas y recibe reservas con pago asegurado. Nosotros cobramos al cliente; tú recibes tu parte por SPEI o USDT.</p></div><a class="btn sun lg" href="#/proveedores">Quiero ser transportista</a></section>`}`);
  bindTransferForm();
}

async function pageResults(params) {
  const q = Object.fromEntries(params);
  if (!q.from || !q.to || q.from === q.to) return (location.hash = '#/');
  const pax = Number(q.pax) || 2, rt = q.rt === '1', mult = rt ? 2 : 1;
  const qs = new URLSearchParams({ from: q.from, to: q.to, pax });
  if (q.date) qs.set('date', q.date);
  if (rt) { qs.set('rt', '1'); if (q.rdate) qs.set('rdate', q.rdate); }
  const offers = await api('/search?' + qs);
  const popular = offers.length ? [] : (await api('/routes/popular')).slice(0, 4);
  const link = (o) => { const p = new URLSearchParams({ from: q.from, to: q.to, date: q.date, pax }); if (q.time) p.set('time', q.time); if (rt) { p.set('rt', '1'); p.set('rdate', q.rdate || q.date); } return `#/reservar/${o.id}?${p}`; };
  view(`
    <div class="page-h"><h1 style="font-size:clamp(1.7rem,4vw,2.5rem)">${routeLabel(q.from, q.to)}</h1>
      <p>${pax} ${pax === 1 ? 'pasajero' : 'pasajeros'}${q.date ? ' · ' + esc(fmtShort(q.date)) : ''}${rt ? ' · ida y vuelta' + (q.rdate ? ' (regreso ' + esc(fmtShort(q.rdate)) + ')' : '') : ' · solo ida'}</p></div>
    ${transferForm(q)}
    <div class="toolbar" style="margin-top:26px"><span class="count">${offers.length} ${offers.length === 1 ? 'opción' : 'opciones'} · precio por vehículo${rt ? ', ida y vuelta' : ''}</span></div>
    ${offers.length ? `<div class="offers">${offers.map((o) => `
      <div class="offer ${o.available ? '' : 'off'}">
        <div class="vart">${vehicleArt(o.vehicle)}</div>
        <div><h3>${esc(veh(o.vehicle).name)}</h3>
          <div class="chips2"><span>${icon('users', 16)}Hasta ${veh(o.vehicle).maxPax} pasajeros</span><span>${icon('clock', 16)}${dur(o.duration_min)}</span><span>${cleanName(o.provider_name)}</span></div>
          ${o.includes ? `<ul class="inc">${o.includes.split(',').map((i) => i.trim()).filter(Boolean).slice(0, 4).map((i) => `<li>${icon('check', 15)}${esc(i)}</li>`).join('')}</ul>` : ''}</div>
        <div class="buy"><div><b>${money(o.price_cents * mult)}</b><small>${rt ? 'ida y vuelta' : 'solo ida'} · por vehículo</small></div>
          ${!o.available ? `<span class="tag bad">Sin disponibilidad ese día</span>` : q.date ? `<a class="btn" href="${link(o)}">Reservar</a>` : `<button class="btn ghost" type="button" data-needdate>Elegir fecha</button>`}</div>
      </div>`).join('')}</div>
      ${cur !== 'MXN' ? `<p class="meta" style="margin-top:16px">${cur}: convertido desde pesos a ${cfg.currencies[cur].rate} MXN por ${cur}, más ${feeTxt()} de cargo por conversión ya incluido.</p>` : ''}<p class="meta" style="margin-top:16px">Cada precio es por vehículo completo, no por persona. Puedes invertir el trayecto: las rutas valen igual en ambos sentidos.</p>`
      : `<div class="empty"><b>Aún no tenemos traslados en esa ruta</b>Prueba con otra ruta, un destino cercano o menos pasajeros.${popular.length ? `<br><br>${popular.map((r) => `<a class="chip" style="margin:3px" href="#/traslados?from=${esc(r.a)}&to=${esc(r.b)}&pax=${pax}">${routeLabel(r.a, r.b)}</a>`).join('')}` : ''}</div>`}`);
  bindTransferForm();
  $$('[data-needdate]').forEach((b) => (b.onclick = () => { $('#tf').scrollIntoView({ behavior: 'smooth', block: 'center' }); setTimeout(() => $('#tf-date').focus({ preventScroll: true }), 400); }));
}

const progress = (n) => `<div class="prog" aria-label="Progreso de la reserva">${['Tu viaje y pago', 'Instrucciones de pago', 'Reserva confirmada'].map((t, i) => `${i ? '<span class="bar2"></span>' : ''}<span class="s ${i + 1 === n ? 'on' : i + 1 < n ? 'done' : ''}"><i>${i + 1 < n ? '✓' : i + 1}</i>${t}</span>`).join('')}</div>`;

async function pageCheckout(routeId, params) {
  const o = await api('/routes/' + encodeURIComponent(routeId));
  const from = params.get('from'), to = params.get('to'), date = params.get('date'), pax = Number(params.get('pax') || 2);
  const rt = params.get('rt') === '1', rdate = params.get('rdate') || date;
  if (!date || !from || !to) return (location.hash = '#/');
  const total = o.price_cents * (rt ? 2 : 1);
  const fa = place(from).type === 'airport', ta = place(to).type === 'airport';
  view(`
    <div class="crumbs"><a href="#/traslados?from=${esc(from)}&to=${esc(to)}&date=${esc(date)}&pax=${pax}${rt ? '&rt=1&rdate=' + esc(rdate) : ''}">← Volver a los resultados</a></div>
    <h1 style="font-size:clamp(1.9rem,4vw,2.6rem)">Confirma tu traslado</h1>
    ${progress(1)}
    <div class="two co">
      <form id="ck">
        <div class="card"><h3><span class="n">1</span>Detalles del viaje</h3>
          <div class="row">
            <div class="field"><label for="k1">${fa ? 'Hora de llegada de tu vuelo' : ta ? 'Hora a la que te recogemos' : 'Hora de recogida'}</label><input id="k1" name="time" type="time" required value="${esc(params.get('time') || '')}"></div>
            ${fa || ta ? `<div class="field"><label for="k2">${fa ? 'Número de vuelo de llegada' : 'Número de vuelo de salida'} <span class="meta">(opcional)</span></label><input id="k2" name="flight" maxlength="20" placeholder="Ej. AM 123" autocomplete="off"></div>` : '<div></div>'}
          </div>
          ${fa ? '' : `<div class="field"><label for="k3">${ta ? 'Hotel o dirección de recogida' : 'Dirección u hotel de recogida'}</label><input id="k3" name="pickup" required maxlength="200" placeholder="Nombre del hotel, calle o referencia"></div>`}
          ${ta ? '' : `<div class="field"><label for="k4">Hotel o dirección de destino</label><input id="k4" name="dropoff" required maxlength="200" placeholder="Nombre del hotel, calle o referencia"></div>`}
          ${rt ? `<div class="field"><label for="k5">Hora de recogida del regreso (${esc(fmtShort(rdate))})</label><input id="k5" name="rtime" type="time" required></div>` : ''}
          <p class="meta" style="margin:0">Estos datos se los pasamos al operador para coordinar la recogida.</p>
        </div>
        <div class="card"><h3><span class="n">2</span>¿A nombre de quién?</h3>
          <div class="field"><label for="n1">Nombre completo</label><input id="n1" name="name" required value="${esc(me?.name || '')}" autocomplete="name"></div>
          <div class="row">
            <div class="field"><label for="n2">Correo</label><input id="n2" name="email" type="email" required value="${esc(me?.email || '')}" autocomplete="email"></div>
            <div class="field"><label for="n3">Teléfono / WhatsApp</label><input id="n3" name="phone" type="tel" required value="${esc(me?.phone || '')}" autocomplete="tel"></div>
          </div>
          <p class="meta" style="margin:0">Con tu correo y el código que recibas podrás consultar la reserva cuando quieras.</p>
        </div>
        <div class="card"><h3><span class="n">3</span>¿Cómo quieres pagar?</h3>
          <div class="methods">${cfg.methods.filter((m) => curOk(cur, m.id)).map((m, i) => `
            <label class="method"><input type="radio" name="method" value="${m.id}" ${i === 0 ? 'checked' : ''}><span class="bub">${icon(METHOD_ICON[m.id], 24)}</span><span><b>${esc(m.name)}</b><span class="n">${esc(m.note)}</span></span><span class="dot"></span></label>`).join('')}</div>
          ${cur !== 'MXN' ? `<p class="meta" style="margin:12px 0 0">SPEI y OXXO solo cobran en pesos. Para pagar en ${cur} usa tarjeta o cripto, o cambia la moneda a MXN arriba.</p>` : ''}
          <div id="cardbox" class="sub" hidden>
            <div class="field"><label for="c1">Número de tarjeta</label><input id="c1" name="cardnum" inputmode="numeric" autocomplete="cc-number" placeholder="4242 4242 4242 4242"></div>
            <div class="row"><div class="field" style="margin:0"><label for="c2">Vence (MM/AA)</label><input id="c2" name="exp" autocomplete="cc-exp" placeholder="12/30"></div><div class="field" style="margin:0"><label for="c3">CVV</label><input id="c3" name="cvv" inputmode="numeric" autocomplete="cc-csc" placeholder="123"></div></div>
            ${cfg.mode === 'sandbox' ? `<p class="meta" style="margin:12px 0 0">Para probar: <b>4242 4242 4242 4242</b> aprueba · <b>4000 0000 0000 0002</b> rechaza.</p>` : ''}
          </div>
          <div id="cryptonote" class="sub" hidden>${icon('coin', 18)} Pagarás en <b>USDT por la red TRON (TRC-20)</b>. Te mostramos el monto exacto y la dirección en el siguiente paso; tendrás 30 minutos para enviarlo.</div>
          <div id="err"></div>
          <button class="btn lg block" id="go">${icon('lock', 18)} Reservar y continuar · ${money(total)}</button>
          <p class="fine">Aún no se te cobra: en el siguiente paso ves las instrucciones de pago.</p>
        </div>
      </form>
      <aside class="card sticky" style="padding:22px">
        <div class="mini"><div class="th">${routeArt(from, to)}</div><div><h3>${routeLabel(from, to)}</h3><span class="meta">${esc(veh(o.vehicle).name)} · ${dur(o.duration_min)}</span></div></div>
        <div class="summary">
          <div><span>Ida</span><span>${esc(fmtDate(date))}</span></div>
          ${rt ? `<div><span>Regreso</span><span>${esc(fmtDate(rdate))}</span></div>` : ''}
          <div><span>Pasajeros</span><span>${pax}</span></div>
          <div><span>${esc(veh(o.vehicle).name)} × ${rt ? '2 sentidos' : '1 sentido'}</span><span>${money(total)}</span></div>
          ${cur !== 'MXN' ? `<div><span>Precio en pesos</span><span>${mxn(total)}</span></div><div><span>Cargo por conversión (${feeTxt()})</span><span>incluido</span></div>` : ''}
          <div class="total"><span>Total a pagar</span><span>${money(total)}</span></div>
        </div>
        <p class="meta" style="margin:14px 0 0">Operado por ${cleanName(o.provider_name)}. Precio por vehículo.</p>
      </aside>
    </div>`);
  const f = $('#ck');
  const sync = () => { const m = f.method.value; $('#cardbox').hidden = m !== 'card'; $('#cryptonote').hidden = m !== 'crypto'; };
  f.onchange = sync; sync();
  f.onsubmit = async (e) => {
    e.preventDefault(); $('#err').innerHTML = ''; $('#go').disabled = true;
    const v = Object.fromEntries(new FormData(f));
    let code; const email = v.email.trim().toLowerCase();
    try {
      let cardToken;
      if (v.method === 'card') cardToken = await getCardToken(v);
      ({ code } = await api('/bookings', { method: 'POST', body: {
        routeId: Number(routeId), from, to, date, time: v.time, passengers: pax, currency: cur, roundTrip: rt, returnDate: rt ? rdate : undefined, returnTime: rt ? v.rtime : undefined,
        flight: v.flight || '', pickupNote: v.pickup || '', dropoffNote: v.dropoff || '', name: v.name, email: v.email, phone: v.phone } }));
      await api(`/bookings/${code}/pay`, { method: 'POST', body: { method: v.method, cardToken, email } });
    } catch (err) {
      if (code) { location.hash = `#/reserva/${code}?email=${encodeURIComponent(email)}&err=${encodeURIComponent(err.message)}`; return; }
      $('#err').innerHTML = `<div class="error">${esc(err.message)}</div>`; $('#go').disabled = false; return;
    }
    location.hash = `#/reserva/${code}?email=${encodeURIComponent(email)}`;
  };
}

// La tarjeta nunca llega a nuestro servidor: en producción se tokeniza en el navegador con Conekta.js.
async function getCardToken(v) {
  const num = (v.cardnum || '').replace(/\D/g, '');
  if (cfg.mode === 'sandbox') {
    if (num === '4242424242424242') return 'tok_sandbox_ok';
    if (num === '4000000000000002') return 'tok_sandbox_declined';
    throw new Error('En pruebas usa 4242 4242 4242 4242 (aprueba) o 4000 0000 0000 0002 (rechaza)');
  }
  throw new Error('Falta integrar Conekta.js para tokenizar tarjetas en producción (ver README)');
}

const methodName = (id) => cfg.methods.find((m) => m.id === id)?.name || id;
const cfgSandbox = () => cfg.mode === 'sandbox';

let lastKey = '';
async function pageBooking(code, params, poll = false) {
  clearTimeout(pollTimer);
  const email = params.get('email') || '';
  let b;
  try { b = await api(`/bookings/${encodeURIComponent(code)}?email=${encodeURIComponent(email)}`); } catch (e) { return fail(e); }
  const pending = b.payments.find((p) => p.status === 'pending');
  const key = `${b.code}:${b.status}:${pending?.id ?? ''}`;
  // Sondeo en segundo plano: si nada cambió no se vuelve a pintar (evita saltos de scroll).
  if (poll && key === lastKey) { pollTimer = setTimeout(() => pageBooking(code, params, true), 6000); return; }
  lastKey = key;
  const err = params.get('err');
  const when = `${esc(fmtShort(b.date))} · ${esc(b.time)}`;
  const sum = `<aside class="card sticky" style="padding:22px"><div class="mini"><div class="th">${routeArt(b.from, b.to)}</div><div><h3>${routeLabel(b.from, b.to)}</h3><span class="meta">${esc(veh(b.route.vehicle).name)}</span></div></div><div class="summary">
    <div><span>Reserva</span><span>${esc(b.code)}</span></div><div><span>Ida</span><span>${when}</span></div>${b.round_trip ? `<div><span>Regreso</span><span>${esc(fmtShort(b.return_date))} · ${esc(b.return_time)}</span></div>` : ''}<div><span>Pasajeros</span><span>${b.passengers}</span></div>
    ${b.currency !== 'MXN' ? `<div><span>Precio en pesos</span><span>${mxn(b.total_cents)}</span></div><div><span>Cargo por conversión (${(b.fx_fee_bps / 100).toString().replace('.', ',')} %)</span><span>incluido</span></div>` : ''}<div class="total"><span>Total</span><span>${bmoney(b)}</span></div></div></aside>`;

  if (b.status === 'paid') {
    const paid = b.payments.find((p) => p.status === 'paid');
    return view(`${progress(4)}<div class="ticket"><div class="top">${routeArt(b.from, b.to)}<span class="okb">${icon('check', 38)}</span></div>
      <div class="mid"><h2>¡Todo listo, ${esc(b.customer_name.split(' ')[0])}!</h2><p style="color:var(--muted);margin:0">Tu traslado está confirmado. Guarda este código:</p><div class="codebox">${esc(b.code)}</div>
      <p class="meta" style="margin:10px 0 0">Puedes consultarlo en «Mi reserva» con <b>${esc(b.customer_email)}</b>.</p></div>
      <div class="perf"></div>
      <div class="bot"><div><small>Ruta</small><b>${routeLabel(b.from, b.to)}</b></div><div><small>Ida</small><b>${esc(fmtShort(b.date))}, ${esc(b.time)}</b></div>${b.round_trip ? `<div><small>Regreso</small><b>${esc(fmtShort(b.return_date))}, ${esc(b.return_time)}</b></div>` : ''}<div><small>Pasajeros</small><b>${b.passengers}</b></div><div><small>Vehículo</small><b>${esc(veh(b.route.vehicle).name)}</b></div>${b.flight ? `<div><small>Vuelo</small><b>${esc(b.flight)}</b></div>` : ''}<div><small>Pagado</small><b>${bmoney(b)}</b><span class="meta" style="display:block">${esc(methodName(paid?.method))}</span></div></div></div>
      <p style="text-align:center"><a class="btn ghost" href="#/">Reservar otro traslado</a></p>`);
  }
  if (b.status === 'expired' || b.status === 'cancelled') {
    return view(`<div class="card" style="max-width:560px;margin:24px auto;text-align:center"><h2>Esta reserva ${b.status === 'expired' ? 'expiró' : 'fue cancelada'}</h2><p style="color:var(--muted)">El vehículo se liberó. Puedes volver a reservar cuando quieras.</p><a class="btn" href="#/traslados?from=${esc(b.from)}&to=${esc(b.to)}&pax=${b.passengers}">Buscar de nuevo</a></div>`);
  }
  view(`<h1 style="font-size:clamp(1.9rem,4vw,2.6rem)">Completa tu pago</h1>${progress(2)}<div class="two co"><div>
    ${err ? `<div class="error">${esc(err)}</div>` : ''}
    ${pending ? payInstructions(pending, b) : repay(b)}</div>${sum}</div>`);
  bindPending(b, email);
  if (pending) pollTimer = setTimeout(() => pageBooking(code, params, true), 6000);
}

function payInstructions(p, b) {
  const d = p.details, exp = p.expires_at ? `<p class="meta" style="margin:12px 0 0">Vigente hasta ${esc(fmtTime(p.expires_at))}</p>` : '';
  const copy = (v) => `<div class="copy"><code>${esc(v)}</code><button type="button" class="btn small ghost" data-copy="${esc(v)}">Copiar</button></div>`;
  let body = '', head = '';
  if (p.method === 'spei') { head = 'Haz una transferencia SPEI desde la app de tu banco con estos datos:'; body = `<span class="lbl">CLABE</span>${copy(d.clabe)}<span class="lbl">Monto exacto</span>${copy((d.amount_cents / 100).toFixed(2))}<span class="lbl">Concepto / referencia</span>${copy(d.reference || b.code)}<span class="lbl">Banco · Beneficiario</span><p style="margin:4px 0 0">${esc(d.bank)} · ${esc(d.beneficiary)}</p>`; }
  if (p.method === 'oxxo') { head = 'Presenta esta referencia en cualquier OXXO y paga en efectivo:'; body = `<span class="lbl">Referencia</span>${copy(d.reference)}<span class="lbl">Monto</span><p style="margin:4px 0 0"><b>${money(d.amount_cents)}</b> <span class="meta">(el OXXO puede cobrar una comisión)</span></p>`; }
  if (p.method === 'crypto') { head = `Envía exactamente este monto en <b>${esc(d.asset)}</b> por la red <b>${esc(d.network)}</b>:`; body = `<span class="lbl">Monto</span>${copy(d.amount)}<span class="lbl">Dirección</span>${copy(d.address)}<p class="meta" style="margin:10px 0 0">Equivale a ${bmoney(b)} (1 ${esc(d.asset)} ≈ ${d.rate_mxn} MXN). Enviar por otra red o un monto distinto puede perder los fondos.</p>`; }
  const sim = cfgSandbox() ? `<button class="btn sun" id="sim">Simular pago recibido (solo ${cfg.demo ? 'demostración' : 'pruebas'})</button>` : '';
  return `<div class="card"><span class="tag warn">Esperando pago · ${esc(methodName(p.method))}</span><p style="margin:14px 0 0">${head}</p><div class="pay-box">${body}${exp}</div>
    <div class="waiting"><i></i>Esta página se actualiza sola en cuanto recibamos tu pago.</div>${sim}</div>`;
}

function repay(b) {
  return `<div class="card"><h3>Elige cómo pagar</h3><div class="methods">${cfg.methods.filter((m) => m.id !== 'card' && curOk(b.currency, m.id)).map((m, i) => `
    <label class="method"><input type="radio" name="rm" value="${m.id}" ${i === 0 ? 'checked' : ''}><span class="bub">${icon(METHOD_ICON[m.id], 24)}</span><span><b>${esc(m.name)}</b><span class="n">${esc(m.note)}</span></span><span class="dot"></span></label>`).join('')}</div>
    <button class="btn lg block" id="repay">Generar instrucciones de pago</button><div id="err"></div></div>`;
}

function bindPending(b, email) {
  $$('[data-copy]').forEach((btn) => (btn.onclick = () => { try { navigator.clipboard.writeText(btn.dataset.copy).then(() => toast('Copiado')).catch(() => toast('Selecciona el texto y cópialo')); } catch { toast('Selecciona el texto y cópialo'); } }));
  const sim = $('#sim');
  if (sim) sim.onclick = async () => { sim.disabled = true; try { await api(`/sandbox/confirm/${b.code}?email=${encodeURIComponent(email)}`, { method: 'POST', body: {} }); pageBooking(b.code, new URLSearchParams({ email })); } catch (e) { toast(e.message); sim.disabled = false; } };
  const rp = $('#repay');
  if (rp) rp.onclick = async () => { rp.disabled = true; try { await api(`/bookings/${b.code}/pay`, { method: 'POST', body: { method: $('input[name=rm]:checked').value, email } }); pageBooking(b.code, new URLSearchParams({ email })); } catch (e) { $('#err').innerHTML = `<div class="error">${esc(e.message)}</div>`; rp.disabled = false; } };
}

function pageLookup() {
  view(`<form class="panel narrow" id="lf"><h2>Consultar mi reserva</h2><div class="field"><label>Código</label><input name="code" placeholder="RM-XXXXXX" required></div><div class="field"><label>Correo con el que reservaste</label><input name="email" type="email" required></div><button class="btn block">Buscar</button></form>`);
  $('#lf').onsubmit = (e) => { e.preventDefault(); const v = Object.fromEntries(new FormData(e.target)); location.hash = `#/reserva/${v.code.trim().toUpperCase()}?email=${encodeURIComponent(v.email.trim())}`; };
}

// ---------- cuentas ----------
function pageLogin() {
  view(`<form class="panel narrow" id="lg"><h2>Ingresar</h2><div class="field"><label>Correo</label><input name="email" type="email" required autocomplete="email"></div><div class="field"><label>Contraseña</label><input name="password" type="password" required autocomplete="current-password"></div><div id="err"></div><button class="btn block">Entrar</button><p class="meta">¿Eres proveedor y aún no tienes cuenta? <a href="#/proveedores">Regístrate aquí</a>.</p></form>`);
  $('#lg').onsubmit = async (e) => {
    e.preventDefault();
    try { me = await api('/auth/login', { method: 'POST', body: Object.fromEntries(new FormData(e.target)) }); renderChrome(); location.hash = me.role === 'admin' ? '#/admin' : me.role === 'provider' ? '#/panel' : '#/'; }
    catch (err) { $('#err').innerHTML = `<div class="error">${esc(err.message)}</div>`; }
  };
}

function pageProviderSignup() {
  view(`
    <section class="hero"><h1>Llena tus vehículos con reservas pagadas</h1><p>Publica tus rutas y precios. Cobramos al cliente por ti (SPEI, tarjeta, OXXO y cripto) y te depositamos tu parte de cada viaje.</p></section>
    <div class="two">
      <div class="steps" style="grid-template-columns:1fr">
        <div class="panel"><b>Sin costo de alta</b><p>Solo pagas una comisión cuando vendes.</p></div>
        <div class="panel"><b>Cobros garantizados</b><p>El cliente paga antes; tú recibes tu parte por SPEI o USDT.</p></div>
        <div class="panel"><b>Revisión rápida</b><p>Validamos tu negocio y publicamos tus rutas.</p></div>
      </div>
      <form class="panel" id="ps"><h3>Registra tu negocio</h3>
        <div class="field"><label>Nombre del negocio</label><input name="businessName" required></div>
        <div class="field"><label>Tu nombre</label><input name="name" required autocomplete="name"></div>
        <div class="row"><div class="field"><label>Correo</label><input name="email" type="email" required autocomplete="email"></div><div class="field"><label>Teléfono / WhatsApp</label><input name="phone" type="tel" required autocomplete="tel"></div></div>
        <div class="field"><label>Base de operación</label><select name="basePlace">${cfg.places.map((d) => `<option value="${esc(d.id)}">${esc(d.name)}</option>`).join('')}</select></div>
        <div class="field"><label>Cuéntanos de tu flota</label><textarea name="description" rows="3"></textarea></div>
        <div class="field"><label>Contraseña (mín. 8 caracteres)</label><input name="password" type="password" minlength="8" required autocomplete="new-password"></div>
        <div id="err"></div><button class="btn block">Crear cuenta de proveedor</button></form>
    </div>`);
  $('#ps').onsubmit = async (e) => {
    e.preventDefault();
    try { me = await api('/auth/register', { method: 'POST', body: { ...Object.fromEntries(new FormData(e.target)), role: 'provider' } }); renderChrome(); location.hash = '#/panel'; }
    catch (err) { $('#err').innerHTML = `<div class="error">${esc(err.message)}</div>`; }
  };
}

// ---------- panel proveedor ----------
const tabs = (items, cur, base) => `<div class="tabs">${items.map(([id, label]) => `<a href="#/${base}/${id}" class="${cur === id ? 'on' : ''}">${label}</a>`).join('')}</div>`;
const statusTag = (s) => ({ approved: '<span class="tag ok">Aprobado</span>', pending: '<span class="tag warn">En revisión</span>', suspended: '<span class="tag bad">Suspendido</span>', paid: '<span class="tag ok">Pagada</span>', pending_payment: '<span class="tag warn">Por pagar</span>', expired: '<span class="tag">Expirada</span>', cancelled: '<span class="tag bad">Cancelada</span>' }[s] || esc(s));

async function pageProvider(sub = 'resumen', arg) {
  if (!me || me.role !== 'provider') return (location.hash = '#/ingresar');
  const p = await api('/provider/me');
  const nav = tabs([['resumen', 'Resumen'], ['rutas', 'Mis rutas'], ['viajes', 'Viajes'], ['cobros', 'Datos de cobro']], sub, 'panel');
  const banner = p.status !== 'approved' ? `<div class="notice">Tu cuenta está <b>${p.status === 'pending' ? 'en revisión' : 'suspendida'}</b>. ${p.status === 'pending' ? 'Puedes preparar tus rutas; se publicarán cuando la aprobemos.' : ''}</div>` : '';
  const head = `<h1>${esc(p.business_name)}</h1>${banner}${nav}`;

  if (sub === 'resumen') {
    return view(`${head}<div class="stats">
      <div class="stat"><b>${mxn(p.balance.pending)}</b><span>Por depositarte</span></div>
      <div class="stat"><b>${mxn(p.balance.paid)}</b><span>Ya depositado</span></div>
      <div class="stat"><b>${(p.effective_commission_bps / 100).toFixed(1)}%</b><span>Comisión de la plataforma</span></div></div>
      ${!p.payout_account ? `<div class="notice">Agrega tu CLABE o wallet en <a href="#/panel/cobros">Datos de cobro</a> para recibir tus depósitos.</div>` : ''}`);
  }
  if (sub === 'viajes') {
    const rows = await api('/provider/bookings');
    return view(`${head}${rows.length ? `<div class="scroll"><table><tr><th>Fecha y hora</th><th>Ruta</th><th>Pasaj.</th><th>Vuelo</th><th>Recogida → destino</th><th>Cliente</th><th>Tu parte</th><th>Estado</th></tr>${rows.map((r) => `<tr><td><b>${esc(fmtShort(r.date))}</b><br>${esc(r.time)}${r.round_trip ? `<br><span class="meta">Regreso ${esc(fmtShort(r.return_date))} ${esc(r.return_time)}</span>` : ''}</td><td>${routeLabel(r.from_place, r.to_place)}<br><span class="meta">${esc(veh(r.vehicle).name)}</span></td><td>${r.passengers}</td><td>${esc(r.flight || '—')}</td><td>${esc(r.pickup_note || '—')}<br><span class="meta">→ ${esc(r.dropoff_note || '—')}</span></td><td>${esc(r.customer_name)}<br><span class="meta">${esc(r.customer_phone)}</span></td><td>${mxn(r.provider_cents)}</td><td>${statusTag(r.status)}</td></tr>`).join('')}</table></div>` : `<div class="empty">Aún no tienes viajes reservados.</div>`}`);
  }
  if (sub === 'cobros') {
    view(`${head}<form class="panel" id="pf" style="max-width:560px"><h3>¿Dónde te depositamos?</h3>
      <div class="field"><label>Método</label><select name="payout_method"><option value="spei" ${p.payout_method === 'spei' ? 'selected' : ''}>Transferencia SPEI (CLABE)</option><option value="usdt" ${p.payout_method === 'usdt' ? 'selected' : ''}>USDT (TRC-20)</option></select></div>
      <div class="field"><label>CLABE de 18 dígitos o dirección de wallet</label><input name="payout_account" value="${esc(p.payout_account)}"></div>
      <div class="field"><label>Titular de la cuenta</label><input name="payout_holder" value="${esc(p.payout_holder)}"></div>
      <input type="hidden" name="business_name" value="${esc(p.business_name)}"><input type="hidden" name="description" value="${esc(p.description)}"><input type="hidden" name="base_place" value="${esc(p.base_place || '')}">
      <div id="err"></div><button class="btn">Guardar</button></form>`);
    return ($('#pf').onsubmit = async (e) => { e.preventDefault(); try { await api('/provider/me', { method: 'PUT', body: Object.fromEntries(new FormData(e.target)) }); toast('Guardado'); } catch (er) { $('#err').innerHTML = `<div class="error">${esc(er.message)}</div>`; } });
  }
  if (sub === 'rutas') {
    const list = await api('/provider/routes');
    if (arg) return routeForm(head, list.find((l) => String(l.id) === arg));
    return view(`${head}<p><a class="btn" href="#/panel/rutas/nueva">+ Nueva ruta</a></p>${list.length ? `<div class="scroll"><table><tr><th>Ruta (ambos sentidos)</th><th>Vehículo</th><th>Precio por sentido</th><th>Duración</th><th>Unidades/día</th><th>Estado</th><th></th></tr>${list.map((l) => `<tr><td>${routeLabel(l.origin, l.destination)}</td><td>${esc(veh(l.vehicle).name)}</td><td>${mxn(l.price_cents)}</td><td>${dur(l.duration_min)}</td><td>${l.units_per_day}</td><td>${l.status === 'active' ? '<span class="tag ok">Activa</span>' : '<span class="tag">Pausada</span>'}</td><td><a href="#/panel/rutas/${l.id}">Editar</a></td></tr>`).join('')}</table></div>` : `<div class="empty">Todavía no has publicado rutas.</div>`}`);
  }
}

function routeForm(head, r) {
  const x = r || { origin: 'cun', destination: 'playa', vehicle: 'sedan', price_cents: 100000, duration_min: 60, units_per_day: 3, includes: '', status: 'active' };
  const opts = (sel) => cfg.places.map((p) => `<option value="${esc(p.id)}" ${p.id === sel ? 'selected' : ''}>${esc(p.name)}</option>`).join('');
  view(`${head}<form class="panel" id="lf" style="max-width:700px"><h3>${r ? 'Editar' : 'Nueva'} ruta</h3>
    <div class="row"><div class="field"><label>Origen</label><select name="origin">${opts(x.origin)}</select></div><div class="field"><label>Destino</label><select name="destination">${opts(x.destination)}</select></div></div>
    <p class="meta" style="margin-top:-6px">La ruta funciona en ambos sentidos con el mismo precio.</p>
    <div class="row"><div class="field"><label>Vehículo</label><select name="vehicle">${cfg.vehicles.map((v) => `<option value="${esc(v.id)}" ${v.id === x.vehicle ? 'selected' : ''}>${esc(v.name)} (hasta ${v.maxPax} pasajeros)</option>`).join('')}</select></div>
    <div class="field"><label>Precio por vehículo, un sentido (MXN)</label><input name="price_mxn" type="number" min="50" step="1" required value="${x.price_cents / 100}"></div></div>
    <div class="row"><div class="field"><label>Duración aproximada (minutos)</label><input name="duration_min" type="number" min="5" required value="${x.duration_min}"></div>
    <div class="field"><label>Unidades disponibles por día</label><input name="units_per_day" type="number" min="1" required value="${x.units_per_day}"></div></div>
    <div class="field"><label>¿Qué incluye? (separado por comas)</label><input name="includes" value="${esc(x.includes)}" placeholder="Seguimiento de vuelo, agua, espera de 60 min"></div>
    <div class="field"><label>Estado</label><select name="status"><option value="active" ${x.status === 'active' ? 'selected' : ''}>Activa</option><option value="paused" ${x.status === 'paused' ? 'selected' : ''}>Pausada</option></select></div>
    <div id="err"></div><button class="btn">Guardar</button> <a class="btn ghost" href="#/panel/rutas">Cancelar</a></form>`);
  $('#lf').onsubmit = async (e) => {
    e.preventDefault();
    try { await api(r ? `/provider/routes/${r.id}` : '/provider/routes', { method: r ? 'PUT' : 'POST', body: Object.fromEntries(new FormData(e.target)) }); toast('Guardado'); location.hash = '#/panel/rutas'; }
    catch (er) { $('#err').innerHTML = `<div class="error">${esc(er.message)}</div>`; }
  };
}

// ---------- admin ----------
async function pageAdmin(sub = 'resumen') {
  if (!me || me.role !== 'admin') return (location.hash = '#/ingresar');
  const nav = tabs([['resumen', 'Resumen'], ['proveedores', 'Proveedores'], ['pagos', 'Depósitos a proveedores'], ['reservas', 'Reservas']], sub, 'admin');
  const head = `<h1>Administración</h1>${nav}`;
  if (sub === 'resumen') {
    const s = await api('/admin/summary');
    return view(`${head}<div class="stats"><div class="stat"><b>${mxn(s.gmv_cents)}</b><span>Ventas totales (GMV)</span></div><div class="stat"><b>${mxn(s.commission_cents)}</b><span>Comisiones ganadas</span></div><div class="stat"><b>${s.bookings_paid}</b><span>Reservas pagadas</span></div><div class="stat"><b>${mxn(s.pending_payouts_cents)}</b><span>Por depositar a proveedores</span></div><div class="stat"><b>${s.providers_pending}</b><span>Proveedores por aprobar</span></div><div class="stat"><b>${(s.default_commission_bps / 100).toFixed(1)}%</b><span>Comisión por defecto</span></div></div>`);
  }
  if (sub === 'proveedores') {
    const rows = await api('/admin/providers');
    view(`${head}<div class="scroll"><table><tr><th>Negocio</th><th>Contacto</th><th>Rutas</th><th>Cobro</th><th>Comisión (pb)</th><th>Estado</th><th></th></tr>${rows.map((p) => `<tr data-id="${p.id}"><td><b>${esc(p.business_name)}</b><br><span class="meta">${esc(place(p.base_place).short)}</span></td><td>${esc(p.name)}<br>${esc(p.email)}<br>${esc(p.phone || '')}</td><td>${p.routes}</td><td>${p.payout_account ? esc(p.payout_method.toUpperCase()) + '<br><span class="meta">' + esc(p.payout_account) + '</span>' : '<span class="meta">Sin datos</span>'}</td>
      <td><input style="width:90px" type="number" min="0" max="5000" placeholder="defecto" value="${p.commission_bps ?? ''}" data-f="bps"></td>
      <td>${statusTag(p.status)}</td><td><select data-f="st"><option value="approved" ${p.status === 'approved' ? 'selected' : ''}>Aprobar</option><option value="pending" ${p.status === 'pending' ? 'selected' : ''}>En revisión</option><option value="suspended" ${p.status === 'suspended' ? 'selected' : ''}>Suspender</option></select> <button class="btn small" data-save>Guardar</button></td></tr>`).join('')}</table></div>`);
    $$('[data-save]').forEach((b) => (b.onclick = async () => {
      const tr = b.closest('tr');
      try { await api(`/admin/providers/${tr.dataset.id}`, { method: 'POST', body: { status: $('[data-f=st]', tr).value, commission_bps: $('[data-f=bps]', tr).value } }); toast('Guardado'); pageAdmin('proveedores'); } catch (e) { toast(e.message); }
    }));
  }
  if (sub === 'pagos') {
    const rows = await api('/admin/payouts');
    view(`${head}${rows.length ? `<div class="scroll"><table><tr><th>Reserva</th><th>Proveedor</th><th>Monto</th><th>Destino del depósito</th><th>Estado</th><th></th></tr>${rows.map((r) => `<tr data-id="${r.id}"><td>${esc(r.code)}</td><td>${esc(r.business_name)}</td><td>${mxn(r.amount_cents)}</td><td>${r.payout_account ? esc((r.payout_method || '').toUpperCase()) + ' · ' + esc(r.payout_account) + '<br><span class="meta">' + esc(r.payout_holder) + '</span>' : '<span class="tag warn">Falta cuenta</span>'}</td><td>${r.status === 'paid' ? '<span class="tag ok">Depositado</span>' : '<span class="tag warn">Pendiente</span>'}</td><td>${r.status === 'pending' ? `<input placeholder="Folio / clave de rastreo" data-f="ref" style="width:170px"> <button class="btn small" data-paid>Marcar depositado</button>` : esc(r.reference || '')}</td></tr>`).join('')}</table></div>` : `<div class="empty panel">Aún no hay depósitos pendientes.</div>`}`);
    $$('[data-paid]').forEach((b) => (b.onclick = async () => { const tr = b.closest('tr'); try { await api(`/admin/payouts/${tr.dataset.id}/paid`, { method: 'POST', body: { reference: $('[data-f=ref]', tr).value } }); pageAdmin('pagos'); } catch (e) { toast(e.message); } }));
  }
  if (sub === 'reservas') {
    const rows = await api('/admin/bookings');
    view(`${head}<div class="scroll"><table><tr><th>Código</th><th>Fecha y hora</th><th>Ruta</th><th>Cliente</th><th>Total</th><th>Comisión</th><th>Estado</th></tr>${rows.map((r) => `<tr><td>${esc(r.code)}</td><td>${esc(fmtShort(r.date))} ${esc(r.time)}</td><td>${routeLabel(r.from_place, r.to_place)}${r.round_trip ? ' ↔' : ''}<br><span class="meta">${esc(veh(r.vehicle).name)} · ${esc(r.business_name)}</span></td><td>${esc(r.customer_name)}<br><span class="meta">${esc(r.customer_email)}</span></td><td>${mxn(r.total_cents)}</td><td>${mxn(r.commission_cents)}</td><td>${statusTag(r.status)}</td></tr>`).join('')}</table></div>`);
  }
}

// ---------- router ----------
async function route() {
  clearTimeout(pollTimer);
  const raw = location.hash.slice(1) || '/';
  const [pathPart, query = ''] = raw.split('?');
  const parts = pathPart.split('/').filter(Boolean).map(decodeURIComponent);
  const params = new URLSearchParams(query);
  try {
    switch (parts[0]) {
      case undefined: return await pageHome();
      case 'traslados': return await pageResults(params);
      case 'reservar': return await pageCheckout(parts[1], params);
      case 'reserva': return await pageBooking(parts[1], params);
      case 'consultar': return pageLookup();
      case 'ingresar': return pageLogin();
      case 'proveedores': return pageProviderSignup();
      case 'panel': return await pageProvider(parts[1], parts[2]);
      case 'admin': return await pageAdmin(parts[1]);
      default: return fail(new Error('Página no encontrada'));
    }
  } catch (e) { fail(e); }
}

(async function init() {
  [cfg, me] = await Promise.all([api('/config'), api('/me')]);
  renderChrome();
  window.addEventListener('hashchange', route);
  route();
})();
