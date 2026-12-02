const { contextBridge, ipcRenderer } = require('electron');

const CHANNELS = new Set(['state', 'toast', 'flyout:ask', 'countdown']);

contextBridge.exposeInMainWorld('sundial', {
  state: () => ipcRenderer.invoke('state'),
  request: (d) => ipcRenderer.invoke('request', d),
  pin: (d) => ipcRenderer.invoke('pin', d),
  redeemCode: (code) => ipcRenderer.invoke('code', code),
  leftOff: () => ipcRenderer.invoke('leftoff'),
  setAppearance: (d) => ipcRenderer.invoke('appearance', d),
  signOut: () => ipcRenderer.invoke('signout'),
  pair: (d) => ipcRenderer.invoke('pair', d),
  pairDefaults: () => ipcRenderer.invoke('pair:defaults'),
  toastAction: (id) => ipcRenderer.send('toast:action', id),
  toastClose: () => ipcRenderer.send('toast:close'),
  toastHeight: (h) => ipcRenderer.send('toast:height', h),
  countdownHeight: (h) => ipcRenderer.send('countdown:height', h),
  hideFlyout: () => ipcRenderer.send('flyout:hide'),
  closeWindow: () => ipcRenderer.send('window:close'),
  devUnlock: () => ipcRenderer.send('dev:unlock'),
  on: (channel, cb) => {
    if (CHANNELS.has(channel)) ipcRenderer.on(channel, (_e, data) => cb(data));
  },
});
