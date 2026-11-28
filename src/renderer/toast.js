if (document.documentElement.classList.contains('acrylic-doc')) document.body.classList.add('acrylic');
const KIND_ICON = { warning: 'hourglass', block: 'block', success: 'check', info: 'info' };

document.getElementById('close').addEventListener('click', () => sundial.toastClose());

sundial.on('toast', (t) => {
  const kind = KIND_ICON[t.kind] ? t.kind : 'info';
  const el = document.getElementById('kind');
  el.className = `kind ${kind}`;
  el.innerHTML = ic(KIND_ICON[kind], 'md');
  document.getElementById('title').textContent = t.title || '';
  document.getElementById('text').textContent = t.body || '';
  const actions = document.getElementById('actions');
  actions.innerHTML = (t.actions || []).map((a) => `<button class="btn" data-id="${esc(a.id)}">${esc(a.label)}</button>`).join('');
  actions.classList.toggle('hidden', !(t.actions || []).length);
  actions.querySelectorAll('button').forEach((b) => b.addEventListener('click', () => sundial.toastAction(b.dataset.id)));
  const box = document.getElementById('toast');
  box.style.animation = 'none';
  void box.offsetHeight;
  box.style.animation = '';
  requestAnimationFrame(() => sundial.toastHeight(box.getBoundingClientRect().height));
});
