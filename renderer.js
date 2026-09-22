const videoPathInput = document.getElementById('videoPath');
const mpvPathInput = document.getElementById('mpvPath');
const syncAddressInput = document.getElementById('syncAddress');
const syncAddressLabel = document.getElementById('syncAddressLabel');
const authTokenGroup = document.getElementById('authTokenGroup');
const authTokenInput = document.getElementById('authToken');
const roomIdGroup = document.getElementById('roomIdGroup');
const roomIdInput = document.getElementById('roomId');
const roomPasswordInput = document.getElementById('roomPassword');
const chooseVideoPathButton = document.getElementById('chooseVideoPath');
const chooseMPVPathButton = document.getElementById('chooseMPVPath');
const startPlayButton = document.getElementById('startPlay');
const hostPlayButton = document.getElementById('hostPlay');
const modeLANButton = document.getElementById('modeLAN');
const modeWebRTCButton = document.getElementById('modeWebRTC');
const statusDiv = document.getElementById('status');
const syncStatusDiv = document.getElementById('syncStatus');
const playbackNotificationDiv = document.getElementById('playbackNotification');
const playbackTitleDiv = document.getElementById('playbackTitle');
const playbackProgressDiv = document.getElementById('playbackProgress');
const lanSyncToggleGroup = document.getElementById('lanSyncToggleGroup');
const lanSyncToggle = document.getElementById('lanSyncToggle');
const lanStatusDiv = document.getElementById('lanStatus');

const PLAYBACK_STATUS_REFRESH_INTERVAL = 3000;
const WEBRTC_SYNC_BROADCAST_INTERVAL = 1000;

let playbackStatusTimer = null;
let webrtcSyncTimer = null;
let currentMode = 'lan';
let isHosting = false;
let isJoined = false;
let lanSyncPort = null;

function pausePlaybackSilently() {
  if (!isJoined || !hasElectronAPIMethod('applyPlaybackSync')) {
    return;
  }

  try {
    const pending = window.electronAPI.applyPlaybackSync({ paused: true });
    if (pending && typeof pending.catch === 'function') {
      pending.catch(() => {});
    }
  } catch {}
}

function hasElectronAPIMethod(name) {
  return Boolean(window.electronAPI && typeof window.electronAPI[name] === 'function');
}

if (hasElectronAPIMethod('onMainLog')) {
  window.electronAPI.onMainLog((type, message) => {
    console.log(`[Main Process] ${message}`);
    if (message.startsWith('[DEBUG]')) {
      showStatus(message.replace('[DEBUG] ', ''), 'info');
    }
  });
}

if (hasElectronAPIMethod('onSyncStatus')) {
  window.electronAPI.onSyncStatus((status) => {
    handleSyncStatusEvent(status, true);
  });
}

if (hasElectronAPIMethod('onWebRTCEvent')) {
  window.electronAPI.onWebRTCEvent((event) => {
    if (!event || typeof event.type !== 'string') {
      return;
    }

    if (event.type === 'status') {
      renderSyncStatus(event.status);
      return;
    }

    if (event.type === 'sync-message') {
      if (isJoined && hasElectronAPIMethod('applyPlaybackSync')) {
        window.electronAPI.applyPlaybackSync(event.data).catch(() => {});
      }
      return;
    }

    if (event.type === 'room-closed') {
      pausePlaybackSilently();
      stopWebRTCSyncBroadcast();
      stopPlaybackStatusPolling();
      clearPlaybackStatus();
      clearLanStatus();
      renderSyncStatus({ role: 'none' });
      showStatus(event.message || 'WebRTC 房间连接已断开', 'info');
      if (lanSyncToggle) {
        lanSyncToggle.disabled = false;
      }
      resetButtonStates();
      return;
    }

    if (event.type === 'reconnect-failed') {
      pausePlaybackSilently();
      stopWebRTCSyncBroadcast();
      stopPlaybackStatusPolling();
      clearPlaybackStatus();
      clearLanStatus();
      renderSyncStatus({ role: 'none' });
      showStatus(event.message || '连接恢复失败，可重新加入房间', 'info');
      if (lanSyncToggle) {
        lanSyncToggle.disabled = false;
      }
      resetButtonStates();
      return;
    }

    if (event.type === 'error' && event.error) {
      showStatus(`WebRTC 错误: ${event.error}`, 'error');
    }
  });
}

function showStatus(message, type) {
  statusDiv.textContent = message;
  statusDiv.className = `status ${type}`;
}

function clearStatus() {
  statusDiv.className = 'status';
  statusDiv.textContent = '';
}

function renderSyncStatus(status) {
  if (!status) return;

  if (status.role === 'host') {
    syncStatusDiv.classList.add('active');
    syncStatusDiv.classList.add('host');
    syncStatusDiv.classList.remove('client');

    if (status.mode === 'webrtc') {
      syncStatusDiv.textContent = `房主模式 | WebRTC 房间: ${status.roomId} | 在线: ${status.clients}`;
      return;
    }

    syncStatusDiv.textContent = `房主模式 | 端口: ${status.port} | 在线: ${status.clients}`;
  } else if (status.role === 'client') {
    syncStatusDiv.classList.add('active');
    syncStatusDiv.classList.add('client');
    syncStatusDiv.classList.remove('host');

    if (status.mode === 'webrtc') {
      syncStatusDiv.textContent = `观众模式 | WebRTC 房间: ${status.roomId}`;
      return;
    }

    syncStatusDiv.textContent = `观众模式 | 已连接到 ${status.host}`;
  } else {
    syncStatusDiv.classList.remove('active');
    syncStatusDiv.classList.remove('host', 'client');
    syncStatusDiv.textContent = '';
  }
}

function renderPlaybackStatus(status) {
  if (!status) {
    return;
  }

  playbackNotificationDiv.classList.add('active');
  playbackNotificationDiv.classList.toggle('disconnected', status.connected === false);

  playbackTitleDiv.textContent = `影片: ${status.displayTitle || '未知影片'}`;
  playbackProgressDiv.textContent = status.progressText || '进度: --:-- / --:--';
}

function clearPlaybackStatus() {
  playbackNotificationDiv.classList.remove('active');
  playbackNotificationDiv.classList.remove('disconnected');
  playbackTitleDiv.textContent = '影片: 未连接 MPV';
  playbackProgressDiv.textContent = '进度: --:-- / --:--';
}

function renderLanStatus(status) {
  if (!lanStatusDiv) return;

  if (status && typeof status.lanPort === 'number') {
    lanStatusDiv.classList.add('active');
    lanStatusDiv.classList.add('host');
    lanStatusDiv.textContent = `局域网监听端口: ${status.lanClients != null ? status.lanPort + ' | 局域网在线: ' + status.lanClients : status.lanPort}`;
  } else {
    lanStatusDiv.classList.remove('active');
    lanStatusDiv.classList.remove('host');
    lanStatusDiv.textContent = '';
  }
}

function clearLanStatus() {
  lanSyncPort = null;
  renderLanStatus(null);
}

function stopPlaybackStatusPolling() {
  if (playbackStatusTimer !== null) {
    clearInterval(playbackStatusTimer);
    playbackStatusTimer = null;
  }
}

function stopWebRTCSyncBroadcast() {
  if (webrtcSyncTimer !== null) {
    clearInterval(webrtcSyncTimer);
    webrtcSyncTimer = null;
  }
}

async function refreshPlaybackStatus() {
  try {
    const result = await window.electronAPI.getPlaybackStatus();
    if (result && result.success && result.status) {
      renderPlaybackStatus(result.status);
      return;
    }

    renderPlaybackStatus({
      connected: false,
      displayTitle: '未连接 MPV',
      progressText: '进度: --:-- / --:--'
    });
  } catch (error) {
    renderPlaybackStatus({
      connected: false,
      displayTitle: '未连接 MPV',
      progressText: '进度: --:-- / --:--'
    });
  }
}

function startPlaybackStatusPolling() {
  stopPlaybackStatusPolling();
  refreshPlaybackStatus();
  playbackStatusTimer = setInterval(refreshPlaybackStatus, PLAYBACK_STATUS_REFRESH_INTERVAL);
}

async function broadcastCurrentWebRTCSync() {
  if (!isHosting || currentMode !== 'webrtc') {
    return;
  }

  if (!hasElectronAPIMethod('sendWebRTCSync') || !hasElectronAPIMethod('getPlaybackStatus')) {
    return;
  }

  try {
    const result = await window.electronAPI.getPlaybackStatus();
    if (!result || !result.success || !result.status || result.status.connected === false) {
      return;
    }

    await window.electronAPI.sendWebRTCSync({
      type: 'sync',
      timePos: result.status.timePos,
      paused: result.status.paused,
      duration: result.status.duration,
      ts: Date.now()
    });
  } catch {}
}

function startWebRTCSyncBroadcast() {
  stopWebRTCSyncBroadcast();
  broadcastCurrentWebRTCSync();
  webrtcSyncTimer = setInterval(broadcastCurrentWebRTCSync, WEBRTC_SYNC_BROADCAST_INTERVAL);
}

function closeWebRTCRoomSilently() {
  if (!hasElectronAPIMethod('closeWebRTCRoom')) {
    return;
  }

  try {
    const pending = window.electronAPI.closeWebRTCRoom();
    if (pending && typeof pending.catch === 'function') {
      pending.catch(() => {});
    }
  } catch {}
}

function setButtonStates(startText, hostText, startDisabled, hostDisabled) {
  startPlayButton.disabled = startDisabled;
  hostPlayButton.disabled = hostDisabled;
  if (startText) startPlayButton.textContent = startText;
  if (hostText) hostPlayButton.textContent = hostText;
}

function validateIPv4(ip) {
  const parts = ip.split(':');
  const host = parts[0];
  const pattern = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/;
  const match = host.match(pattern);
  if (!match) return false;
  return match.slice(1).every(num => parseInt(num, 10) <= 255);
}

function handleSyncStatusEvent(status, showNoneMessage) {
  renderSyncStatus(status);

  if (status && typeof status.lanPort === 'number') {
    renderLanStatus(status);
  }

  if (status && status.role === 'none' && showNoneMessage && status.message) {
    showStatus(status.message, 'info');
  }

  if (status && status.role === 'none' && (isHosting || isJoined)) {
    pausePlaybackSilently();
    stopWebRTCSyncBroadcast();
    stopPlaybackStatusPolling();
    clearPlaybackStatus();
    clearLanStatus();
    closeWebRTCRoomSilently();
    resetButtonStates();
  }
}

function updateConnectionModeUI() {
  if (!syncAddressInput) {
    return;
  }

  if (currentMode === 'lan') {
    if (syncAddressLabel) {
      syncAddressLabel.textContent = '连接 IP 地址（局域网模式下可选，观众填房主 IP）';
    }
    syncAddressInput.placeholder = '例: 192.168.1.100 （留空则不同步）';
    if (authTokenGroup) {
      authTokenGroup.hidden = true;
    }
    if (roomIdGroup) {
      roomIdGroup.hidden = true;
    }
    if (lanSyncToggleGroup) {
      lanSyncToggleGroup.hidden = true;
    }
    return;
  }

  if (syncAddressLabel) {
    syncAddressLabel.textContent = '信令服务器地址';
  }
  syncAddressInput.placeholder = '例: http://127.0.0.1:8787';
  if (authTokenGroup) {
    authTokenGroup.hidden = false;
  }
  if (roomIdGroup) {
    roomIdGroup.hidden = false;
  }
  if (lanSyncToggleGroup) {
    lanSyncToggleGroup.hidden = false;
  }
}

function resetButtonStates() {
  setButtonStates('连接并播放', '开启房间并播放', false, false);
  isHosting = false;
  isJoined = false;
}

modeLANButton.addEventListener('click', () => {
  if (currentMode === 'lan') return;
  currentMode = 'lan';
  modeLANButton.classList.add('active');
  modeWebRTCButton.classList.remove('active');
  syncAddressInput.disabled = false;
  updateConnectionModeUI();
});

modeWebRTCButton.addEventListener('click', () => {
  if (currentMode === 'webrtc') return;
  currentMode = 'webrtc';
  modeWebRTCButton.classList.add('active');
  modeLANButton.classList.remove('active');
  syncAddressInput.disabled = false;
  updateConnectionModeUI();
  clearStatus();
});

chooseVideoPathButton.addEventListener('click', async () => {
  if (!hasElectronAPIMethod('selectVideoFile')) {
    showStatus('选择文件失败: 当前版本未加载文件选择接口，请重启应用', 'error');
    return;
  }

  try {
    const result = await window.electronAPI.selectVideoFile();
    if (result && !result.canceled && result.path) {
      videoPathInput.value = result.path;
      clearStatus();
    }
  } catch (error) {
    showStatus(`选择文件失败: ${error.message}`, 'error');
  }
});

chooseMPVPathButton.addEventListener('click', async () => {
  if (!hasElectronAPIMethod('selectMPVDirectory')) {
    showStatus('选择 MPV 目录失败: 当前版本未加载 MPV 路径选择接口，请重启应用', 'error');
    return;
  }

  try {
    const result = await window.electronAPI.selectMPVDirectory();
    if (result && !result.canceled && result.path) {
      mpvPathInput.value = result.path;
      clearStatus();
    }
  } catch (error) {
    showStatus(`选择 MPV 目录失败: ${error.message}`, 'error');
  }
});

startPlayButton.addEventListener('click', async () => {
  const videoPath = videoPathInput.value.trim();
  const mpvPath = mpvPathInput.value.trim();
  const syncAddress = syncAddressInput.value.trim();
  const authToken = authTokenInput ? authTokenInput.value.trim() : '';
  const roomId = roomIdInput ? roomIdInput.value.trim() : '';
  const roomPassword = roomPasswordInput ? roomPasswordInput.value.trim() : '';

  clearStatus();
  stopPlaybackStatusPolling();
  stopWebRTCSyncBroadcast();
  clearPlaybackStatus();

  if (currentMode === 'lan') {
    if (syncAddress && !validateIPv4(syncAddress)) {
      showStatus('错误：IP 地址格式无效，请输入有效的 IPv4 地址（如 192.168.1.100 或 192.168.1.100:9876）', 'error');
      return;
    }
    } else {
      if (!syncAddress) {
        showStatus('错误：请输入信令服务器地址', 'error');
        return;
      }
      if (!hasElectronAPIMethod('joinWebRTCRoom') || !hasElectronAPIMethod('calculateFileHash')) {
        showStatus('错误：当前版本未加载 WebRTC 接口，请重启应用', 'error');
        return;
      }
      if (!roomId) {
        showStatus('错误：请输入房间号', 'error');
        return;
    }
  }

  if (!mpvPath) {
    showStatus('错误：MPV 播放器路径不能为空', 'error');
    return;
  }

  try {
    setButtonStates('连接中...', null, true, true);

    let result;
    if (currentMode === 'webrtc') {
      if (!hasElectronAPIMethod('joinWebRTCRoom') || !hasElectronAPIMethod('calculateFileHash')) {
        showStatus('启动失败: 当前版本未加载 WebRTC 接口，请重启应用', 'error');
        resetButtonStates();
        return;
      }

      if (!videoPath) {
        showStatus('错误：加入 WebRTC 房间前请先选择本地视频文件', 'error');
        resetButtonStates();
        return;
      }

      const hashResult = await window.electronAPI.calculateFileHash(videoPath);
      if (!hashResult.success) {
        showStatus(`启动失败: 无法计算视频文件 hash: ${hashResult.error}`, 'error');
        resetButtonStates();
        return;
      }

      const rtcResult = await window.electronAPI.joinWebRTCRoom(syncAddress, roomId, hashResult.fileHash, roomPassword, authToken);
      if (!rtcResult.success) {
        showStatus(`启动失败: ${rtcResult.error}`, 'error');
        resetButtonStates();
        return;
      }

      result = await window.electronAPI.startPlayback(mpvPath, videoPath);
      if (!result.success) {
        await window.electronAPI.closeWebRTCRoom();
        showStatus(`启动失败: ${result.error}`, 'error');
        resetButtonStates();
        return;
      }

      showStatus(`${result.message || '播放成功'} | 已加入 WebRTC 房间 ${rtcResult.roomId || roomId}`, result.title ? 'success' : 'info');
      startPlaybackStatusPolling();
      isJoined = true;
      setButtonStates('已连接', '开启房间并播放', true, false);
      return;
    }

    if (syncAddress && currentMode === 'lan') {
      result = await window.electronAPI.joinRoom(mpvPath, videoPath, syncAddress);
    } else {
      result = await window.electronAPI.startPlayback(mpvPath, videoPath);
    }

    if (!result.success) {
      showStatus(`启动失败: ${result.error}`, 'error');
      resetButtonStates();
    } else if (result.message) {
      showStatus(result.message, result.title ? 'success' : 'info');
      startPlaybackStatusPolling();
      if (result.syncRole === 'client') {
        isJoined = true;
        setButtonStates('已连接', '开启房间并播放', true, false);
      } else {
        resetButtonStates();
      }
    } else {
      showStatus('播放成功', 'success');
      startPlaybackStatusPolling();
      resetButtonStates();
    }
  } catch (error) {
    showStatus(`发生错误: ${error.message}`, 'error');
    resetButtonStates();
  }
});

hostPlayButton.addEventListener('click', async () => {
  const videoPath = videoPathInput.value.trim();
  const mpvPath = mpvPathInput.value.trim();
  const syncAddress = syncAddressInput.value.trim();
  const authToken = authTokenInput ? authTokenInput.value.trim() : '';
  const roomId = roomIdInput ? roomIdInput.value.trim() : '';
  const roomPassword = roomPasswordInput ? roomPasswordInput.value.trim() : '';

  clearStatus();

  if (isHosting) {
    try {
      setButtonStates(null, '关闭中...', true, true);

      if (currentMode === 'webrtc') {
        await window.electronAPI.closeWebRTCRoom();
      }

      const result = await window.electronAPI.closeRoom();

      if (!result.success) {
        showStatus(`关闭房间失败: ${result.error}`, 'error');
        setButtonStates('连接并播放', '关闭房间', false, false);
        return;
      }

      if (lanSyncToggle) {
        lanSyncToggle.disabled = false;
      }

      stopPlaybackStatusPolling();
      stopWebRTCSyncBroadcast();
      clearPlaybackStatus();
      clearLanStatus();
      showStatus(result.message || '房间已关闭', 'info');
      resetButtonStates();
    } catch (error) {
      showStatus(`发生错误: ${error.message}`, 'error');
      setButtonStates('连接并播放', '关闭房间', false, false);
    }
    return;
  }

  stopPlaybackStatusPolling();
  clearPlaybackStatus();

  if (!mpvPath) {
    showStatus('错误：MPV 播放器路径不能为空', 'error');
    return;
  }

  if (currentMode === 'webrtc') {
    if (!syncAddress) {
      showStatus('错误：请输入信令服务器地址', 'error');
      return;
    }

    if (!hasElectronAPIMethod('hostWebRTCRoom') || !hasElectronAPIMethod('calculateFileHash')) {
      showStatus('错误：当前版本未加载 WebRTC 接口，请重启应用', 'error');
      return;
    }

    if (!videoPath) {
      showStatus('错误：开启 WebRTC 房间前请先选择本地视频文件', 'error');
      return;
    }
  }

  try {
    setButtonStates(null, '启动中...', true, true);

    if (currentMode === 'webrtc') {
      const hashResult = await window.electronAPI.calculateFileHash(videoPath);
      if (!hashResult.success) {
        showStatus(`开启房间失败: 无法计算视频文件 hash: ${hashResult.error}`, 'error');
        resetButtonStates();
        return;
      }

      const playbackResult = await window.electronAPI.startPlayback(mpvPath, videoPath);
      if (!playbackResult.success) {
        showStatus(`开启房间失败: ${playbackResult.error}`, 'error');
        resetButtonStates();
        return;
      }

      const rtcResult = await window.electronAPI.hostWebRTCRoom(syncAddress, hashResult.fileHash, roomId, roomPassword, authToken);
      if (!rtcResult.success) {
        await window.electronAPI.closeRoom();
        showStatus(`开启房间失败: ${rtcResult.error}`, 'error');
        resetButtonStates();
        return;
      }

      isHosting = true;
      showStatus(`${playbackResult.message || '播放成功'} | WebRTC 房间已开启，房间号: ${rtcResult.roomId}`, 'success');
      startPlaybackStatusPolling();
      startWebRTCSyncBroadcast();

      if (lanSyncToggle && lanSyncToggle.checked && hasElectronAPIMethod('startLanSync')) {
        const lanResult = await window.electronAPI.startLanSync(hashResult.fileHash);
        if (lanResult.success) {
          lanSyncPort = lanResult.port;
          renderLanStatus({ lanPort: lanResult.port, lanClients: 0 });
        }
      }

      if (lanSyncToggle) {
        lanSyncToggle.disabled = true;
      }

      setButtonStates('连接并播放', '关闭房间', false, false);
      return;
    }

    const result = await window.electronAPI.hostRoom(mpvPath, videoPath);

    if (!result.success) {
      showStatus(`开启房间失败: ${result.error}`, 'error');
      resetButtonStates();
    } else {
      isHosting = true;
      showStatus(result.message || '房间已开启', 'success');
      startPlaybackStatusPolling();
      setButtonStates('连接并播放', '关闭房间', false, false);
    }
  } catch (error) {
    showStatus(`发生错误: ${error.message}`, 'error');
    resetButtonStates();
  }
});

/**
 * 启动时恢复已保存的配置。
 *
 * 只做回填与提示，不负责写入——配置写入统一由主进程（main.js）负责，
 * 这样持久化只有一个入口，渲染层不需要知道何时该存。
 */
async function restoreSavedConfig() {
  if (!hasElectronAPIMethod('getConfig')) {
    return;
  }

  let result;
  try {
    result = await window.electronAPI.getConfig();
  } catch (error) {
    return;
  }

  if (!result || result.success !== true || !result.config) {
    return;
  }

  const savedMpvPath = result.config.mpvPath;
  if (typeof savedMpvPath !== 'string' || savedMpvPath.trim().length === 0) {
    return;
  }

  if (!mpvPathInput.value.trim()) {
    mpvPathInput.value = savedMpvPath;
  }

  if (result.mpvPathValid === false) {
    showStatus(`已保存的 MPV 路径无效，请重新选择: ${savedMpvPath}`, 'error');
  }
}

updateConnectionModeUI();
restoreSavedConfig();

window.addEventListener('beforeunload', () => {
  stopPlaybackStatusPolling();
  stopWebRTCSyncBroadcast();
  closeWebRTCRoomSilently();
});
