const $ = (id) => document.getElementById(id);
const primary = new URLSearchParams(location.search).get('primary') === '1';
if (!primary) document.body.classList.add('secondary-only');

let snap = null;
let mode = 'idle';
let sending = false;
let leftOff = null;
const askAmount = segmented($('ask-amt'), 30);
const pinAmount = segmented($('pin-amt'), 30);
const darkQuery = matchMedia('(prefers-color-scheme: dark)');

const TITLES = {
  limit: 'Time’s up.',
  schedule: 'Not right now.',
  noaccess: 'No screen time today.',
};
const VIEWER_NOTES = {
  limit: 'Time’s up · you can use it again when a parent adds time',
  schedule: 'It’s not screen time right now',
  noaccess: 'There’s no screen time today',
};

function latestScreenRequest() {
  return (snap?.requests || []).find((r) => r.kind === 'screen');
}

function applyAppearance() {
  const look = snap?.appearance || {};
  const dark = look.theme === 'dark' || (look.theme !== 'light' && darkQuery.matches);
  document.documentElement.classList.toggle('dark', dark);
  if (look.lockColor) document.documentElement.style.setProperty('--lock', look.lockColor);
}

function show(m) {
  mode = m;
  render();
  if (m === 'pin') setTimeout(() => $('pin').focus(), 50);
  if (m === 'ask') setTimeout(() => $('ask-msg').focus(), 50);
  if (m === 'code') setTimeout(() => $('code').focus(), 50);
}

function renderLeftOff() {
  const visible = Boolean(leftOff && snap?.appearance?.showLeftOff !== false);
  $('left-off').classList.toggle('hidden', !visible);
  if (!visible) return;
  const when = fmtClock(leftOff.at);
  $('shot-img').src = leftOff.image;
  $('viewer-img').src = leftOff.image;
  $('shot-title').textContent = leftOff.app ? `${leftOff.app} · ${when}` : when;
  $('shot-note').innerHTML = `${leftOff.app ? `${esc(leftOff.app)} is still open behind this screen.` : 'This is your screen from when time ran out.'}<br>Click the picture to see it full size.`;
  $('viewer-when').textContent = `Where you left off · picture from ${when}`;
  $('viewer-title').textContent = leftOff.app || 'Your screen';
}

function render() {
  if (!snap) return;
  applyAppearance();
  const st = snap.status || {};
  const reason = st.reason || 'limit';
  $('title').textContent = TITLES[reason] || TITLES.limit;
  $('title').classList.toggle('long', (TITLES[reason] || '').length > 16);
  $('who').textContent = snap.child ? `${snap.child.name}’s screen time` : 'Screen time';
  $('lead').innerHTML = [snap.reasonText, snap.nextText].filter(Boolean).map(esc).join('<br>');
  $('viewer-note').textContent = VIEWER_NOTES[reason] || VIEWER_NOTES.limit;

  $('time').textContent = snap.clock;
  $('date').textContent = new Date(snap.now).toLocaleDateString([], { weekday: 'long', month: 'long', day: 'numeric' });
  const deviceName = snap.device?.name ? `${esc(snap.device.name)} · ` : '';
  $('conn').innerHTML = `${deviceName}${snap.online ? 'connected' : 'offline'}`;

  const req = latestScreenRequest();
  const pending = req && req.status === 'pending';
  const recentlyDenied = req && req.status === 'denied' && Date.now() - (req.resolvedAt || 0) < 20 * 60000;

  $('ask-btn').textContent = pending ? 'Change request' : 'Ask for more time';
  $('ask-card').classList.toggle('hidden', mode !== 'ask');
  $('pin-card').classList.toggle('hidden', mode !== 'pin');
  $('code-card').classList.toggle('hidden', mode !== 'code');
  $('actions').classList.toggle('hidden', mode !== 'idle');

  const showStatus = mode === 'idle' && (pending || recentlyDenied);
  $('status').classList.toggle('hidden', !showStatus);
  if (showStatus) {
    $('wait-spin').classList.toggle('hidden', !pending);
    if (pending) {
      $('wait-title').textContent = `You asked for ${fmtDuration(req.minutes)} more at ${fmtClock(req.createdAt)}.`;
      $('wait-sub').textContent = 'This screen unlocks by itself if a parent says yes.';
    } else {
      $('wait-title').textContent = 'A parent said no this time.';
      $('wait-sub').textContent = `Your request from ${fmtClock(req.createdAt)} was declined.`;
    }
  }
  renderLeftOff();
}

function openViewer(open) {
  $('viewer').classList.toggle('hidden', !open);
}

$('ask-btn').addEventListener('click', () => show('ask'));
$('pin-btn').addEventListener('click', () => show('pin'));
$('code-btn').addEventListener('click', () => show('code'));
document.querySelectorAll('[data-cancel]').forEach((b) => b.addEventListener('click', () => {
  $('ask-err').textContent = '';
  $('pin-err').textContent = '';
  $('code-err').textContent = '';
  show('idle');
}));

async function submitCode() {
  $('code-err').textContent = '';
  $('code-send').disabled = true;
  const r = await sundial.redeemCode($('code').value);
  $('code-send').disabled = false;
  if (!r.ok) {
    $('code-err').textContent = r.error;
    return;
  }
  $('code').value = '';
  show('idle');
}
$('code-send').addEventListener('click', submitCode);
$('code').addEventListener('keydown', (e) => e.key === 'Enter' && submitCode());
$('shot').addEventListener('click', () => openViewer(true));
$('viewer-back').addEventListener('click', () => openViewer(false));

$('ask-send').addEventListener('click', async () => {
  if (sending) return;
  sending = true;
  $('ask-send').disabled = true;
  $('ask-err').textContent = '';
  const r = await sundial.request({ kind: 'screen', minutes: askAmount(), message: $('ask-msg').value.trim() });
  sending = false;
  $('ask-send').disabled = false;
  if (!r.ok) {
    $('ask-err').textContent = r.error;
    return;
  }
  $('ask-msg').value = '';
  snap = await sundial.state();
  show('idle');
});

async function submitPin() {
  $('pin-err').textContent = '';
  const r = await sundial.pin({ pin: $('pin').value, action: 'unlock', minutes: pinAmount() });
  $('pin').value = '';
  if (!r.ok) $('pin-err').textContent = r.error;
}
$('pin-send').addEventListener('click', submitPin);
$('pin').addEventListener('keydown', (e) => e.key === 'Enter' && submitPin());

$('signout').addEventListener('click', () => sundial.signOut());

window.addEventListener('keydown', (e) => {
  if (e.altKey && e.key === 'F4') e.preventDefault();
  if (e.ctrlKey && e.shiftKey && e.key.toLowerCase() === 'q' && snap?.dev) sundial.devUnlock();
  if (e.key === 'Escape') {
    if (!$('viewer').classList.contains('hidden')) openViewer(false);
    else if (mode !== 'idle') show('idle');
  }
});
window.addEventListener('contextmenu', (e) => e.preventDefault());
darkQuery.addEventListener('change', render);

sundial.on('state', (s) => {
  snap = s;
  render();
});
Promise.all([sundial.state(), primary ? sundial.leftOff() : null]).then(([s, picture]) => {
  snap = s;
  leftOff = picture;
  render();
});
setInterval(() => {
  if (snap) {
    snap.now = Date.now();
    render();
  }
}, 15000);
