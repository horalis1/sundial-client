const $ = (id) => document.getElementById(id);
const primary = new URLSearchParams(location.search).get('primary') === '1';
if (!primary) document.body.classList.add('secondary-only');

let snap = null;
let mode = 'idle';
let sending = false;
const askAmount = segmented($('ask-amt'), 30);
const pinAmount = segmented($('pin-amt'), 30);

const TITLES = {
  limit: 'Your screen time is up',
  schedule: "It's not screen time right now",
  noaccess: 'No screen time today',
};
const REASON_ICONS = { limit: 'hourglass', schedule: 'clock', noaccess: 'lock' };

function latestScreenRequest() {
  return (snap?.requests || []).find((r) => r.kind === 'screen');
}

function show(m) {
  mode = m;
  render();
  if (m === 'pin') setTimeout(() => $('pin').focus(), 50);
  if (m === 'ask') setTimeout(() => $('ask-msg').focus(), 50);
}

function render() {
  if (!snap) return;
  const st = snap.status || {};
  const reason = st.reason || 'limit';
  $('title').textContent = TITLES[reason] || TITLES.limit;
  $('badge-icon').style.setProperty('--icon', `url(../vendor/icons/${REASON_ICONS[reason] || 'hourglass'}.svg)`);
  $('lead').textContent = [snap.reasonText, snap.nextText].filter(Boolean).join(' ');
  if (snap.child) {
    $('who').innerHTML = `<span class="avatar" style="--c:${esc(snap.child.color)}">${esc(snap.child.name.charAt(0).toUpperCase())}</span>${esc(snap.child.name)}`;
  }

  $('time').textContent = snap.clock;
  $('date').textContent = new Date(snap.now).toLocaleDateString([], { weekday: 'long', month: 'long', day: 'numeric' });
  $('conn').innerHTML = snap.online ? '<span class="dot"></span> Connected' : '<span class="dot off"></span> Offline';

  const req = latestScreenRequest();
  const pending = req && req.status === 'pending';
  const recentlyDenied = req && req.status === 'denied' && Date.now() - (req.resolvedAt || 0) < 20 * 60000;

  $('ask-btn').innerHTML = `${ic('hand', 'md')} ${pending ? 'Change request' : 'Ask for more time'}`;
  $('pin-btn').innerHTML = `${ic('key', 'md')} Parent PIN`;
  $('ask-card').classList.toggle('hidden', mode !== 'ask');
  $('pin-card').classList.toggle('hidden', mode !== 'pin');
  $('actions').classList.toggle('hidden', mode !== 'idle');

  const showWait = mode === 'idle' && (pending || recentlyDenied);
  $('wait-card').classList.toggle('hidden', !showWait);
  if (showWait) {
    $('wait-spin').classList.toggle('hidden', !pending);
    if (pending) {
      $('wait-title').textContent = 'Waiting for a parent…';
      $('wait-sub').textContent = `You asked for ${minutesLabel(req.minutes)} at ${fmtClock(req.createdAt)}. This screen unlocks by itself if they say yes.`;
    } else {
      $('wait-title').textContent = 'A parent said no this time';
      $('wait-sub').textContent = `Your request from ${fmtClock(req.createdAt)} was declined.`;
    }
  }
}

$('ask-btn').addEventListener('click', () => show('ask'));
$('pin-btn').addEventListener('click', () => show('pin'));
document.querySelectorAll('[data-cancel]').forEach((b) => b.addEventListener('click', () => {
  $('ask-err').textContent = '';
  $('pin-err').textContent = '';
  show('idle');
}));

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
  if (e.key === 'Escape' && mode !== 'idle') show('idle');
});
window.addEventListener('contextmenu', (e) => e.preventDefault());

sundial.on('state', (s) => {
  snap = s;
  render();
});
sundial.state().then((s) => {
  snap = s;
  render();
});
setInterval(() => {
  if (snap) {
    snap.now = Date.now();
    render();
  }
}, 15000);
