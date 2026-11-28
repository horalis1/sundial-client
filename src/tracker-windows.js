import koffi from 'koffi';
import { execFile } from 'node:child_process';
import { appKeyFromPath } from './vendor/rules.js';

const user32 = koffi.load('user32.dll');
const kernel32 = koffi.load('kernel32.dll');

const EnumProc = koffi.proto('bool __stdcall EnumChildProc(void *hwnd, intptr_t lparam)');

const GetForegroundWindow = user32.func('void * __stdcall GetForegroundWindow()');
const GetWindowThreadProcessId = user32.func('uint32_t __stdcall GetWindowThreadProcessId(void *hwnd, _Out_ uint32_t *pid)');
const EnumChildWindows = user32.func('bool __stdcall EnumChildWindows(void *parent, EnumChildProc *cb, intptr_t lparam)');
const GetWindowTextW = user32.func('int __stdcall GetWindowTextW(void *hwnd, _Out_ void *buf, int max)');
const OpenProcess = kernel32.func('void * __stdcall OpenProcess(uint32_t access, bool inherit, uint32_t pid)');
const QueryFullProcessImageNameW = kernel32.func('bool __stdcall QueryFullProcessImageNameW(void *h, uint32_t flags, _Out_ void *buf, _Inout_ uint32_t *size)');
const CloseHandle = kernel32.func('bool __stdcall CloseHandle(void *h)');

const PROCESS_QUERY_LIMITED_INFORMATION = 0x1000;

function pidOf(hwnd) {
  const out = [0];
  GetWindowThreadProcessId(hwnd, out);
  return out[0];
}

export function processPath(pid) {
  if (!pid) return null;
  const h = OpenProcess(PROCESS_QUERY_LIMITED_INFORMATION, false, pid);
  if (!h) return null;
  try {
    const buf = Buffer.alloc(2048);
    const size = [1024];
    if (!QueryFullProcessImageNameW(h, 0, buf, size)) return null;
    return buf.toString('utf16le', 0, size[0] * 2);
  } finally {
    CloseHandle(h);
  }
}

function windowTitle(hwnd) {
  const buf = Buffer.alloc(512);
  const n = GetWindowTextW(hwnd, buf, 256);
  return n > 0 ? buf.toString('utf16le', 0, n * 2) : '';
}

export function foregroundApp() {
  const hwnd = GetForegroundWindow();
  if (!hwnd) return null;
  let pid = pidOf(hwnd);
  let path = processPath(pid);
  if (!path) return null;
  if (appKeyFromPath(path) === 'applicationframehost.exe') {
    const hostPid = pid;
    EnumChildWindows(hwnd, (child) => {
      const p = pidOf(child);
      if (p && p !== hostPid) {
        pid = p;
        return false;
      }
      return true;
    }, 0);
    if (pid !== hostPid) path = processPath(pid) || path;
  }
  return { key: appKeyFromPath(path), path, pid, title: windowTitle(hwnd) };
}

export function runningProcesses() {
  return new Promise((resolve) => {
    execFile('tasklist.exe', ['/fo', 'csv', '/nh'], { windowsHide: true, maxBuffer: 8 * 1024 * 1024 }, (err, stdout) => {
      if (err) return resolve([]);
      const list = [];
      for (const line of stdout.split(/\r?\n/)) {
        const m = /^"([^"]+)","(\d+)"/.exec(line);
        if (m) list.push({ key: m[1].toLowerCase(), pid: Number(m[2]) });
      }
      resolve(list);
    });
  });
}

export function killPids(pids) {
  if (!pids.length) return Promise.resolve();
  const args = ['/f', '/t'];
  for (const pid of pids) args.push('/pid', String(pid));
  return new Promise((resolve) => execFile('taskkill.exe', args, { windowsHide: true }, () => resolve()));
}

const nameCache = new Map();
export function friendlyName(path) {
  if (nameCache.has(path)) return Promise.resolve(nameCache.get(path));
  return new Promise((resolve) => {
    const ps = `(Get-Item -LiteralPath $env:SD_PATH).VersionInfo | ForEach-Object { if ($_.FileDescription) { $_.FileDescription } else { $_.ProductName } }`;
    execFile('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', ps], {
      windowsHide: true, timeout: 8000, env: { ...process.env, SD_PATH: path },
    }, (err, stdout) => {
      const fallback = appKeyFromPath(path).replace(/\.exe$/, '');
      const name = (!err && stdout.trim().split(/\r?\n/)[0].trim()) || fallback;
      nameCache.set(path, name.slice(0, 80));
      resolve(nameCache.get(path));
    });
  });
}

export function sessionType() {
  return null;
}
