const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('electronAPI', {
  startPlayback: (mpvPath, videoPath) => ipcRenderer.invoke('start-playback', mpvPath, videoPath),
  selectVideoFile: () => ipcRenderer.invoke('select-video-file'),
  selectMPVDirectory: () => ipcRenderer.invoke('select-mpv-directory'),
  onMainLog: (callback) => ipcRenderer.on('main-log', (event, type, message) => callback(type, message))
});
