const { app, BrowserWindow, ipcMain, dialog } = require('electron');
const path = require('path');
const MPVLauncher = require('./src/mpv-launcher');
const MPVClient = require('./src/mpv-client');
const { fetchPlaybackStatus } = require('./src/playback-status');
const {
  buildVideoFileDialogOptions,
  buildMPVDirectoryDialogOptions,
  extractSelectedPath,
  resolveDialogDirectory
} = require('./src/file-dialog');
const { createAppConfig } = require('./src/app-config');
const SyncServer = require('./src/sync-server');
const SyncClient = require('./src/sync-client');
const { calculateFileHash } = require('./src/file-hash');
const { createHostStatusReporter } = require('./src/host-sync-status');
const { buildPlaybackSyncPlan } = require('./src/playback-sync');
const { buildBrowserWindowIconOptions } = require('./src/app-icon');
const {
  buildBrowserWindowChromeOptions,
  applyWindowChrome
} = require('./src/window-chrome');

let mpvProcess = null;
let mpvClient = null;
let syncServer = null;
let syncClient = null;
let mainWindow = null;
let isMPVClosingByRequest = false;
let appConfig = null;

/**
 * 应用配置实例（惰性创建）。
 *
 * 目录取自 `app.getPath('userData')`（Windows 下即 %APPDATA%\VideoParty），
 * 而非硬编码 APPDATA，以便同时兼容 macOS / Linux 与便携版。
 */
function getAppConfig() {
  if (!appConfig) {
    appConfig = createAppConfig({ baseDir: app.getPath('userData') });
  }
  return appConfig;
}

/** 写入配置；失败只记日志，不影响播放主流程 */
function persistConfig(patch) {
  try {
    return getAppConfig().set(patch);
  } catch (error) {
    console.error('[AppConfig] 写入配置失败:', error.message);
    return null;
  }
}

async function cleanupMPV() {
  if (mpvClient) {
    mpvClient.disconnect();
    mpvClient = null;
  }

  if (mpvProcess) {
    const processToClose = mpvProcess;
    mpvProcess = null;
    isMPVClosingByRequest = true;
    try {
      await MPVLauncher.terminate(processToClose);
    } finally {
      isMPVClosingByRequest = false;
    }
  }
}

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 800,
    height: 650,
    ...buildBrowserWindowIconOptions(),
    ...buildBrowserWindowChromeOptions(),
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      // Preload needs access to local modules for the WebRTC client wrapper.
      sandbox: false,
      contextIsolation: true,
      nodeIntegration: false
    }
  });

  applyWindowChrome(mainWindow);

  mainWindow.loadFile('index.html');

  const originalLog = console.log;
  const originalError = console.error;

  console.log = function(...args) {
    originalLog.apply(console, args);
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.webContents.send('main-log', 'log', args.join(' '));
    }
  };

  console.error = function(...args) {
    originalError.apply(console, args);
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.webContents.send('main-log', 'error', args.join(' '));
    }
  };
}

app.whenReady().then(() => {
  createWindow();

  app.on('activate', function () {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on('window-all-closed', function () {
  cleanupSync();
  if (mpvClient) {
    mpvClient.disconnect();
    mpvClient = null;
  }
  if (mpvProcess) {
    mpvProcess.kill();
    mpvProcess = null;
  }
  if (process.platform !== 'darwin') app.quit();
});

function cleanupSync() {
  if (syncClient) {
    syncClient.disconnect();
    syncClient = null;
  }
  if (syncServer) {
    syncServer.destroy();
    syncServer = null;
  }
}

function sendSyncStatus(status) {
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.webContents.send('sync-status', status);
  }
}

function startSyncBroadcast() {
  if (!syncServer || !mpvClient) return;

  const interval = setInterval(async () => {
    if (!syncServer || !mpvClient) {
      clearInterval(interval);
      return;
    }

    try {
      const [timePos, paused, duration] = await Promise.all([
        mpvClient.getProperty('time-pos').catch(() => null),
        mpvClient.getProperty('pause').catch(() => null),
        mpvClient.getProperty('duration').catch(() => null)
      ]);

      syncServer.broadcast({
        type: 'sync',
        timePos,
        paused,
        duration,
        ts: Date.now()
      });
    } catch {}
  }, 1000);
}

async function applySyncFromHost(data) {
  if (!mpvClient || !data) return;

  let localTimePos = null;
  if (typeof data.timePos === 'number') {
    try {
      localTimePos = await mpvClient.getProperty('time-pos');
    } catch {}
  }

  const syncPlan = buildPlaybackSyncPlan(data, { localTimePos });

  try {
    if (typeof syncPlan.seekTimePos === 'number') {
      await mpvClient.sendCommand('seek', [syncPlan.seekTimePos, 'absolute']);
    }
    if (typeof syncPlan.paused === 'boolean') {
      await mpvClient.sendCommand('set_property', ['pause', syncPlan.paused]);
    }
  } catch {}
}

async function showOpenDialogForEvent(event, options) {
  const senderWindow = BrowserWindow.fromWebContents(event.sender);
  if (senderWindow) {
    return dialog.showOpenDialog(senderWindow, options);
  }
  return dialog.showOpenDialog(options);
}

async function launchMPV(mpvPath, videoPath) {
  if (!MPVLauncher.validatePath(mpvPath)) {
    return { success: false, error: 'MPV 路径无效或未找到 mpvnet.com/mpvnet.exe' };
  }

  await cleanupMPV();

  const { process: launchedProcess, pipeName } = await MPVLauncher.launch(mpvPath, videoPath);
  mpvProcess = launchedProcess;

  launchedProcess.once('exit', () => {
    if (mpvProcess !== launchedProcess) {
      return;
    }

    mpvProcess = null;
    if (mpvClient) {
      mpvClient.disconnect();
      mpvClient = null;
    }

    cleanupSync();

    if (!isMPVClosingByRequest) {
      sendSyncStatus({ role: 'none', message: 'MPV 已关闭，房间连接已断开' });
    }
  });

  mpvClient = new MPVClient();

  let connected = false;
  const maxRetries = 5;
  for (let i = 0; i < maxRetries; i++) {
    try {
      await mpvClient.connect('127.0.0.1', pipeName);
      connected = true;
      break;
    } catch (error) {
      if (i < maxRetries - 1) {
        await new Promise(resolve => setTimeout(resolve, 1000));
      }
    }
  }

  if (!connected) {
    return { success: false, error: '无法连接到 MPV，请检查 MPV 是否正常启动' };
  }

  const title = await mpvClient.getMediaTitle();

  // 启动成功才回写路径，以覆盖「手动输入路径」的场景
  persistConfig({ mpvPath });

  return { success: true, title };
}

ipcMain.handle('get-config', async () => {
  try {
    const config = getAppConfig().getAll();
    return {
      success: true,
      config,
      // 供渲染层判断是否需要提示「保存的路径已失效，请重新选择」
      mpvPathValid: config.mpvPath ? MPVLauncher.validatePath(config.mpvPath) : null
    };
  } catch (error) {
    return { success: false, error: error.message };
  }
});

ipcMain.handle('save-config', async (event, patch) => {
  try {
    return { success: true, config: getAppConfig().set(patch || {}) };
  } catch (error) {
    return { success: false, error: error.message };
  }
});

ipcMain.handle('select-video-file', async (event) => {
  try {
    const result = await showOpenDialogForEvent(event, buildVideoFileDialogOptions({
      defaultPath: getAppConfig().get('lastVideoDir')
    }));
    const selectedPath = extractSelectedPath(result);

    if (selectedPath) {
      persistConfig({ lastVideoDir: resolveDialogDirectory(selectedPath) });
    }

    return {
      canceled: result.canceled,
      path: selectedPath
    };
  } catch (error) {
    return { canceled: true, path: null, error: error.message };
  }
});

ipcMain.handle('select-mpv-directory', async (event) => {
  try {
    const result = await showOpenDialogForEvent(event, buildMPVDirectoryDialogOptions({
      defaultPath: getAppConfig().get('lastMpvDir')
    }));
    const selectedPath = extractSelectedPath(result);

    if (selectedPath) {
      persistConfig({
        mpvPath: selectedPath,
        lastMpvDir: resolveDialogDirectory(selectedPath)
      });
    }

    return {
      canceled: result.canceled,
      path: selectedPath
    };
  } catch (error) {
    return { canceled: true, path: null, error: error.message };
  }
});

ipcMain.handle('start-playback', async (event, mpvPath, videoPath) => {
  try {
    const result = await launchMPV(mpvPath, videoPath);
    if (!result.success) return result;

    return {
      success: true,
      title: result.title,
      message: result.title ? `播放成功: ${result.title}` : '播放成功'
    };
  } catch (error) {
    return { success: false, error: error.message };
  }
});

ipcMain.handle('calculate-file-hash', async (event, videoPath) => {
  try {
    const fileHash = await calculateFileHash(videoPath);
    return {
      success: true,
      fileHash
    };
  } catch (error) {
    return {
      success: false,
      error: error.message
    };
  }
});

ipcMain.handle('apply-playback-sync', async (event, syncState) => {
  try {
    await applySyncFromHost(syncState);
    return { success: true };
  } catch (error) {
    return {
      success: false,
      error: error.message
    };
  }
});

ipcMain.handle('host-room', async (event, mpvPath, videoPath) => {
  try {
    if (!videoPath) {
      return { success: false, error: '开启房间前请先选择本地视频文件' };
    }

    let localFileHash;
    try {
      localFileHash = await calculateFileHash(videoPath);
    } catch (error) {
      return { success: false, error: `无法计算视频文件 hash: ${error.message}` };
    }

    const mpvResult = await launchMPV(mpvPath, videoPath);
    if (!mpvResult.success) return mpvResult;

    cleanupSync();

    syncServer = new SyncServer({ port: 0, hostFileHash: localFileHash });
    await new Promise((resolve) => {
      syncServer.start(resolve);
    });

    const activeSyncServer = syncServer;
    const reportHostStatus = createHostStatusReporter(activeSyncServer, sendSyncStatus, () => syncServer);

    activeSyncServer.on('client-joined', reportHostStatus);
    activeSyncServer.on('client-left', reportHostStatus);

    startSyncBroadcast();

    const titleMsg = mpvResult.title ? `播放成功: ${mpvResult.title}` : '播放成功';
    return {
      success: true,
      title: mpvResult.title,
      message: `${titleMsg} | 房间已开启，端口: ${syncServer.port}`
    };
  } catch (error) {
    return { success: false, error: error.message };
  }
});

ipcMain.handle('join-room', async (event, mpvPath, videoPath, hostAddress) => {
  try {
    if (!hostAddress) {
      return { success: false, error: '请输入房主 IP 地址' };
    }

    if (!videoPath) {
      return { success: false, error: '加入房间前请先选择本地视频文件' };
    }

    let localFileHash;
    try {
      localFileHash = await calculateFileHash(videoPath);
    } catch (error) {
      return { success: false, error: `无法计算视频文件 hash: ${error.message}` };
    }

    cleanupSync();

    syncClient = new SyncClient();

    const [host, portStr] = hostAddress.split(':');
    const port = portStr ? parseInt(portStr, 10) : 9876;

    if (!Number.isInteger(port) || port <= 0 || port > 65535) {
      cleanupSync();
      return { success: false, error: '房主端口无效' };
    }

    await new Promise((resolve, reject) => {
      let settled = false;
      const timer = setTimeout(() => {
        if (settled) return;
        settled = true;
        reject(new Error('连接房主超时'));
      }, 5000);

      const started = syncClient.connect(host, port, () => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        resolve();
      });

      if (started === false) {
        settled = true;
        clearTimeout(timer);
        reject(new Error('同步连接已存在，请稍后重试'));
      }
    });

    const hashVerifyResult = await syncClient.verifyFileHash(localFileHash, 5000);
    if (!hashVerifyResult.matched) {
      cleanupSync();
      return { success: false, error: '影片文件不一致，无法加入房间' };
    }

    const mpvResult = await launchMPV(mpvPath, videoPath);
    if (!mpvResult.success) {
      cleanupSync();
      return mpvResult;
    }

    syncClient.on('disconnected', () => {
      sendSyncStatus({ role: 'none', message: '与房主的连接已断开' });
    });

    syncClient.on('message', async (data) => {
      if (data.type === 'sync') {
        await applySyncFromHost(data);
      }
    });

    sendSyncStatus({ role: 'client', host: `${host}:${port}` });

    const titleMsg = mpvResult.title ? `播放成功: ${mpvResult.title}` : '播放成功';
    return {
      success: true,
      title: mpvResult.title,
      message: `${titleMsg} | 已连接到 ${host}:${port}`,
      syncRole: 'client'
    };
  } catch (error) {
    cleanupSync();
    return { success: false, error: error.message };
  }
});

ipcMain.handle('stop-sync', async () => {
  cleanupSync();
  sendSyncStatus({ role: 'none', message: '' });
  return { success: true };
});

ipcMain.handle('close-room', async () => {
  try {
    cleanupSync();
    await cleanupMPV();

    const message = '房间已关闭，MPV 已断开';
    sendSyncStatus({ role: 'none', message: '' });
    return { success: true, message };
  } catch (error) {
    return { success: false, error: error.message };
  }
});

ipcMain.handle('get-playback-status', async () => {
  try {
    const status = await fetchPlaybackStatus(mpvClient);
    return {
      success: true,
      status
    };
  } catch (error) {
    return {
      success: false,
      error: error.message
    };
  }
});

ipcMain.handle('start-lan-sync', async (event, hostFileHash) => {
  try {
    if (syncServer) {
      syncServer.destroy();
      syncServer = null;
    }

    syncServer = new SyncServer({ port: 0, hostFileHash });
    await new Promise((resolve) => {
      syncServer.start(resolve);
    });

    const activeSyncServer = syncServer;
    const reportHostStatus = createHostStatusReporter(activeSyncServer, sendSyncStatus, () => syncServer);

    activeSyncServer.on('client-joined', reportHostStatus);
    activeSyncServer.on('client-left', reportHostStatus);

    startSyncBroadcast();

    return { success: true, port: syncServer.port };
  } catch (error) {
    return { success: false, error: error.message };
  }
});

ipcMain.handle('stop-lan-sync', async () => {
  try {
    if (syncServer) {
      syncServer.destroy();
      syncServer = null;
    }
    return { success: true };
  } catch (error) {
    return { success: false, error: error.message };
  }
});
