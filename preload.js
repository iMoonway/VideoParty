const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('electronAPI', {
  startPlayback: (mpvPath, videoPath) => ipcRenderer.invoke('start-playback', mpvPath, videoPath),
  onMainLog: (callback) => ipcRenderer.on('main-log', (event, type, message) => callback(type, message))
});
