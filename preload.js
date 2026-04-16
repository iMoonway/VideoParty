const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('electronAPI', {
  startPlayback: (mpvPath, videoPath) => ipcRenderer.invoke('start-playback', mpvPath, videoPath),
  getPlaybackStatus: () => ipcRenderer.invoke('get-playback-status'),
  selectVideoFile: () => ipcRenderer.invoke('select-video-file'),
  selectMPVDirectory: () => ipcRenderer.invoke('select-mpv-directory'),
  hostRoom: (mpvPath, videoPath) => ipcRenderer.invoke('host-room', mpvPath, videoPath),
  closeRoom: () => ipcRenderer.invoke('close-room'),
  joinRoom: (mpvPath, videoPath, hostAddress) => ipcRenderer.invoke('join-room', mpvPath, videoPath, hostAddress),
  stopSync: () => ipcRenderer.invoke('stop-sync'),
  onMainLog: (callback) => ipcRenderer.on('main-log', (event, type, message) => callback(type, message)),
  onSyncStatus: (callback) => ipcRenderer.on('sync-status', (event, status) => callback(status))
});
