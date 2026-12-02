import {
  app, BrowserWindow, Tray, Menu, desktopCapturer, nativeImage, nativeTheme, ipcMain, screen,
} from 'electron';
import { execFile } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import * as engine from './engine.js';
import { getState, saveState } from './store.js';

const here = dirname(fileURLToPath(import.meta.url));
const preload = join(here, 'preload.cjs');
const iconDir = join(here, 'vendor', 'icons', 'png');
const ACRYLIC = process.platform === 'win32' && Number(os.release().split('.')[2] || 0) >= 22000;

const WINDOWED_LOCK = engine.DEV && process.argv.includes('--windowed-lock');
const CAPTURE_DIR = engine.DEV ? process.env.SD_CAPTURE_DIR : null;

function capture(win, name, delay = 1500) {
  if (!CAPTURE_DIR) return;
  setTimeout(async () => {
    if (win.isDestroyed()) return;
    try {
      mkdirSync(CAPTURE_DIR, { recursive: true });
      const img = await win.webContents.capturePage();
      writeFileSync(join(CAPTURE_DIR, `${name}.png`), img.toPNG());
    } catch (err) {
      console.error('capture failed:', err.message);
    }
  }, delay);
}

let tray = null;
let lockWins = [];
let lockWanted = false;
let lockGuard = null;
let toastWin = null;
let toastQueue = [];
let toastTimer = null;
let currentToast = null;
let flyoutWin = null;
let flyoutHiddenAt = 0;
let pairWin = null;
let pairReason = '';
let lastSnap = null;
let lastTrayState = null;
let leftOff = null;
let countdownWin = null;
let countdownEndsAt = null;
let countdownHeight = 104;

const LOCK_COLORS = ['#D9480F', '#2457C5', '#0B7A75', '#C4314B', '#7B4FC9', '#2E7D32', '#4A4A4A'];
const LEFT_OFF_MAX_WIDTH = 1920;
const LEFT_OFF_WAIT_MS = 1500;
const COUNTDOWN_WIDTH = 380;
const COUNTDOWN_MIN_HEIGHT = 60;
const COUNTDOWN_MAX_HEIGHT = 200;
const HIDE_BEFORE_PICTURE_MS = 150;

function appearance() {
  return getState().appearance;
}

function lockBackground() {
  const { theme, lockColor } = appearance();
  const dark = theme === 'dark' || (theme === 'system' && nativeTheme.shouldUseDarkColors);
  return dark ? '#141414' : lockColor;
}

async function takeLeftOff() {
  const display = screen.getPrimaryDisplay();
  const scale = Math.min(1, LEFT_OFF_MAX_WIDTH / (display.size.width * display.scaleFactor));
  const thumbnailSize = {
    width: Math.round(display.size.width * display.scaleFactor * scale),
    height: Math.round(display.size.height * display.scaleFactor * scale),
  };
  const appName = engine.foregroundName();
  if (engine.DEV && process.env.SD_LEFT_OFF_IMAGE) {
    leftOff = { image: nativeImage.createFromPath(process.env.SD_LEFT_OFF_IMAGE).toDataURL(), at: Date.now(), app: appName || 'Minecraft' };
    return;
  }
  const sources = await desktopCapturer.getSources({ types: ['screen'], thumbnailSize });
  const source = sources.find((s) => s.display_id === String(display.id)) || sources[0];
  if (!source || source.thumbnail.isEmpty()) return;
  leftOff = { image: `data:image/jpeg;base64,${source.thumbnail.toJPEG(85).toString('base64')}`, at: Date.now(), app: appName };
}

const webPreferences = { preload, contextIsolation: true, sandbox: true, nodeIntegration: false, spellcheck: false };
const pageUrl = (name) => join(here, 'renderer', `${name}.html`);

function trayImage(state) {
  const img = nativeImage.createEmpty();
  img.addRepresentation({ scaleFactor: 1, buffer: nativeImage.createFromPath(join(iconDir, `tray-${state}-16.png`)).toPNG() });
  img.addRepresentation({ scaleFactor: 1.25, buffer: nativeImage.createFromPath(join(iconDir, `tray-${state}-20.png`)).toPNG() });
  img.addRepresentation({ scaleFactor: 1.5, buffer: nativeImage.createFromPath(join(iconDir, `tray-${state}-24.png`)).toPNG() });
  img.addRepresentation({ scaleFactor: 2, buffer: nativeImage.createFromPath(join(iconDir, `tray-${state}-32.png`)).toPNG() });
  return img;
}

export const appIcon = () => nativeImage.createFromPath(join(iconDir, 'sundial-256.png'));

function createWindowedLock() {
  destroyLockWindows();
  const win = new BrowserWindow({
    width: 1280, height: 760, show: false, title: 'Sundial lock screen (preview)', icon: appIcon(),
    backgroundColor: lockBackground(), autoHideMenuBar: true, webPreferences,
  });
  win.isPrimary = true;
  win.loadFile(pageUrl('lock'), { query: { primary: '1' } });
  win.once('ready-to-show', () => {
    win.showInactive();
    capture(win, 'lock');
  });
  lockWins.push(win);
}

function createLockWindows() {
  if (WINDOWED_LOCK) return createWindowedLock();
  destroyLockWindows();
  const primary = screen.getPrimaryDisplay();
  for (const d of screen.getAllDisplays()) {
    const win = new BrowserWindow({
      x: d.bounds.x, y: d.bounds.y, width: d.bounds.width, height: d.bounds.height,
      frame: false, show: false, resizable: false, movable: false, minimizable: false, maximizable: false,
      fullscreenable: true, skipTaskbar: true, alwaysOnTop: true, backgroundColor: lockBackground(),
      title: 'Sundial', icon: appIcon(), webPreferences,
    });
    win.isPrimary = d.id === primary.id;
    win.setAlwaysOnTop(true, 'screen-saver');
    win.setMenu(null);
    win.on('close', (e) => {
      if (lockWanted) e.preventDefault();
    });
    win.loadFile(pageUrl('lock'), { query: { primary: win.isPrimary ? '1' : '0' } });
    win.once('ready-to-show', () => {
      if (!lockWanted) return;
      win.setFullScreen(true);
      win.show();
      if (win.isPrimary) win.focus();
    });
    win.on('blur', () => {
      if (lockWanted && win.isPrimary) setTimeout(() => !win.isDestroyed() && win.focus(), 100);
    });
    lockWins.push(win);
  }
}

function destroyLockWindows() {
  const wins = lockWins;
  lockWins = [];
  for (const w of wins) if (!w.isDestroyed()) w.destroy();
}

export function lockVisible() {
  return lockWanted && lockWins.some((w) => !w.isDestroyed() && w.isVisible());
}

export function showLock() {
  if (lockWanted) return;
  lockWanted = true;
  flyoutWin?.hide();
  const hadCountdown = countdownEndsAt != null;
  countdown(null);
  leftOff = null;
  const picture = appearance().showLeftOff
    ? new Promise((resolve) => { setTimeout(resolve, hadCountdown ? HIDE_BEFORE_PICTURE_MS : 0); }).then(takeLeftOff).catch(() => {})
    : Promise.resolve();
  const timeout = new Promise((resolve) => { setTimeout(resolve, LEFT_OFF_WAIT_MS); });
  Promise.race([picture, timeout]).then(() => {
    if (lockWanted) startLockWindows();
  });
}

function startLockWindows() {
  createLockWindows();
  clearInterval(lockGuard);
  if (WINDOWED_LOCK) return;
  lockGuard = setInterval(() => {
    if (!lockWanted) return;
    if (lockWins.length !== screen.getAllDisplays().length || lockWins.some((w) => w.isDestroyed())) return createLockWindows();
    for (const w of lockWins) {
      if (w.isMinimized()) w.restore();
      if (!w.isVisible()) w.show();
      if (!w.isFullScreen()) w.setFullScreen(true);
      w.setAlwaysOnTop(true, 'screen-saver');
      w.moveTop();
    }
    const primary = lockWins.find((w) => w.isPrimary);
    if (primary && !primary.isFocused()) primary.focus();
  }, 1000);
}

export function hideLock() {
  if (!lockWanted) return;
  lockWanted = false;
  leftOff = null;
  clearInterval(lockGuard);
  destroyLockWindows();
}

function setAppearance(changes = {}) {
  const next = { ...appearance() };
  if (LOCK_COLORS.includes(changes.lockColor)) next.lockColor = changes.lockColor;
  if (['light', 'dark', 'system'].includes(changes.theme)) next.theme = changes.theme;
  if (typeof changes.showLeftOff === 'boolean') next.showLeftOff = changes.showLeftOff;
  getState().appearance = next;
  nativeTheme.themeSource = next.theme;
  saveState();
  update(engine.snapshot());
  return next;
}

export function toast(t) {
  if ((lockWanted || countdownEndsAt != null) && t.kind === 'warning') return;
  toastQueue.push({ id: Date.now() + Math.random(), timeoutMs: 8000, ...t });
  if (!currentToast) nextToast();
}

function ensureToastWindow() {
  if (toastWin && !toastWin.isDestroyed()) return toastWin;
  toastWin = new BrowserWindow({
    width: 380, height: 140, show: false, frame: false, resizable: false, movable: false, minimizable: false,
    maximizable: false, skipTaskbar: true, alwaysOnTop: true, focusable: false,
    backgroundColor: ACRYLIC ? '#00000000' : undefined, backgroundMaterial: ACRYLIC ? 'acrylic' : undefined,
    title: 'Sundial', icon: appIcon(), webPreferences,
  });
  toastWin.setAlwaysOnTop(true, 'pop-up-menu');
  toastWin.loadFile(pageUrl('toast'), { query: { acrylic: ACRYLIC ? '1' : '0' } });
  return toastWin;
}

function positionToast(height) {
  const wa = screen.getPrimaryDisplay().workArea;
  const w = 380;
  toastWin.setBounds({ x: wa.x + wa.width - w - 12, y: wa.y + wa.height - height - 12, width: w, height });
}

function nextToast() {
  clearTimeout(toastTimer);
  currentToast = toastQueue.shift() || null;
  if (!currentToast) {
    toastWin?.hide();
    return;
  }
  const win = ensureToastWindow();
  const send = () => {
    win.webContents.send('toast', currentToast);
    positionToast(140);
    win.showInactive();
    win.setAlwaysOnTop(true, 'pop-up-menu');
    capture(win, `toast-${String(currentToast.title).replace(/[^a-z0-9]+/gi, '-').toLowerCase().slice(0, 40)}`, 700);
  };
  if (win.webContents.isLoading()) win.webContents.once('did-finish-load', send);
  else send();
  toastTimer = setTimeout(nextToast, currentToast.timeoutMs);
}

function cornerBounds({ width, height }) {
  const display = screen.getPrimaryDisplay();
  const wa = display.workArea;
  const panelOnTop = wa.y > display.bounds.y && wa.y + wa.height >= display.bounds.y + display.bounds.height;
  return { x: wa.x + wa.width - width - 12, y: panelOnTop ? wa.y + 12 : wa.y + wa.height - height - 12, width, height };
}

function ensureCountdown() {
  if (countdownWin && !countdownWin.isDestroyed()) return countdownWin;
  countdownWin = new BrowserWindow({
    width: COUNTDOWN_WIDTH, height: countdownHeight, show: false, frame: false, resizable: false, movable: false, minimizable: false, maximizable: false,
    skipTaskbar: true, alwaysOnTop: true, focusable: false,
    backgroundColor: ACRYLIC ? '#00000000' : undefined, backgroundMaterial: ACRYLIC ? 'acrylic' : undefined,
    title: 'Sundial', icon: appIcon(), webPreferences,
  });
  countdownWin.setIgnoreMouseEvents(true);
  countdownWin.setAlwaysOnTop(true, 'screen-saver');
  countdownWin.loadFile(pageUrl('countdown'), { query: { acrylic: ACRYLIC ? '1' : '0' } });
  return countdownWin;
}

export function countdown(endsAt) {
  if (endsAt == null || lockWanted) {
    if (countdownEndsAt == null) return;
    countdownEndsAt = null;
    if (countdownWin && !countdownWin.isDestroyed()) countdownWin.hide();
    return;
  }
  const firstShow = countdownEndsAt == null;
  countdownEndsAt = endsAt;
  if (firstShow) {
    toastQueue = toastQueue.filter((t) => t.kind !== 'warning');
    if (currentToast?.kind === 'warning') nextToast();
  }
  const win = ensureCountdown();
  const send = () => {
    if (countdownEndsAt == null || win.isDestroyed()) return;
    win.webContents.send('countdown', { endsAt: countdownEndsAt, color: appearance().lockColor });
    win.setBounds(cornerBounds({ width: COUNTDOWN_WIDTH, height: countdownHeight }));
    if (!win.isVisible()) win.showInactive();
    win.setAlwaysOnTop(true, 'screen-saver');
    if (firstShow) capture(win, 'countdown', 1500);
  };
  if (win.webContents.isLoading()) win.webContents.once('did-finish-load', send);
  else send();
}

function ensureFlyout() {
  if (flyoutWin && !flyoutWin.isDestroyed()) return flyoutWin;
  flyoutWin = new BrowserWindow({
    width: 360, height: 600, show: false, frame: false, resizable: false, movable: false, minimizable: false,
    maximizable: false, skipTaskbar: true, alwaysOnTop: true,
    backgroundColor: ACRYLIC ? '#00000000' : undefined, backgroundMaterial: ACRYLIC ? 'acrylic' : undefined,
    title: 'Sundial', icon: appIcon(), webPreferences,
  });
  flyoutWin.loadFile(pageUrl('flyout'), { query: { acrylic: ACRYLIC ? '1' : '0' } });
  flyoutWin.on('blur', () => {
    flyoutWin.hide();
    flyoutHiddenAt = Date.now();
  });
  flyoutWin.on('close', (e) => {
    e.preventDefault();
    flyoutWin.hide();
  });
  return flyoutWin;
}

export function openFlyout(preset = null) {
  if (lockWanted) return;
  const win = ensureFlyout();
  const display = screen.getPrimaryDisplay();
  const wa = display.workArea;
  const tb = tray?.getBounds();
  const [w, h] = win.getSize();
  let x = wa.x + wa.width - w - 12;
  if (tb && tb.width) x = Math.min(Math.max(wa.x + 12, Math.round(tb.x + tb.width / 2 - w / 2)), wa.x + wa.width - w - 12);
  const panelOnTop = wa.y > display.bounds.y && wa.y + wa.height >= display.bounds.y + display.bounds.height;
  const y = panelOnTop ? wa.y + 12 : wa.y + wa.height - h - 12;
  win.setBounds({ x, y, width: w, height: h });
  const show = () => {
    win.webContents.send('state', engine.snapshot());
    win.webContents.send('flyout:ask', preset);
    win.show();
    win.focus();
    capture(win, preset?.kind ? 'flyout-ask' : 'flyout', 800);
  };
  if (win.webContents.isLoading()) win.webContents.once('did-finish-load', show);
  else show();
}

function toggleFlyout() {
  if (flyoutWin?.isVisible()) return flyoutWin.hide();
  if (Date.now() - flyoutHiddenAt < 300) return;
  if (!getState().token) return showPair();
  openFlyout();
}

export function showPair(reason = '') {
  pairReason = reason;
  if (pairWin && !pairWin.isDestroyed()) {
    pairWin.show();
    pairWin.focus();
    return;
  }
  pairWin = new BrowserWindow({
    width: 480, height: 640, resizable: false, maximizable: false, minimizable: true, show: false,
    title: 'Set up Sundial', icon: appIcon(), backgroundColor: '#f3f3f3', autoHideMenuBar: true, webPreferences,
  });
  pairWin.setMenu(null);
  pairWin.loadFile(pageUrl('pair'));
  pairWin.once('ready-to-show', () => {
    pairWin.show();
    capture(pairWin, 'pair');
  });
  pairWin.on('closed', () => {
    pairWin = null;
  });
}

function trayMenu() {
  return Menu.buildFromTemplate([
    { label: 'Open Sundial', click: () => (getState().token ? openFlyout() : showPair()) },
    { label: 'Ask for more time', enabled: Boolean(getState().token), click: () => openFlyout({ kind: 'screen' }) },
  ]);
}

export function update(snap) {
  if (tray && process.platform === 'linux' && lastSnap?.paired !== snap.paired) tray.setContextMenu(trayMenu());
  lastSnap = snap;
  for (const w of [...lockWins, flyoutWin]) {
    if (w && !w.isDestroyed() && !w.webContents.isLoading()) w.webContents.send('state', snap);
  }
  if (tray) {
    const st = snap.paired ? engine.trayState() : 'offline';
    if (st !== lastTrayState) {
      tray.setImage(trayImage(st));
      lastTrayState = st;
    }
    tray.setToolTip(snap.paired ? engine.trayTooltip() : 'Sundial · Not set up yet');
  }
}

export function init() {
  nativeTheme.themeSource = appearance().theme;
  tray = new Tray(trayImage('normal'));
  tray.setToolTip('Sundial');
  tray.on('click', toggleFlyout);
  if (process.platform === 'linux') tray.setContextMenu(trayMenu());
  else tray.on('right-click', () => tray.popUpContextMenu(trayMenu()));

  ipcMain.handle('state', () => engine.snapshot());
  ipcMain.handle('request', (e, d) => engine.sendRequest(d || {}));
  ipcMain.handle('pin', (e, d) => engine.pinAction(d || {}));
  ipcMain.handle('code', (e, code) => engine.redeemCode(code));
  ipcMain.handle('leftoff', () => leftOff);
  ipcMain.handle('appearance', (e, d) => setAppearance(d || {}));
  ipcMain.handle('signout', () => {
    if (process.platform === 'linux') execFile('loginctl', ['terminate-session', process.env.XDG_SESSION_ID || 'self']);
    else execFile('shutdown.exe', ['/l'], { windowsHide: true });
    return true;
  });
  ipcMain.handle('pair:defaults', () => ({ server: getState().server || '', name: os.hostname(), reason: pairReason }));
  ipcMain.handle('pair', async (e, d) => {
    const r = await engine.pair(d || {});
    return r;
  });
  ipcMain.on('window:close', (e) => BrowserWindow.fromWebContents(e.sender)?.close());
  ipcMain.on('toast:action', (e, id) => {
    nextToast();
    if (id === 'ask') openFlyout({ kind: 'screen' });
    else if (typeof id === 'string' && id.startsWith('askapp:')) openFlyout({ kind: 'app', appKey: id.slice(7), appName: engine.appName(id.slice(7)) });
  });
  ipcMain.on('toast:close', () => nextToast());
  ipcMain.on('toast:height', (e, h) => {
    if (toastWin && !toastWin.isDestroyed()) positionToast(Math.max(80, Math.min(240, Math.round(h))));
  });
  ipcMain.on('countdown:height', (e, h) => {
    countdownHeight = Math.max(COUNTDOWN_MIN_HEIGHT, Math.min(COUNTDOWN_MAX_HEIGHT, Math.round(h)));
    if (countdownWin && !countdownWin.isDestroyed() && countdownEndsAt != null) countdownWin.setBounds(cornerBounds({ width: COUNTDOWN_WIDTH, height: countdownHeight }));
  });
  ipcMain.on('flyout:hide', () => flyoutWin?.hide());
  ipcMain.on('dev:unlock', () => {
    if (engine.DEV) {
      getState().overrideUntil = engine.trustedNow().getTime() + 2 * 60000;
      hideLock();
    }
  });

  app.on('web-contents-created', (e, wc) => {
    wc.on('console-message', (event) => {
      const level = event.level ?? event.params?.level;
      if (level === 'error' || level === 3) console.error(`[renderer] ${event.message ?? ''} (${event.sourceId ?? ''}:${event.lineNumber ?? ''})`);
    });
    wc.on('preload-error', (ev, path, err) => console.error(`[preload] ${path}: ${err.message}`));
  });

  screen.on('display-added', () => lockWanted && createLockWindows());
  screen.on('display-removed', () => lockWanted && createLockWindows());
}

export const uiApi = {
  showLock, hideLock, lockVisible, toast, update, showPair, openFlyout, countdown,
};
