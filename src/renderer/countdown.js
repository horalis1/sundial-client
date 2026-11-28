const num = document.getElementById('num');
const label = document.getElementById('label');
let endsAt = null;
let shown = null;

function paint() {
  if (endsAt == null) return;
  const seconds = Math.max(0, Math.ceil((endsAt - Date.now()) / 1000));
  if (seconds === shown) return;
  shown = seconds;
  num.textContent = String(seconds);
  label.textContent = seconds === 1 ? 'second left' : 'seconds left';
  num.classList.remove('tick');
  void num.getBoundingClientRect();
  num.classList.add('tick');
}

sundial.on('countdown', (data) => {
  endsAt = data?.endsAt ?? null;
  if (data?.color) document.documentElement.style.setProperty('--lock', data.color);
  paint();
});
setInterval(paint, 100);
