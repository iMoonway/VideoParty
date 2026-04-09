const { app, BrowserWindow, ipcMain } = require('electron');
const path = require('path');
const MPVLauncher = require('./src/mpv-launcher');
const MPVClient = require('./src/mpv-client');

let mpvProcess = null;
let mpvClient = null;

function createWindow() {
  const mainWindow = new BrowserWindow({
    width: 800,
    height: 600,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false
    }
  });

  mainWindow.loadFile('index.html');
  mainWindow.webContents.openDevTools();

  const originalLog = console.log;
  const originalError = console.error;

  console.log = function(...args) {
    originalLog.apply(console, args);
    mainWindow.webContents.send('main-log', 'log', args.join(' '));
  };

  console.error = function(...args) {
    originalError.apply(console, args);
    mainWindow.webContents.send('main-log', 'error', args.join(' '));
  };
}

app.whenReady().then(() => {
  createWindow();

  app.on('activate', function () {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on('window-all-closed', function () {
  if (mpvClient) {
    mpvClient.disconnect();
  }
  if (process.platform !== 'darwin') app.quit();
});

ipcMain.handle('start-playback', async (event, mpvPath, videoPath) => {
  try {
    if (!MPVLauncher.validatePath(mpvPath)) {
      return { success: false, error: 'MPV 路径无效或未找到 mpvnet.exe' };
    }

    const { process: launchedProcess, pipeName } = await MPVLauncher.launch(mpvPath, videoPath);
    mpvProcess = launchedProcess;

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
    if (videoPath) {
      return {
        success: true,
        title: title,
        message: title ? `播放成功: ${title}` : '播放成功'
      };
    } else {
      return {
        success: true,
        title: title,
        message: title ? `当前播放: ${title}` : 'MPV 当前未播放任何媒体'
      };
    }
  } catch (error) {
    return { success: false, error: error.message };
  }
});
