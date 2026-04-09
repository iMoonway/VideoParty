const fs = require('fs');
const path = require('path');
const { spawn } = require('child_process');

class MPVLauncher {
  static validatePath(mpvPath) {
    if (!mpvPath || typeof mpvPath !== 'string') {
      return false;
    }

    try {
      const mpvComPath = path.join(mpvPath, 'mpvnet.com');
      const mpvExePath = path.join(mpvPath, 'mpvnet.exe');
      return fs.existsSync(mpvComPath) || fs.existsSync(mpvExePath);
    } catch (error) {
      return false;
    }
  }

  static buildMPVCommand(mpvPath, videoPath = null) {
    const mpvComPath = path.join(mpvPath, 'mpvnet.com');
    const mpvExePath = path.join(mpvPath, 'mpvnet.exe');
    const mpvExecutable = fs.existsSync(mpvComPath) ? mpvComPath : mpvExePath;

    const pipeName = `\\\\.\\pipe\\mpvsocket-${Date.now()}`;
    const ipcServer = `--input-ipc-server=${pipeName}`;

    const args = [
      '--no-terminal',
      ipcServer
    ];

    if (videoPath) {
      args.push(videoPath);
    }

    return {
      command: mpvExecutable,
      args: args,
      pipeName: pipeName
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
