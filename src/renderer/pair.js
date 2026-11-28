const $ = (id) => document.getElementById(id);

sundial.pairDefaults().then((d) => {
  $('server').value = d.server || '';
  $('name').value = d.name || '';
  if (d.reason) {
    $('reason').classList.remove('hidden');
    $('reason-text').textContent = d.reason;
  }
  ($('server').value ? $('code') : $('server')).focus();
});

$('code').addEventListener('input', () => {
  const digits = $('code').value.replace(/\D/g, '').slice(0, 6);
  $('code').value = digits;
});

async function pair() {
  $('err').textContent = '';
  const code = $('code').value.replace(/\D/g, '');
  if (code.length !== 6) {
    $('err').textContent = 'Enter the 6-digit code from the Sundial website.';
    return;
  }
  const btn = $('pair');
  btn.disabled = true;
  btn.textContent = 'Pairing… (this can take up to a minute)';
  const r = await sundial.pair({ server: $('server').value, code, name: $('name').value.trim() || 'Windows PC' });
  btn.disabled = false;
  btn.textContent = 'Pair this PC';
  if (!r.ok) {
    $('err').textContent = r.error;
    return;
  }
  $('form-view').classList.add('hidden');
  $('done-view').classList.remove('hidden');
  $('done-text').textContent = `This PC now uses ${r.child.name}'s screen time rules. Sundial runs in the background. Look for its icon in the system tray.`;
}

$('pair').addEventListener('click', pair);
$('code').addEventListener('keydown', (e) => e.key === 'Enter' && pair());
$('finish').addEventListener('click', () => sundial.closeWindow());
