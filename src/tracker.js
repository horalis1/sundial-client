const impl = process.platform === 'win32' ? await import('./tracker-windows.js') : await import('./tracker-linux.js');

export const {
  foregroundApp, runningProcesses, killPids, friendlyName, sessionType,
} = impl;
