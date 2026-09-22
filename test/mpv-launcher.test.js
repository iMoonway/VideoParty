const path = require('path');
const fs = require('fs');
const EventEmitter = require('events');
const MPVLauncher = require('../src/mpv-launcher');
const MPVClient = require('../src/mpv-client');

const { loadEnvConfig, shouldRunIntegration } = require('./test-env');

const { mpvPath: TEST_MPV_PATH, videoPath: TEST_VIDEO_PATH } = loadEnvConfig();

function describeIntegration(description, fn) {
  if (shouldRunIntegration({ mpvPath: TEST_MPV_PATH, videoPath: TEST_VIDEO_PATH })) {
    describe(description, fn);
  } else {
    describe.skip(description + ' (需要设置 TEST_MPV_PATH 和 TEST_VIDEO_PATH 环境变量)', fn);
  }
}

describe('MPVLauncher', () => {
  describe('validatePath', () => {
    let existsSyncSpy;

    beforeEach(() => {
      existsSyncSpy = jest.spyOn(fs, 'existsSync').mockReturnValue(false);
    });

    afterEach(() => {
      existsSyncSpy.mockRestore();
    });

    test('应该拒绝空路径', () => {
      expect(MPVLauncher.validatePath('')).toBe(false);
      expect(MPVLauncher.validatePath(null)).toBe(false);
      expect(MPVLauncher.validatePath(undefined)).toBe(false);
    });

    test('应该拒绝非字符串类型', () => {
      expect(MPVLauncher.validatePath(123)).toBe(false);
      expect(MPVLauncher.validatePath({})).toBe(false);
    });

    test('应该拒绝不存在的路径', () => {
      expect(MPVLauncher.validatePath('non-existent-dir')).toBe(false);
    });

    test('应该接受包含 mpvnet.exe 的目录', () => {
      const mpvDirPath = path.join('mock-tools', 'mpv');

      existsSyncSpy.mockImplementation((targetPath) => {
        return targetPath === path.join(mpvDirPath, 'mpvnet.exe');
      });

      expect(MPVLauncher.validatePath(mpvDirPath)).toBe(true);
    });

    test('应该接受 mpvnet 可执行文件路径', () => {
      const mpvExecutablePath = path.join('mock-tools', 'mpv', 'mpvnet.com');

      existsSyncSpy.mockImplementation((targetPath) => targetPath === mpvExecutablePath);

      expect(MPVLauncher.validatePath(mpvExecutablePath)).toBe(true);
    });
  });

  describe('buildMPVCommand', () => {
    test('应该正确构建启动命令（有视频）', () => {
      const mpvDirPath = path.join('mock-tools', 'mpv');
      const videoFilePath = path.join('media', 'sample.mp4');

      const cmd = MPVLauncher.buildMPVCommand(mpvDirPath, videoFilePath);

      expect(cmd.command).toContain('mpvnet.exe');
      expect(cmd.args.join(' ')).toContain('--input-ipc-server');
      expect(cmd.args).toContain(videoFilePath);
      expect(cmd.pipeName).toMatch(/\\\.\\pipe\\mpvsocket-/);
    });

    test('应该正确处理无视频文件的情况', () => {
      const mpvDirPath = path.join('mock-tools', 'mpv');

      const cmd = MPVLauncher.buildMPVCommand(mpvDirPath);

      expect(cmd.command).toContain('mpvnet.exe');
      expect(cmd.args.join(' ')).toContain('--input-ipc-server');
      expect(cmd.pipeName).toMatch(/\\\.\\pipe\\mpvsocket-/);
    });

    test('应该使用 --no-terminal 参数', () => {
      const mpvDirPath = path.join('mock-tools', 'mpv');

      const cmd = MPVLauncher.buildMPVCommand(mpvDirPath);

      expect(cmd.args).toContain('--no-terminal');
    });

    test('应该使用 --pause=yes 参数', () => {
      const mpvDirPath = path.join('mock-tools', 'mpv');

      const cmd = MPVLauncher.buildMPVCommand(mpvDirPath);

      expect(cmd.args).toContain('--pause=yes');
    });

    test('应该使用 --keep-open=yes 参数以在播放完成后暂停', () => {
      const mpvDirPath = path.join('mock-tools', 'mpv');

      const cmd = MPVLauncher.buildMPVCommand(mpvDirPath);

      expect(cmd.args).toContain('--keep-open=yes');
    });

    test('应该使用 --keep-open-pause=yes 参数以在播放结束后保持暂停状态', () => {
      const mpvDirPath = path.join('mock-tools', 'mpv');

      const cmd = MPVLauncher.buildMPVCommand(mpvDirPath);

      expect(cmd.args).toContain('--keep-open-pause=yes');
    });

    test('应该使用 --auto-load-folder=no 参数以禁用自动加载同目录文件', () => {
      const mpvDirPath = path.join('mock-tools', 'mpv');

      const cmd = MPVLauncher.buildMPVCommand(mpvDirPath);

      expect(cmd.args).toContain('--auto-load-folder=no');
    });

    // 背景：`--auto-load-folder` 是 mpv.net 专有选项，只从 mpvnet.conf / GUI 读取，
    // 命令行传入无效（且已被 mpv.net 标记废弃）。实测：仅传该参数时，
    // 打开含 286 个文件的目录依然会载入 150 项播放列表（与不传任何参数等价）。
    // 真正生效的是 mpv 核心选项 --autocreate-playlist=no。
    test('应该使用 --autocreate-playlist=no 参数以真正禁用目录自动加载', () => {
      const mpvDirPath = path.join('mock-tools', 'mpv');

      const cmd = MPVLauncher.buildMPVCommand(mpvDirPath);

      expect(cmd.args).toContain('--autocreate-playlist=no');
    });

    test('禁用目录自动加载时应同时保留两个参数（新旧 mpv.net 兼容）', () => {
      const mpvDirPath = path.join('mock-tools', 'mpv');

      const cmd = MPVLauncher.buildMPVCommand(mpvDirPath);

      expect(cmd.args).toContain('--auto-load-folder=no');
      expect(cmd.args).toContain('--autocreate-playlist=no');
    });

    test('应该使用 --process-instance=multi 参数以强制创建独立 mpv.net 进程', () => {
      const mpvDirPath = path.join('mock-tools', 'mpv');

      const cmd = MPVLauncher.buildMPVCommand(mpvDirPath);

      expect(cmd.args).toContain('--process-instance=multi');
    });

    test('应该支持直接传入 mpvnet 可执行文件路径', () => {
      const mpvExecutablePath = path.join('mock-tools', 'mpv', 'mpvnet.exe');
      const existsSyncSpy = jest.spyOn(fs, 'existsSync').mockImplementation((targetPath) => targetPath === mpvExecutablePath);

      const cmd = MPVLauncher.buildMPVCommand(mpvExecutablePath);

      expect(cmd.command).toBe(mpvExecutablePath);
      existsSyncSpy.mockRestore();
    });

    test('目录同时存在 com/exe 时应优先使用 mpvnet.exe 启动', () => {
      const mpvDirPath = path.join('mock-tools', 'mpv');
      const mpvExePath = path.join(mpvDirPath, 'mpvnet.exe');
      const mpvComPath = path.join(mpvDirPath, 'mpvnet.com');
      const existsSyncSpy = jest.spyOn(fs, 'existsSync').mockImplementation((targetPath) => {
        return targetPath === mpvExePath || targetPath === mpvComPath;
      });

      const cmd = MPVLauncher.buildMPVCommand(mpvDirPath);

      expect(cmd.command).toBe(mpvExePath);
      existsSyncSpy.mockRestore();
    });

    test('传入 mpvnet.com 时若同目录存在 exe 应切换为 exe 启动', () => {
      const mpvComPath = path.join('mock-tools', 'mpv', 'mpvnet.com');
      const mpvExePath = path.join('mock-tools', 'mpv', 'mpvnet.exe');
      const existsSyncSpy = jest.spyOn(fs, 'existsSync').mockImplementation((targetPath) => {
        return targetPath === mpvComPath || targetPath === mpvExePath;
      });

      const cmd = MPVLauncher.buildMPVCommand(mpvComPath);

      expect(cmd.command).toBe(mpvExePath);
      existsSyncSpy.mockRestore();
    });

    test('应该生成包含时间戳、pid 和随机串的管道名', () => {
      const mpvDirPath = path.join('mock-tools', 'mpv');

      const cmd = MPVLauncher.buildMPVCommand(mpvDirPath);

      const prefix = '\\\\.\\pipe\\mpvsocket-';
      expect(cmd.pipeName.startsWith(prefix)).toBe(true);

      const suffix = cmd.pipeName.slice(prefix.length);
      const [timestampPart, pidPart, randomPart] = suffix.split('-');

      expect(timestampPart).toMatch(/^\d+$/);
      expect(pidPart).toBe(String(process.pid));
      expect(randomPart).toMatch(/^[a-f0-9]{8}$/);
    });
  });

  describe('resolveExecutablePath', () => {
    let existsSyncSpy;

    beforeEach(() => {
      existsSyncSpy = jest.spyOn(fs, 'existsSync').mockReturnValue(false);
    });

    afterEach(() => {
      existsSyncSpy.mockRestore();
    });

    test('应该优先返回 mpvnet.com', () => {
      const mpvDirPath = path.join('mock-tools', 'mpv');
      existsSyncSpy.mockImplementation((targetPath) => {
        return targetPath === path.join(mpvDirPath, 'mpvnet.com') ||
               targetPath === path.join(mpvDirPath, 'mpvnet.exe');
      });

      expect(MPVLauncher.resolveExecutablePath(mpvDirPath)).toBe(path.join(mpvDirPath, 'mpvnet.com'));
    });

    test('应该在无 com 时返回 mpvnet.exe', () => {
      const mpvDirPath = path.join('mock-tools', 'mpv');
      existsSyncSpy.mockImplementation((targetPath) => {
        return targetPath === path.join(mpvDirPath, 'mpvnet.exe');
      });

      expect(MPVLauncher.resolveExecutablePath(mpvDirPath)).toBe(path.join(mpvDirPath, 'mpvnet.exe'));
    });

    test('应该在两个都不存在时返回 null', () => {
      expect(MPVLauncher.resolveExecutablePath('non-existent')).toBeNull();
    });

    test('应该直接返回已验证的可执行文件路径', () => {
      const mpvExePath = path.join('mock-tools', 'mpv', 'mpvnet.exe');
      existsSyncSpy.mockImplementation((targetPath) => targetPath === mpvExePath);

      expect(MPVLauncher.resolveExecutablePath(mpvExePath)).toBe(mpvExePath);
    });
  });

  describe('terminate', () => {
    test('应该在进程退出后返回 true', async () => {
      const processHandle = new EventEmitter();
      processHandle.killed = false;
      processHandle.exitCode = null;
      processHandle.kill = jest.fn(() => {
        processHandle.killed = true;
        setImmediate(() => {
          processHandle.emit('exit', 0, null);
        });
      });

      await expect(MPVLauncher.terminate(processHandle, 50)).resolves.toBe(true);
      expect(processHandle.kill).toHaveBeenCalledTimes(1);
    });

    test('应该在进程已退出时直接返回 true', async () => {
      const processHandle = new EventEmitter();
      processHandle.killed = false;
      processHandle.exitCode = 0;
      processHandle.kill = jest.fn();

      await expect(MPVLauncher.terminate(processHandle, 50)).resolves.toBe(true);
      expect(processHandle.kill).not.toHaveBeenCalled();
    });

    test('应该在无效进程句柄时返回 false', async () => {
      await expect(MPVLauncher.terminate(null, 50)).resolves.toBe(false);
    });
  });

  describeIntegration('Integration: launch', () => {
    let launchedProcesses;
    let clients;

    beforeEach(() => {
      launchedProcesses = [];
      clients = [];
    });

    afterEach(async () => {
      for (const client of clients) {
        client.disconnect();
      }

      await Promise.all(launchedProcesses.map((processHandle) => MPVLauncher.terminate(processHandle)));
    });

    async function connectWithRetry(pipeName, maxRetries = 15, delayMs = 1000) {
      for (let i = 0; i < maxRetries; i++) {
        const client = new MPVClient();

        try {
          await client.connect(null, pipeName);
          return client;
        } catch (error) {
          client.disconnect();

          if (i === maxRetries - 1) {
            throw error;
          }

          await new Promise((resolve) => setTimeout(resolve, delayMs));
        }
      }
    }

    test('应该成功启动 MPV 进程（无视频）', async () => {
      const result = await MPVLauncher.launch(TEST_MPV_PATH);

      expect(result.process).toBeDefined();
      expect(result.process.pid).toBeGreaterThan(0);
      expect(result.pipeName).toMatch(/\\\.\\pipe\\mpvsocket-/);
      launchedProcesses.push(result.process);
    }, 10000);

    test('应该成功启动 MPV 进程并加载视频', async () => {
      const result = await MPVLauncher.launch(TEST_MPV_PATH, TEST_VIDEO_PATH);

      expect(result.process).toBeDefined();
      expect(result.process.pid).toBeGreaterThan(0);
      expect(result.pipeName).toMatch(/\\\.\\pipe\\mpvsocket-/);
      launchedProcesses.push(result.process);
    }, 10000);

    test('应该为连续启动的两个实例创建不同的 mpv.net 进程和 IPC 管道', async () => {
      const first = await MPVLauncher.launch(TEST_MPV_PATH, TEST_VIDEO_PATH);
      const second = await MPVLauncher.launch(TEST_MPV_PATH, TEST_VIDEO_PATH);

      launchedProcesses.push(first.process, second.process);

      expect(first.process.pid).toBeGreaterThan(0);
      expect(second.process.pid).toBeGreaterThan(0);
      expect(first.process.pid).not.toBe(second.process.pid);
      expect(first.pipeName).not.toBe(second.pipeName);

      const firstClient = await connectWithRetry(first.pipeName);
      const secondClient = await connectWithRetry(second.pipeName);
      clients.push(firstClient, secondClient);

      const [firstPaused, secondPaused] = await Promise.all([
        firstClient.getProperty('pause'),
        secondClient.getProperty('pause')
      ]);

      expect(typeof firstPaused).toBe('boolean');
      expect(typeof secondPaused).toBe('boolean');
    }, 30000);

    test('应该在 MPV 路径无效时拒绝', async () => {
      await expect(MPVLauncher.launch('invalid-path')).rejects.toThrow('MPV 路径无效');
    });
  });
});
