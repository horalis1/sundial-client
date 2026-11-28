import koffi from 'koffi';
import { readdirSync, readlinkSync } from 'node:fs';
import { appKeyFromPath } from './vendor/rules.js';
import { desktopName } from './desktop-entries.js';

const XA_WINDOW = 33;
const XA_CARDINAL = 6;
const XA_STRING = 31;
const XA_WM_NAME = 39;
const KILL_GRACE_MS = 1500;

let x11 = null;

export function sessionType() {
  const type = String(process.env.XDG_SESSION_TYPE || '').toLowerCase();
  if (type === 'wayland' || type === 'x11') return type;
  if (process.env.WAYLAND_DISPLAY) return 'wayland';
  return process.env.DISPLAY ? 'x11' : 'unknown';
}

function openX11() {
  if (x11 !== null) return x11;
  x11 = false;
  if (!process.env.DISPLAY) return x11;
  try {
    const lib = koffi.load('libX11.so.6');
    const ErrorHandler = koffi.proto('int SundialXErrorHandler(void *display, void *event)');
    const XSetErrorHandler = lib.func('void *XSetErrorHandler(SundialXErrorHandler *handler)');
    const XOpenDisplay = lib.func('void *XOpenDisplay(const char *name)');
    const XDefaultRootWindow = lib.func('unsigned long XDefaultRootWindow(void *display)');
    const XInternAtom = lib.func('unsigned long XInternAtom(void *display, const char *name, int onlyIfExists)');
    const XGetWindowProperty = lib.func('int XGetWindowProperty(void *display, unsigned long window, unsigned long property, long offset, long length, int remove, unsigned long type, _Out_ unsigned long *actualType, _Out_ int *actualFormat, _Out_ unsigned long *items, _Out_ unsigned long *bytesAfter, _Out_ void **data)');
    const XFree = lib.func('int XFree(void *data)');

    const handler = koffi.register(() => 0, koffi.pointer(ErrorHandler));
    XSetErrorHandler(handler);
    const display = XOpenDisplay(null);
    if (!display) return x11;
    x11 = {
      display,
      handler,
      root: XDefaultRootWindow(display),
      XGetWindowProperty,
      XFree,
      atoms: {
        active: XInternAtom(display, '_NET_ACTIVE_WINDOW', 0),
        pid: XInternAtom(display, '_NET_WM_PID', 0),
        name: XInternAtom(display, '_NET_WM_NAME', 0),
        utf8: XInternAtom(display, 'UTF8_STRING', 0),
      },
    };
  } catch {
    x11 = false;
  }
  return x11;
}

function readProperty(window, atom, type, length, decode) {
  const actualType = [0];
  const format = [0];
  const items = [0];
  const after = [0];
  const data = [null];
  const status = x11.XGetWindowProperty(x11.display, window, atom, 0, length, 0, type, actualType, format, items, after, data);
  if (status !== 0 || !data[0]) return null;
  try {
    const count = Number(items[0]);
    return count > 0 ? decode(data[0], count, format[0]) : null;
  } finally {
    x11.XFree(data[0]);
  }
}

function readNumber(window, atom, type) {
  return readProperty(window, atom, type, 1, (ptr, count, format) => (format === 32 ? Number(koffi.decode(ptr, 'unsigned long')) : null));
}

function readText(window, atom, type, encoding) {
  return readProperty(window, atom, type, 256, (ptr, count, format) => (
    format === 8 ? Buffer.from(koffi.decode(ptr, koffi.array('uint8_t', count, 'Typed'))).toString(encoding) : null
  ));
}

function readTitle(window) {
  return readText(window, x11.atoms.name, x11.atoms.utf8, 'utf8') || readText(window, XA_WM_NAME, XA_STRING, 'latin1') || '';
}

function processPath(pid) {
  try {
    return readlinkSync(`/proc/${pid}/exe`).replace(/ \(deleted\)$/, '');
  } catch {
    return null;
  }
}

export function foregroundApp() {
  if (sessionType() === 'wayland') return null;
  if (!openX11()) return null;
  const window = readNumber(x11.root, x11.atoms.active, XA_WINDOW);
  if (!window) return null;
  const pid = readNumber(window, x11.atoms.pid, XA_CARDINAL);
  if (!pid) return null;
  const path = processPath(pid);
  if (!path) return null;
  return { key: appKeyFromPath(path), path, pid, title: readTitle(window) };
}

export async function runningProcesses() {
  const list = [];
  let entries = [];
  try {
    entries = readdirSync('/proc');
  } catch {
    return list;
  }
  for (const name of entries) {
    if (!/^\d+$/.test(name)) continue;
    const path = processPath(name);
    if (path) list.push({ key: appKeyFromPath(path), pid: Number(name) });
  }
  return list;
}

function isAlive(pid) {
  try {
    process.kill(pid, 0);
    return true;
  } catch {
    return false;
  }
}

export async function killPids(pids) {
  if (!pids.length) return;
  for (const pid of pids) {
    try {
      process.kill(pid, 'SIGTERM');
    } catch {}
  }
  await new Promise((resolve) => { setTimeout(resolve, KILL_GRACE_MS); });
  for (const pid of pids) {
    if (!isAlive(pid)) continue;
    try {
      process.kill(pid, 'SIGKILL');
    } catch {}
  }
}

export async function friendlyName(path) {
  return desktopName(appKeyFromPath(path)).slice(0, 80);
}
