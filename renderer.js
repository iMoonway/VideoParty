const videoPathInput = document.getElementById('videoPath');
const mpvPathInput = document.getElementById('mpvPath');
const chooseVideoPathButton = document.getElementById('chooseVideoPath');
const chooseMPVPathButton = document.getElementById('chooseMPVPath');
const startPlayButton = document.getElementById('startPlay');
const statusDiv = document.getElementById('status');

window.electronAPI.onMainLog((type, message) => {
  console.log(`[Main Process] ${message}`);
  if (message.startsWith('[DEBUG]')) {
    showStatus(message.replace('[DEBUG] ', ''), 'info');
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

  clearStatus();

  if (!mpvPath) {
    showStatus('错误：MPV 播放器路径不能为空', 'error');
    return;
  }

  try {
    startPlayButton.disabled = true;
    startPlayButton.textContent = '启动中...';

    const result = await window.electronAPI.startPlayback(mpvPath, videoPath);

    if (!result.success) {
      showStatus(`启动失败: ${result.error}`, 'error');
    } else if (result.message) {
      showStatus(result.message, result.title ? 'success' : 'info');
    } else {
      showStatus('播放成功', 'success');
    }
  } catch (error) {
    showStatus(`发生错误: ${error.message}`, 'error');
  } finally {
    startPlayButton.disabled = false;
    startPlayButton.textContent = '启动播放';
  }
});
