const { contextBridge, ipcRenderer } = require('electron');
const { createWebRTCSyncRoom } = require('./src/webrtc-sync-room');

let webrtcRoom = null;
const webrtcEventListeners = new Set();

function emitWebRTCEvent(event) {
  for (const listener of webrtcEventListeners) {
    try {
      listener(event);
    } catch {}
  }
}

function resetWebRTCRoom() {
  if (!webrtcRoom) {
    return;
  }

  webrtcRoom.close();
  webrtcRoom = null;
}

function createWebRTCRoomInstance() {
  resetWebRTCRoom();
  webrtcRoom = createWebRTCSyncRoom({
    onEvent: emitWebRTCEvent
  });
  return webrtcRoom;
}

contextBridge.exposeInMainWorld('electronAPI', {
  startPlayback: (mpvPath, videoPath) => ipcRenderer.invoke('start-playback', mpvPath, videoPath),
  getPlaybackStatus: () => ipcRenderer.invoke('get-playback-status'),
  selectVideoFile: () => ipcRenderer.invoke('select-video-file'),
  selectMPVDirectory: () => ipcRenderer.invoke('select-mpv-directory'),
  getConfig: () => ipcRenderer.invoke('get-config'),
  saveConfig: (patch) => ipcRenderer.invoke('save-config', patch),
  calculateFileHash: (videoPath) => ipcRenderer.invoke('calculate-file-hash', videoPath),
  applyPlaybackSync: (syncState) => ipcRenderer.invoke('apply-playback-sync', syncState),
  hostRoom: (mpvPath, videoPath) => ipcRenderer.invoke('host-room', mpvPath, videoPath),
  closeRoom: () => ipcRenderer.invoke('close-room'),
  joinRoom: (mpvPath, videoPath, hostAddress) => ipcRenderer.invoke('join-room', mpvPath, videoPath, hostAddress),
  stopSync: () => ipcRenderer.invoke('stop-sync'),
  hostWebRTCRoom: async (serverUrl, localFileHash, roomId, password, apiToken) => {
    try {
      const room = await createWebRTCRoomInstance().host({ serverUrl, localFileHash, roomId, password, apiToken });
      return { success: true, ...room };
    } catch (error) {
      resetWebRTCRoom();
      return { success: false, error: error.message };
    }
  },
  joinWebRTCRoom: async (serverUrl, roomId, localFileHash, password, apiToken) => {
    try {
      const room = await createWebRTCRoomInstance().join({ serverUrl, roomId, localFileHash, password, apiToken });
      return { success: true, ...room };
    } catch (error) {
      resetWebRTCRoom();
      return { success: false, error: error.message };
    }
  },
  sendWebRTCSync: async (syncState) => {
    try {
      if (!webrtcRoom) {
        return { success: false, error: 'WebRTC 房间未开启' };
      }

      await webrtcRoom.broadcastSync(syncState);
      return { success: true };
    } catch (error) {
      return { success: false, error: error.message };
    }
  },
  closeWebRTCRoom: async () => {
    resetWebRTCRoom();
    return { success: true };
  },
  startLanSync: (hostFileHash) => ipcRenderer.invoke('start-lan-sync', hostFileHash),
  stopLanSync: () => ipcRenderer.invoke('stop-lan-sync'),
  onMainLog: (callback) => ipcRenderer.on('main-log', (event, type, message) => callback(type, message)),
  onSyncStatus: (callback) => ipcRenderer.on('sync-status', (event, status) => callback(status)),
  onWebRTCEvent: (callback) => {
    if (typeof callback === 'function') {
      webrtcEventListeners.add(callback);
    }
  }
});
