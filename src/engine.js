import { app, powerMonitor } from 'electron';
import {
  computeStatus, localParts, WARNINGS_MIN, formatDuration, formatClock, lockReasonText, nextAccessText,
  isSystemApp, appKeyFromPath,
} from './vendor/rules.js';
import { verifyPin } from './vendor/pin.js';
import { findUnlockCode } from './vendor/unlock-code.js';
import {
  foregroundApp, runningProcesses, killPids, friendlyName, sessionType,
} from './tracker.js';
import { call, normalizeServer } from './api.js';
import { getState, saveState, resetPairing } from './store.js';

export const DEV = process.argv.includes('--dev');

export function parseDuration(text) {
  const m = /^(?:(\d+)h)?(?:(\d+)m)?(?:(\d+)s?)?$/i.exec(String(text ?? '').trim());
  if (!m || !(m[1] || m[2] || m[3])) return null;
  return Number(m[1] || 0) * 3600 + Number(m[2] || 0) * 60 + Number(m[3] || 0);
}

function devFlag(name) {
  const args = process.argv;
  const withEquals = args.find((a) => a.startsWith(`${name}=`));
  if (withEquals) return withEquals.slice(name.length + 1);
  const i = args.indexOf(name);
  return i >= 0 ? args[i + 1] : null;
}

const TICK_MS = DEV ? 2000 : 5000;
const TIME_SCALE = DEV ? 10 : 1;
const SYNC_MS = DEV ? 10000 : 60000;
const FAST_SYNC_MS = DEV ? 4000 : 10000;
const IDLE_SEC = 5 * 60;
const CLOCK_CHANGE_THRESHOLD_MS = 2 * 60000;
const MAX_SECONDS_PER_TICK = 30;
const OFFLINE_AFTER_MS = 5 * 60000;
const APP_GRACE_MS = DEV ? 10000 : 60000;
const COUNTDOWN_SEC = 10;
const CODE_TRIES_BEFORE_LOCKOUT = 5;
const CODE_LOCKOUT_MS = 5 * 60000;
const MAX_CODE_LOCKOUT_MS = 60 * 60000;
const USED_CODES_KEPT = 200;
const COUNTDOWN_TICK_MS = 1000;
const OWN_KEYS = new Set([appKeyFromPath(process.execPath), 'sundial.exe', 'sundial']);

let ui = null;
let tickTimer = null;
let countdownTimer = null;
let devSecondsLeft = DEV ? parseDuration(devFlag('--time-left')) : null;
let syncTimer = null;
let syncing = false;
let lastStatus = null;
let lastFg = null;
let lastTick = null;
let sleeping = false;
let lastProcScan = 0;
let lastSyncError = null;
const appGrace = new Map();
const toastedAt = new Map();
const newApps = new Map();
const queuedApps = new Set();

const s = () => getState();
const tz = () => s().child?.timezone || undefined;
export const trustedNow = () => new Date(Date.now() + (s().clockCorrectionMs || 0));
const today = () => localParts(trustedNow(), tz()).date;

function emptyUsage(date) {
  return { date, total: 0, apps: {} };
}

function addUsage(date, totalSec, appKey, appSec) {
  const st = s();
  const unsent = (st.unsentUsage[date] ||= { total: 0, apps: {} });
  if (st.usageOnThisPc?.date !== date) st.usageOnThisPc = emptyUsage(date);
  const onThisPc = st.usageOnThisPc;
  unsent.total += totalSec;
  onThisPc.total += totalSec;
  if (appKey) {
    unsent.apps[appKey] = (unsent.apps[appKey] || 0) + appSec;
    onThisPc.apps[appKey] = (onThisPc.apps[appKey] || 0) + appSec;
  }
}

function effectiveUsage(date) {
  const st = s();
  const fromServer = st.usageFromServer?.date === date ? st.usageFromServer : emptyUsage(date);
  const unsent = st.unsentUsage[date] || emptyUsage(date);
  const onThisPc = st.usageOnThisPc?.date === date ? st.usageOnThisPc : emptyUsage(date);
  const allApps = new Set([...Object.keys(fromServer.apps || {}), ...Object.keys(unsent.apps), ...Object.keys(onThisPc.apps)]);
  const apps = {};
  for (const app of allApps) {
    apps[app] = Math.max((fromServer.apps?.[app] || 0) + (unsent.apps[app] || 0), onThisPc.apps[app] || 0);
  }
  return { date, total: Math.max((fromServer.total || 0) + unsent.total, onThisPc.total), apps };
}

async function queueNewApp(fg) {
  if (queuedApps.has(fg.key)) return;
  queuedApps.add(fg.key);
  const name = await friendlyName(fg.path);
  let icon = null;
  try {
    const img = await app.getFileIcon(fg.path, { size: 'large' });
    icon = img.resize({ width: 32, height: 32, quality: 'best' }).toPNG().toString('base64');
  } catch {}
  newApps.set(fg.key, { key: fg.key, name, icon });
  s().appNames = { ...(s().appNames || {}), [fg.key]: name };
}

export function appName(key) {
  return s().rules?.apps?.[key]?.name || s().appNames?.[key] || newApps.get(key)?.name || key.replace(/\.exe$/, '');
}

function throttledToast(key, ms, t) {
  const last = toastedAt.get(key) || 0;
  if (Date.now() - last < ms) return;
  toastedAt.set(key, Date.now());
  ui.toast(t);
}

function handleWarnings(status, date) {
  const st = s();
  if (st.warningsShown.date !== date) st.warningsShown = { date, keys: [] };
  const w = st.warningsShown;
  if (!status.enabled || status.overridden || status.locked) return;

  if (status.remainingSec != null) {
    const rem = status.remainingSec;
    w.keys = w.keys.filter((k) => !(k.startsWith('screen:') && rem > Number(k.split(':')[1]) * 60 + 30));
    const crossed = WARNINGS_MIN.filter((m) => rem <= m * 60 && !w.keys.includes(`screen:${m}`));
    if (crossed.length) {
      crossed.forEach((m) => w.keys.push(`screen:${m}`));
      const mins = Math.max(1, Math.ceil(rem / 60));
      const endClock = formatClock(localParts(new Date(trustedNow().getTime() + rem * 1000), tz()).minutes);
      ui.toast({
        kind: 'warning',
        title: `${mins} minute${mins === 1 ? '' : 's'} of screen time left`,
        body: `This device will lock at ${endClock}. Save what you're working on.`,
        actions: [{ id: 'ask', label: 'Ask for more time' }],
        timeoutMs: mins <= 1 ? 15000 : 9000,
      });
    }
  }

  for (const [key, a] of Object.entries(status.apps)) {
    if (a.blocked || a.remainingSec == null) continue;
    w.keys = w.keys.filter((k) => !(k.startsWith(`app:${key}:`) && a.remainingSec > Number(k.split(':').pop()) * 60 + 30));
    if (lastFg?.key !== key) continue;
    for (const m of [5, 1]) {
      const k = `app:${key}:${m}`;
      if (a.remainingSec <= m * 60 && !w.keys.includes(k)) {
        [5, 1].filter((x) => x >= m).forEach((x) => w.keys.includes(`app:${key}:${x}`) || w.keys.push(`app:${key}:${x}`));
        const mins = Math.max(1, Math.ceil(a.remainingSec / 60));
        ui.toast({
          kind: 'warning',
          title: `${mins} minute${mins === 1 ? '' : 's'} left on ${a.name}`,
          body: `${a.name} will close when its time is up.`,
          actions: [{ id: `askapp:${key}`, label: 'Ask for more time' }],
        });
        break;
      }
    }
  }
}

async function enforceApps(status, fg) {
  const blocked = Object.entries(status.apps).filter(([key, a]) => a.blocked && !isSystemApp(key) && !OWN_KEYS.has(key));
  if (!blocked.length) {
    appGrace.clear();
    return;
  }
  let procs = null;
  if (Date.now() - lastProcScan > (DEV ? 3000 : 10000)) {
    procs = await runningProcesses();
    lastProcScan = Date.now();
  }
  for (const [key, a] of blocked) {
    let pids = [];
    if (procs) pids = procs.filter((p) => p.key === key).map((p) => p.pid);
    else if (fg?.key === key) pids = [fg.pid];
    if (!pids.length) {
      if (procs) appGrace.delete(key);
      continue;
    }
    if (a.reason === 'limit') {
      const deadline = appGrace.get(key);
      if (!deadline) {
        appGrace.set(key, Date.now() + APP_GRACE_MS);
        ui.toast({
          kind: 'warning',
          title: `${a.name} is out of time`,
          body: 'It will close in 1 minute. Save your progress now.',
          actions: [{ id: `askapp:${key}`, label: 'Ask for more time' }],
          timeoutMs: 15000,
        });
        continue;
      }
      if (Date.now() < deadline) continue;
    }
    await killPids(pids);
    if (a.reason === 'hours') {
      const again = a.nextAllowedAt ? `It's allowed again at ${formatClock(Math.round(localParts(new Date(a.nextAllowedAt), tz()).minutes))}.` : "It's not allowed again today.";
      throttledToast(`hours:${key}`, 30000, {
        kind: 'block',
        title: `${a.name} isn't allowed right now`,
        body: `A parent set the hours for this app. ${again}`,
        actions: [{ id: `askapp:${key}`, label: 'Ask for more time' }],
      });
    } else if (a.reason === 'blocked') {
      throttledToast(`blocked:${key}`, 30000, {
        kind: 'block',
        title: `${a.name} is blocked`,
        body: 'A parent has blocked this app.',
        actions: [{ id: `askapp:${key}`, label: 'Ask for access' }],
      });
    } else {
      throttledToast(`closed:${key}`, 30000, {
        kind: 'block',
        title: `${a.name} was closed`,
        body: "You've used all of today's time for this app.",
        actions: [{ id: `askapp:${key}`, label: 'Ask for more time' }],
      });
    }
  }
}

async function tick() {
  const st = s();
  if (!st.token) return;
  const wall = Date.now();
  const perf = performance.now();
  let dtSec = 0;
  if (lastTick && !sleeping) {
    const clockJumpMs = (wall - lastTick.wall) - (perf - lastTick.perf);
    if (Math.abs(clockJumpMs) > CLOCK_CHANGE_THRESHOLD_MS) {
      st.clockCorrectionMs = (st.clockCorrectionMs || 0) - clockJumpMs;
      st.clockChangedSinceSync = true;
    }
    dtSec = Math.min(MAX_SECONDS_PER_TICK, (perf - lastTick.perf) / 1000) * TIME_SCALE;
  }
  lastTick = { wall, perf };
  if (sleeping) return;

  const now = trustedNow();
  const date = localParts(now, tz()).date;
  const idle = powerMonitor.getSystemIdleState(IDLE_SEC);
  const active = idle === 'active' || idle === 'unknown';

  let fg = null;
  if (active) {
    try {
      fg = foregroundApp();
    } catch {}
  }
  lastFg = fg;

  const lockShowing = Boolean(lastStatus?.locked && ui.lockVisible());
  const fgKey = fg && !OWN_KEYS.has(fg.key) && !isSystemApp(fg.key) ? fg.key : null;
  const alwaysAllowed = Boolean(fgKey && st.rules?.apps?.[fgKey]?.mode === 'always');
  if (active && dtSec > 0 && !lockShowing) {
    const key = fgKey;
    addUsage(date, alwaysAllowed ? 0 : dtSec, key, dtSec);
    if (devSecondsLeft != null && !alwaysAllowed) devSecondsLeft = Math.max(0, devSecondsLeft - dtSec / TIME_SCALE);
    if (key && (!st.seenApps.includes(key) || !st.appNames?.[key]) && !newApps.has(key)) queueNewApp(fg).catch(() => {});
  }

  const status = applyDevTimeLeft(computeStatus({ rules: st.rules, usage: effectiveUsage(date), now, timeZone: tz(), overrideUntil: st.overrideUntil }));
  const wasLocked = lastStatus?.locked;
  lastStatus = status;

  if (status.locked) {
    ui.showLock();
    if (!wasLocked) scheduleSync(1000);
  } else ui.hideLock();
  handleWarnings(status, date);
  handleCountdown(status, active && !alwaysAllowed);
  await enforceApps(status, fg).catch((err) => console.error('enforce failed:', err));

  ui.update(snapshot());
  saveState();
}

function applyDevTimeLeft(status) {
  if (devSecondsLeft == null || !status.enabled || status.overridden) return status;
  const remainingSec = devSecondsLeft * TIME_SCALE;
  if (remainingSec > 0) return { ...status, locked: false, reason: null, remainingSec };
  return { ...status, locked: true, reason: 'limit', remainingSec: 0 };
}

function runTick() {
  tick().catch((err) => console.error('tick failed:', err));
}

function handleCountdown(status, timeIsRunning) {
  clearTimeout(countdownTimer);
  const secondsLeft = status.remainingSec == null ? null : status.remainingSec / TIME_SCALE;
  const running = timeIsRunning && status.enabled && !status.locked && !status.overridden && secondsLeft != null;
  ui.countdown(running && secondsLeft <= COUNTDOWN_SEC ? Date.now() + secondsLeft * 1000 : null);
  if (!running) return;
  const untilCountdownMs = (secondsLeft - COUNTDOWN_SEC) * 1000;
  const nextMs = untilCountdownMs > 0 ? untilCountdownMs : Math.min(COUNTDOWN_TICK_MS, secondsLeft * 1000 + 50);
  if (nextMs < TICK_MS) countdownTimer = setTimeout(runTick, Math.max(50, nextMs));
}

function scheduleSync(ms) {
  clearTimeout(syncTimer);
  const st = s();
  if (!st.token) return;
  const pendingReq = st.requests.some((r) => r.status === 'pending');
  syncTimer = setTimeout(sync, ms ?? (pendingReq ? FAST_SYNC_MS : SYNC_MS));
}

function handleRequestUpdates(prev, next) {
  for (const r of next) {
    const old = prev.find((x) => x.id === r.id);
    if (!old || old.status !== 'pending' || r.status === 'pending') continue;
    const what = r.kind === 'app' ? `on ${r.appName || appName(r.appKey)}` : 'of screen time';
    if (r.status === 'approved') {
      ui.toast({ kind: 'success', title: 'Your request was approved', body: `You got ${formatDuration(r.grantedMin)} more ${what}.` });
    } else {
      ui.toast({ kind: 'info', title: 'Your request was declined', body: 'A parent said no this time.' });
    }
  }
}

export async function sync() {
  const st = s();
  if (syncing || !st.token) return;
  syncing = true;
  try {
    const day = today();
    const dates = [...new Set([...Object.keys(st.unsentUsage), day])].sort();
    let resp = null;
    for (const date of dates) {
      const p = st.unsentUsage[date] || { total: 0, apps: {} };
      const sent = {
        total: Math.floor(p.total),
        apps: Object.fromEntries(Object.entries(p.apps).map(([k, v]) => [k, Math.floor(v)]).filter(([, v]) => v > 0)),
      };
      const appsToSend = date === day ? [...newApps.values()].slice(0, 20) : [];
      const t0 = Date.now();
      resp = await call(st.server, '/device/sync', {
        token: st.token,
        body: {
          date,
          now: Date.now(),
          tz: Intl.DateTimeFormat().resolvedOptions().timeZone,
          version: app.getVersion(),
          platform: process.platform,
          session: sessionType(),
          usageDelta: sent,
          newApps: appsToSend,
          status: lastStatus ? { locked: lastStatus.locked, reason: lastStatus.reason } : null,
          flags: { clockJump: st.clockChangedSinceSync },
          codeUses: st.codeUses,
        },
      });
      const cur = st.unsentUsage[date];
      if (cur) {
        cur.total -= sent.total;
        for (const [k, v] of Object.entries(sent.apps)) {
          cur.apps[k] -= v;
          if (cur.apps[k] < 1) delete cur.apps[k];
        }
        if (date !== day && cur.total < 1 && !Object.keys(cur.apps).length) delete st.unsentUsage[date];
      }
      appsToSend.forEach((a) => newApps.delete(a.key));
      st.clockChangedSinceSync = false;
      st.clockCorrectionMs = resp.serverNow + (Date.now() - t0) / 2 - Date.now();
      if (resp.usage?.date === day) st.usageFromServer = resp.usage;
    }
    st.child = resp.child;
    st.device = resp.device;
    st.rules = resp.rules;
    st.pinHash = resp.pinHash;
    if (resp.unlockSecret) st.unlockSecret = resp.unlockSecret;
    const serverUsed = new Set(resp.usedCodes || []);
    st.codeUses = st.codeUses.filter((u) => !serverUsed.has(`${u.date}:${u.seq}`));
    st.usedCodes = [...new Set([...st.usedCodes, ...serverUsed])].slice(-USED_CODES_KEPT);
    st.seenApps = resp.seenApps || [];
    handleRequestUpdates(st.requests, resp.requests || []);
    st.requests = resp.requests || [];
    st.lastSyncAt = Date.now();
    lastSyncError = null;
  } catch (err) {
    lastSyncError = err.message;
    if (err.status === 401 && err.data?.removed) {
      syncing = false;
      return unpair('This PC was removed from Sundial by a parent.');
    }
  } finally {
    syncing = false;
    saveState();
  }
  scheduleSync();
  await tick().catch(() => {});
}

export async function sendRequest({ kind, appKey, minutes, message }) {
  const st = s();
  try {
    const resp = await call(st.server, '/device/requests', {
      token: st.token,
      body: { kind, appKey, appName: appKey ? appName(appKey) : null, minutes, message, date: today() },
      timeoutMs: 30000,
    });
    if (resp.request) st.requests = [resp.request, ...st.requests.filter((r) => r.id !== resp.request.id)];
    saveState();
    scheduleSync(FAST_SYNC_MS);
    ui.update(snapshot());
    return { ok: true };
  } catch (err) {
    return { ok: false, error: err.message };
  }
}

function codeFailed(st, message) {
  st.codeFails.count += 1;
  if (st.codeFails.count >= CODE_TRIES_BEFORE_LOCKOUT) {
    const wait = Math.min(MAX_CODE_LOCKOUT_MS, CODE_LOCKOUT_MS * 2 ** st.codeFails.lockouts);
    st.codeFails = { count: 0, lockouts: st.codeFails.lockouts + 1, until: Date.now() + wait };
  }
  saveState({ now: true });
  return { ok: false, error: message };
}

export function redeemCode(text) {
  const st = s();
  if (st.codeFails.until > Date.now()) {
    return { ok: false, error: `Too many wrong codes. Try again in ${Math.ceil((st.codeFails.until - Date.now()) / 60000)} min.` };
  }
  if (!st.unlockSecret) {
    return { ok: false, error: "This PC can't check codes yet. Connect it to the internet once, then try again." };
  }
  const date = localParts(trustedNow(), tz()).date;
  const match = findUnlockCode(st.unlockSecret, date, text);
  if (!match) return codeFailed(st, "That code doesn't work. Check the numbers, and make sure it's from today.");
  const key = `${date}:${match.seq}`;
  if (st.usedCodes.includes(key)) return codeFailed(st, 'That code was already used.');

  st.codeFails = { count: 0, lockouts: 0, until: 0 };
  st.usedCodes = [...st.usedCodes, key].slice(-USED_CODES_KEPT);
  st.codeUses = [...st.codeUses, { date, seq: match.seq, at: Date.now() }];
  st.overrideUntil = Math.max(trustedNow().getTime(), st.overrideUntil || 0) + match.minutes * 60000;
  saveState({ now: true });
  runTick();
  scheduleSync(500);
  return { ok: true, minutes: match.minutes };
}

export function pinAction({ pin, action, minutes }) {
  const st = s();
  if (st.pinFails.until > Date.now()) {
    return { ok: false, error: `Too many wrong tries. Try again in ${Math.ceil((st.pinFails.until - Date.now()) / 60000)} min.` };
  }
  if (!st.pinHash) return { ok: false, error: 'No parent PIN is set yet. A parent can set one on the Sundial website, under Settings.' };
  if (!verifyPin(pin, st.pinHash)) {
    st.pinFails.count += 1;
    if (st.pinFails.count >= 5) st.pinFails = { count: 0, until: Date.now() + 5 * 60000 };
    saveState({ now: true });
    return { ok: false, error: "That PIN isn't right." };
  }
  st.pinFails = { count: 0, until: 0 };
  if (action === 'unlock') {
    const nowMs = trustedNow().getTime();
    if (minutes === 'today') {
      const p = localParts(trustedNow(), tz());
      st.overrideUntil = nowMs + (1440 - p.minutes) * 60000;
    } else {
      st.overrideUntil = nowMs + Math.max(1, Number(minutes) || 30) * 60000;
    }
  } else if (action === 'relock') {
    st.overrideUntil = 0;
  } else if (action === 'unpair') {
    unpair('A parent unpaired this PC.');
    return { ok: true };
  }
  saveState({ now: true });
  tick().catch(() => {});
  return { ok: true };
}

export async function pair({ server, code, name }) {
  const st = s();
  const url = normalizeServer(server);
  if (!url) return { ok: false, error: 'Enter the server address your parent gave you.' };
  try {
    const resp = await call(url, '/device/pair', { body: { code, name, version: app.getVersion() }, timeoutMs: 70000 });
    Object.assign(st, { server: url, token: resp.token, device: resp.device, child: resp.child, lastSyncAt: Date.now() });
    saveState({ now: true });
    start(ui);
    await sync();
    return { ok: true, child: resp.child };
  } catch (err) {
    return { ok: false, error: err.message };
  }
}

function unpair(reason) {
  stop();
  lastStatus = null;
  resetPairing();
  ui.hideLock();
  ui.update(snapshot());
  ui.showPair(reason);
}

export function snapshot() {
  const st = s();
  const status = lastStatus;
  const now = trustedNow();
  const usage = effectiveUsage(localParts(now, tz()).date);
  const topApps = Object.entries(usage.apps)
    .filter(([k]) => !isSystemApp(k) && !OWN_KEYS.has(k))
    .sort((a, b) => b[1] - a[1])
    .slice(0, 4)
    .map(([key, sec]) => ({ key, name: appName(key), minutes: Math.round(sec / 60), status: status?.apps?.[key] || null }));
  return {
    paired: Boolean(st.token),
    dev: DEV,
    server: st.server,
    child: st.child,
    device: st.device,
    status,
    reasonText: status ? lockReasonText(status) : '',
    nextText: status ? nextAccessText(status, now, tz()) : '',
    now: now.getTime(),
    clock: formatClock(Math.floor(localParts(now, tz()).minutes)),
    todayRanges: status?.todayRanges || [],
    online: Date.now() - st.lastSyncAt < OFFLINE_AFTER_MS,
    lastSyncAt: st.lastSyncAt,
    syncError: lastSyncError,
    requests: st.requests.slice(0, 6),
    topApps,
    hasPin: Boolean(st.pinHash),
    appearance: st.appearance,
  };
}

export function foregroundName() {
  if (!lastFg || OWN_KEYS.has(lastFg.key) || isSystemApp(lastFg.key)) return null;
  return appName(lastFg.key);
}

export function trayState() {
  if (!lastStatus) return 'normal';
  if (lastStatus.locked) return 'locked';
  if (Date.now() - s().lastSyncAt > OFFLINE_AFTER_MS) return 'offline';
  if (lastStatus.remainingSec != null && lastStatus.remainingSec <= 15 * 60 && !lastStatus.overridden) return 'warning';
  return 'normal';
}

export function trayTooltip() {
  const st = lastStatus;
  if (!st) return 'Sundial';
  if (!st.enabled) return 'Sundial · No limits right now';
  if (st.overridden) return 'Sundial · Unlocked by a parent';
  if (st.locked) return 'Sundial · Screen time is up';
  if (st.remainingSec == null) return 'Sundial · No limit today';
  return `Sundial · ${formatDuration(st.remainingSec / 60)} left today`;
}

export function start(uiImpl) {
  ui = uiImpl;
  stop();
  lastTick = null;
  tickTimer = setInterval(runTick, TICK_MS);
  runTick();
  scheduleSync(1500);
}

export function stop() {
  clearInterval(tickTimer);
  clearTimeout(countdownTimer);
  clearTimeout(syncTimer);
  tickTimer = null;
}

export function initPowerEvents() {
  powerMonitor.on('suspend', () => {
    sleeping = true;
    clearTimeout(countdownTimer);
    ui?.countdown(null);
  });
  powerMonitor.on('lock-screen', () => {
    clearTimeout(countdownTimer);
    ui?.countdown(null);
  });
  powerMonitor.on('resume', () => {
    sleeping = false;
    lastTick = null;
    scheduleSync(3000);
  });
  powerMonitor.on('unlock-screen', () => scheduleSync(2000));
}

export function setUi(uiImpl) {
  ui = uiImpl;
}
