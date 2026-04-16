const videoPathInput = document.getElementById('videoPath');
const mpvPathInput = document.getElementById('mpvPath');
const syncAddressInput = document.getElementById('syncAddress');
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

const PLAYBACK_STATUS_REFRESH_INTERVAL = 3000;

let playbackStatusTimer = null;
let currentMode = 'lan';
let isHosting = false;
let isJoined = false;

window.electronAPI.onMainLog((type, message) => {
  console.log(`[Main Process] ${message}`);
  if (message.startsWith('[DEBUG]')) {
    showStatus(message.replace('[DEBUG] ', ''), 'info');
  }
});

window.electronAPI.onSyncStatus((status) => {
  renderSyncStatus(status);

  if (status && status.role === 'none' && status.message) {
    showStatus(status.message, 'info');
  }

  if (status && status.role === 'none' && (isHosting || isJoined)) {
    stopPlaybackStatusPolling();
    clearPlaybackStatus();
    resetButtonStates();
  }
});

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
    syncStatusDiv.textContent = `房主模式 | 端口: ${status.port} | 在线: ${status.clients}`;
  } else if (status.role === 'client') {
    syncStatusDiv.classList.add('active');
    syncStatusDiv.classList.add('client');
    syncStatusDiv.classList.remove('host');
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

function stopPlaybackStatusPolling() {
  if (playbackStatusTimer !== null) {
    clearInterval(playbackStatusTimer);
    playbackStatusTimer = null;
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
});

modeWebRTCButton.addEventListener('click', () => {
  if (currentMode === 'webrtc') return;
  currentMode = 'webrtc';
  modeWebRTCButton.classList.add('active');
  modeLANButton.classList.remove('active');
  syncAddressInput.disabled = true;
  syncAddressInput.value = '';
  showStatus('WebRTC 连接模式暂未开放', 'info');
});

chooseVideoPathButton.addEventListener('click', async () => {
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

  clearStatus();
  stopPlaybackStatusPolling();
  clearPlaybackStatus();

  if (currentMode === 'lan') {
    if (!syncAddress) {
      showStatus('错误：请输入房主 IP 地址，或使用"开启房间并播放"按钮创建房间', 'error');
      return;
    }
    if (!validateIPv4(syncAddress)) {
      showStatus('错误：IP 地址格式无效，请输入有效的 IPv4 地址（如 192.168.1.100 或 192.168.1.100:9876）', 'error');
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

  clearStatus();

  if (isHosting) {
    try {
      setButtonStates(null, '关闭中...', true, true);

      const result = await window.electronAPI.closeRoom();

      if (!result.success) {
        showStatus(`关闭房间失败: ${result.error}`, 'error');
        setButtonStates('连接并播放', '关闭房间', false, false);
        return;
      }

      stopPlaybackStatusPolling();
      clearPlaybackStatus();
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

  try {
    setButtonStates(null, '启动中...', true, true);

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

window.addEventListener('beforeunload', () => {
  stopPlaybackStatusPolling();
});
