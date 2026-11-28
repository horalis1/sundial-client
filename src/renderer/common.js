const ICONS = '../vendor/icons';

function ic(name, cls = '') {
  return `<span class="ic ${cls}" style="--icon:url(${ICONS}/${name}.svg)"></span>`;
}

function esc(s) {
  return String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
}

function fmtDuration(minutes) {
  const t = Math.max(0, Math.round(minutes));
  const h = Math.floor(t / 60);
  const m = t % 60;
  if (h && m) return `${h} hr ${m} min`;
  if (h) return `${h} hr`;
  return `${m} min`;
}

function fmtClock(ms) {
  return new Date(ms).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
}

function fmtHM(hm) {
  const [h, m] = hm.split(':').map(Number);
  if (h === 24) return '12:00 AM';
  const ampm = h < 12 ? 'AM' : 'PM';
  return `${h % 12 === 0 ? 12 : h % 12}:${String(m).padStart(2, '0')} ${ampm}`;
}

function rangesText(ranges) {
  if (!ranges.length) return 'No allowed hours today';
  if (ranges.length === 1 && ranges[0][0] === '00:00' && ranges[0][1] === '24:00') return 'Any time today';
  return ranges.map(([a, b]) => `${fmtHM(a)} – ${fmtHM(b)}`).join(', ');
}

function minutesLabel(m) {
  return m >= 60 ? `${m / 60} hr` : `${m} min`;
}

function ringSvg(frac, size, stroke, color) {
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const f = Math.max(0, Math.min(1, frac));
  return `<svg width="${size}" height="${size}" viewBox="0 0 ${size} ${size}" style="transform:rotate(-90deg)">
    <circle cx="${size / 2}" cy="${size / 2}" r="${r}" fill="none" stroke="var(--ring-track)" stroke-width="${stroke}"/>
    <circle cx="${size / 2}" cy="${size / 2}" r="${r}" fill="none" stroke="${color}" stroke-width="${stroke}" stroke-linecap="round"
      stroke-dasharray="${c}" stroke-dashoffset="${c * (1 - f)}" ${f <= 0 ? 'opacity="0"' : ''}/></svg>`;
}

function segmented(el, initial, onChange) {
  let value = initial;
  const paint = () => el.querySelectorAll('button').forEach((b) => b.classList.toggle('on', b.dataset.v === String(value)));
  el.addEventListener('click', (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    value = Number.isNaN(Number(b.dataset.v)) ? b.dataset.v : Number(b.dataset.v);
    paint();
    onChange?.(value);
  });
  paint();
  return () => value;
}

if (new URLSearchParams(location.search).get('acrylic') === '1') document.documentElement.classList.add('acrylic-doc');
