if (document.documentElement.classList.contains('acrylic-doc')) document.body.classList.add('acrylic');

const COUNTDOWN_MS = 10000;
const RING_SIZE = 48;
const RING_STROKE = 4;
const num = document.getElementById('num');
const title = document.getElementById('title');
const ring = document.getElementById('ring');
let endsAt = null;
let shown = null;

function paint() {
  if (endsAt != null) {
    const left = Math.max(0, endsAt - Date.now());
    ring.innerHTML = ringSvg(left / COUNTDOWN_MS, RING_SIZE, RING_STROKE, 'var(--lock)');
    const seconds = Math.ceil(left / 1000);
    if (seconds !== shown) {
      shown = seconds;
      num.textContent = String(seconds);
      title.textContent = `Screen time ends in ${seconds} second${seconds === 1 ? '' : 's'}`;
    }
  }
  requestAnimationFrame(paint);
}

const card = document.querySelector('.card');
const reportHeight = () => sundial.countdownHeight(Math.ceil(card.getBoundingClientRect().height));
new ResizeObserver(reportHeight).observe(card);

sundial.on('countdown', (data) => {
  endsAt = data?.endsAt ?? null;
  reportHeight();
  if (data?.color) document.documentElement.style.setProperty('--lock', data.color);
});
requestAnimationFrame(paint);
