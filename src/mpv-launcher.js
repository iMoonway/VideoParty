const fs = require('fs');
const path = require('path');
const { spawn } = require('child_process');

class MPVLauncher {
  static resolveExecutablePath(mpvPath) {
    if (!mpvPath || typeof mpvPath !== 'string') {
      return null;
    }

    const normalizedPath = mpvPath.toLowerCase();
    if (normalizedPath.endsWith('mpvnet.com') || normalizedPath.endsWith('mpvnet.exe')) {
      return fs.existsSync(mpvPath) ? mpvPath : null;
    }

    const mpvComPath = path.join(mpvPath, 'mpvnet.com');
    const mpvExePath = path.join(mpvPath, 'mpvnet.exe');

    if (fs.existsSync(mpvComPath)) {
      return mpvComPath;
    }

    if (fs.existsSync(mpvExePath)) {
      return mpvExePath;
    }

    return null;
  }

  static validatePath(mpvPath) {
    try {
      return Boolean(this.resolveExecutablePath(mpvPath));
    } catch (error) {
      return false;
    }
  }

  static buildMPVCommand(mpvPath, videoPath = null) {
    const normalizedPath = (typeof mpvPath === 'string') ? mpvPath.toLowerCase() : '';
    const isExecutablePath = normalizedPath.endsWith('mpvnet.com') || normalizedPath.endsWith('mpvnet.exe');
    const mpvExecutable = this.resolveExecutablePath(mpvPath) || (isExecutablePath ? mpvPath : path.join(mpvPath, 'mpvnet.exe'));

    const pipeName = `\\\\.\\pipe\\mpvsocket-${Date.now()}`;
    const ipcServer = `--input-ipc-server=${pipeName}`;

    const args = [
      '--no-terminal',
      '--pause=yes',
      ipcServer
    ];

    if (videoPath) {
      args.push(videoPath);
    }

    return {
      command: mpvExecutable,
      args,
      pipeName
    };
  }

  static async launch(mpvPath, videoPath = null) {
    return new Promise((resolve, reject) => {
      if (!this.validatePath(mpvPath)) {
        reject(new Error('MPV 路径无效'));
        return;
      }

      const { command, args, pipeName } = this.buildMPVCommand(mpvPath, videoPath);

      try {
        const mpvProcess = spawn(command, args, {
          stdio: ['ignore', 'pipe', 'pipe'],
          windowsHide: false
        });

        mpvProcess.stdout.on('data', (data) => {
          console.log('[MPV stdout]', data.toString());
        });

        mpvProcess.stderr.on('data', (data) => {
          console.error('[MPV stderr]', data.toString());
        });

        mpvProcess.on('error', (error) => {
          reject(new Error(`启动 MPV 失败: ${error.message}`));
        });

        mpvProcess.on('exit', (code, signal) => {
          console.log(`[MPVLauncher] MPV 进程退出: code=${code}, signal=${signal}`);
        });

        setTimeout(() => {
          resolve({ process: mpvProcess, pipeName });
        }, 3000);
      } catch (error) {
        reject(new Error(`启动 MPV 失败: ${error.message}`));
      }
    });
  }
}

module.exports = MPVLauncher;
