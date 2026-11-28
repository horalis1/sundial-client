const $ = (id) => document.getElementById(id);
if (document.documentElement.classList.contains('acrylic-doc')) document.body.classList.add('acrylic');

let snap = null;
let view = 'main';
let ask = { kind: 'screen', appKey: null, appName: null };
const askAmount = segmented($('ask-amt'), 30);
const pinAmount = segmented($('pin-amt'), 30);

function go(v) {
  view = v;
  for (const id of ['main', 'ask', 'parent']) $(`v-${id}`).classList.toggle('hidden', id !== v);
  $('ask-err').textContent = '';
  $('pin-err').textContent = '';
  if (v === 'parent') setTimeout(() => $('pin').focus(), 50);
  render();
}
document.querySelectorAll('[data-back]').forEach((b) => b.addEventListener('click', () => go('main')));

function renderMain() {
  const st = snap.status;
  const child = snap.child || { name: '', color: '#0f6cbd' };
  $('avatar').style.setProperty('--c', child.color);
  $('avatar').textContent = (child.name || '?').charAt(0).toUpperCase();
  $('name').textContent = child.name ? `${child.name}'s screen time` : 'Screen time';
  $('device').textContent = snap.device?.name || '';

  let label = '';
  let sub = '';
  let frac = 0;
  let color = 'var(--accent)';
  if (!st || !st.enabled) {
    label = 'No limits';
    sub = 'right now';
  } else if (st.overridden) {
    label = 'Unlocked';
    sub = `by a parent until ${fmtClock(st.overrideUntil)}`;
    frac = 1;
    color = '#6ccb5f';
  } else if (st.locked) {
    label = "Time's up";
    sub = 'for now';
    frac = 1;
    color = '#c42b1c';
  } else if (st.remainingSec == null) {
    label = 'No limit';
    sub = 'today';
  } else {
    label = fmtDuration(st.remainingSec / 60);
    sub = 'left today';
    const total = st.limitMin != null ? st.limitMin * 60 : st.remainingSec + st.usedSec;
    frac = total > 0 ? st.remainingSec / total : 0;
    if (st.remainingSec <= 15 * 60) color = '#e9a100';
  }
  $('ring').innerHTML = `${ringSvg(frac, 168, 12, color)}<div class="label"><b>${esc(label)}</b><span>${esc(sub)}</span></div>`;
  $('hours').textContent = st ? `Allowed: ${rangesText(snap.todayRanges)}` : '';
  const used = st ? fmtDuration(st.usedSec / 60) : '0 min';
  $('badges').innerHTML = st && st.limitMin != null && !st.locked
    ? `<span class="pill">${ic('clock')} ${esc(used)} used of ${esc(fmtDuration(st.limitMin))}</span>`
    : `<span class="pill">${ic('clock')} ${esc(used)} used today</span>`;

  const pending = (snap.requests || []).filter((r) => r.status === 'pending');
  const recent = (snap.requests || []).find((r) => r.status !== 'pending' && Date.now() - (r.resolvedAt || 0) < 30 * 60000);
  let html = '';
  if (pending.length) {
    html += pending.map((r) => `<div class="req"><div class="spinner"></div><div><b>Waiting for a parent</b>
      <div class="muted small">${minutesLabel(r.minutes)} ${r.kind === 'app' ? `on ${esc(r.appName || r.appKey)}` : 'of screen time'} · asked at ${fmtClock(r.createdAt)}</div></div></div>`).join('');
  } else if (recent) {
    html += `<div class="req">${ic(recent.status === 'approved' ? 'check' : 'close', 'md')}<div><b>${recent.status === 'approved' ? `You got ${fmtDuration(recent.grantedMin)} more` : 'Your last request was declined'}</b>
      <div class="muted small">${recent.kind === 'app' ? esc(recent.appName || recent.appKey) : 'Screen time'} · ${fmtClock(recent.createdAt)}</div></div></div>`;
  }
  html += `<button class="btn ${pending.length ? '' : 'primary'} block" id="ask-open">${ic('hand')} Ask for more time</button>`;
  $('req-box').innerHTML = html;
  $('ask-open').addEventListener('click', () => {
    ask = { kind: 'screen', appKey: null, appName: null };
    go('ask');
  });

  const apps = snap.topApps || [];
  $('apps-box').classList.toggle('hidden', !apps.length);
  $('apps').innerHTML = apps.map((a) => {
    let meta = `${fmtDuration(a.minutes)}`;
    if (a.status?.blocked) meta += a.status.reason === 'blocked' ? ' · Blocked' : ' · Out of time';
    else if (a.status?.remainingSec != null) meta += ` · ${fmtDuration(a.status.remainingSec / 60)} left`;
    return `<div class="app">${ic('apps', 'md')}<span class="grow">${esc(a.name)}</span><span class="meta">${esc(meta)}</span></div>`;
  }).join('');

  $('conn').innerHTML = snap.online
    ? '<span class="dot"></span> Connected'
    : `<span class="dot off"></span> Offline · limits still apply`;
  $('pin-relock').classList.toggle('hidden', !st?.overridden);
}

function renderAsk() {
  if (ask.kind === 'app') {
    $('ask-title').textContent = `More time for ${ask.appName || ask.appKey}`;
    $('ask-desc').textContent = `Ask your parent for more time on ${ask.appName || ask.appKey} today.`;
  } else {
    $('ask-title').textContent = 'Ask for more time';
    $('ask-desc').textContent = 'Your parent gets your request right away and can say yes from anywhere.';
  }
}

function render() {
  if (!snap) return;
  if (view === 'main') renderMain();
  if (view === 'ask') renderAsk();
}

$('ask-send').addEventListener('click', async () => {
  $('ask-send').disabled = true;
  $('ask-err').textContent = '';
  const r = await sundial.request({ kind: ask.kind, appKey: ask.appKey, minutes: askAmount(), message: $('ask-msg').value.trim() });
  $('ask-send').disabled = false;
  if (!r.ok) {
    $('ask-err').textContent = r.error;
    return;
  }
  $('ask-msg').value = '';
  snap = await sundial.state();
  go('main');
});

async function pinDo(action) {
  $('pin-err').textContent = '';
  const r = await sundial.pin({ pin: $('pin').value, action, minutes: pinAmount() });
  if (!r.ok) {
    $('pin-err').textContent = r.error;
    return;
  }
  $('pin').value = '';
  snap = await sundial.state();
  go('main');
}
$('pin-unlock').addEventListener('click', () => pinDo('unlock'));
$('pin-relock').addEventListener('click', () => pinDo('relock'));
$('pin-unpair').addEventListener('click', () => pinDo('unpair'));
$('pin').addEventListener('keydown', (e) => e.key === 'Enter' && pinDo('unlock'));
$('parent-btn').addEventListener('click', () => go('parent'));

window.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') {
    if (view !== 'main') go('main');
    else sundial.hideFlyout();
  }
});

sundial.on('state', (s) => {
  snap = s;
  render();
});
sundial.on('flyout:ask', (preset) => {
  if (preset && preset.kind) {
    ask = { kind: preset.kind, appKey: preset.appKey || null, appName: preset.appName || null };
    go('ask');
  } else go('main');
});
sundial.state().then((s) => {
  snap = s;
  render();
});
