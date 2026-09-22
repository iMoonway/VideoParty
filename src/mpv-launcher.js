const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { spawn, execFile } = require('child_process');

class MPVLauncher {
  static forceKillProcessTree(pid) {
    return new Promise((resolve) => {
      if (process.platform !== 'win32' || !Number.isInteger(pid) || pid <= 0) {
        resolve(false);
        return;
      }

      execFile('taskkill', ['/PID', String(pid), '/T', '/F'], (error) => {
        if (error) {
          resolve(false);
          return;
        }
        resolve(true);
      });
    });
  }

  static terminate(processHandle, timeoutMs = 2000) {
    return new Promise((resolve) => {
      if (!processHandle || typeof processHandle.kill !== 'function') {
        resolve(false);
        return;
      }

      if (processHandle.killed || processHandle.exitCode !== null) {
        resolve(true);
        return;
      }

      let settled = false;
      let exitTimeoutId = null;
      let finalizeTimeoutId = null;

      const finish = (result) => {
        if (settled) {
          return;
        }
        settled = true;
        processHandle.removeListener('exit', onExit);

        if (exitTimeoutId) {
          clearTimeout(exitTimeoutId);
          exitTimeoutId = null;
        }

        if (finalizeTimeoutId) {
          clearTimeout(finalizeTimeoutId);
          finalizeTimeoutId = null;
        }

        resolve(result);
      };

      const onExit = () => {
        finish(true);
      };

      processHandle.once('exit', onExit);

      try {
        processHandle.kill();
      } catch (error) {
        finish(false);
        return;
      }

      exitTimeoutId = setTimeout(() => {
        if (processHandle.killed || processHandle.exitCode !== null) {
          finish(true);
          return;
        }

        const pid = processHandle.pid;

        this.forceKillProcessTree(pid).finally(() => {
          try {
            processHandle.kill('SIGKILL');
          } catch (error) {
          }

          finalizeTimeoutId = setTimeout(() => {
            finish(processHandle.killed || processHandle.exitCode !== null);
          }, 300);
        });
      }, timeoutMs);
    });
  }

  static resolveLaunchExecutablePath(mpvPath) {
    if (!mpvPath || typeof mpvPath !== 'string') {
      return null;
    }

    const normalizedPath = mpvPath.toLowerCase();
    const isComPath = normalizedPath.endsWith('mpvnet.com');
    const isExePath = normalizedPath.endsWith('mpvnet.exe');

    if (isExePath) {
      return fs.existsSync(mpvPath) ? mpvPath : null;
    }

    if (isComPath) {
      const mpvExePath = path.join(path.dirname(mpvPath), 'mpvnet.exe');
      if (fs.existsSync(mpvExePath)) {
        return mpvExePath;
      }
      return fs.existsSync(mpvPath) ? mpvPath : null;
    }

    const mpvExePath = path.join(mpvPath, 'mpvnet.exe');
    const mpvComPath = path.join(mpvPath, 'mpvnet.com');

    if (fs.existsSync(mpvExePath)) {
      return mpvExePath;
    }

    if (fs.existsSync(mpvComPath)) {
      return mpvComPath;
    }

    return null;
  }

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
    const mpvExecutable = this.resolveLaunchExecutablePath(mpvPath) || this.resolveExecutablePath(mpvPath) || (isExecutablePath ? mpvPath : path.join(mpvPath, 'mpvnet.exe'));

    const pipeName = this.buildPipeName();
    const ipcServer = `--input-ipc-server=${pipeName}`;

    const args = [
      '--no-terminal',
      '--process-instance=multi',
      '--pause=yes',
      '--keep-open=yes',
      '--keep-open-pause=yes',
      // 关闭「打开单个文件时自动把整个父目录载入播放列表」的行为。
      // 两个参数都保留，以兼容不同版本的 mpv.net：
      //   - --auto-load-folder=no 是 mpv.net 专有选项，只从 mpvnet.conf / GUI 读取，
      //     命令行传入实际无效（且已被 mpv.net 标记废弃），保留仅为向后兼容。
      //   - --autocreate-playlist=no 是 mpv 核心选项，命令行有效，是真正生效的那个。
      //     mpv 核心默认值为 no，但 mpv.net 将其默认值改为 filter；若不显式关闭，
      //     打开位于多影片目录中的文件会把同目录媒体文件全部载入播放列表。
      '--auto-load-folder=no',
      '--autocreate-playlist=no',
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

  static buildPipeName() {
    const timestamp = Date.now();
    const pid = Number.isInteger(process.pid) && process.pid > 0 ? process.pid : 0;

    let randomPart;
    try {
      randomPart = crypto.randomBytes(4).toString('hex');
    } catch (error) {
      randomPart = Math.random().toString(16).slice(2, 10).padEnd(8, '0').slice(0, 8);
    }

    return `\\\\.\\pipe\\mpvsocket-${timestamp}-${pid}-${randomPart}`;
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
