const path = require('path');
const fs = require('fs');
const EventEmitter = require('events');
const MPVLauncher = require('../src/mpv-launcher');

function loadEnvConfig() {
  if (process.env.TEST_MPV_PATH && process.env.TEST_VIDEO_PATH) {
    return { mpvPath: process.env.TEST_MPV_PATH, videoPath: process.env.TEST_VIDEO_PATH };
  }

  const envPath = path.join(__dirname, '..', 'eval_file', '.env');
  if (!fs.existsSync(envPath)) {
    return { mpvPath: null, videoPath: null };
  }

  const envContent = fs.readFileSync(envPath, 'utf-8');
  const config = {};
  envContent.split('\n').forEach(line => {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) return;
    const match = trimmed.match(/^(\w+)\s*=\s*"?([^"]*)"?/);
    if (match) {
      config[match[1]] = match[2];
    }
  });

  return {
    mpvPath: config.TEST_MPV_PATH || null,
    videoPath: config.TEST_VIDEO_PATH || null
  };
}

const { mpvPath: TEST_MPV_PATH, videoPath: TEST_VIDEO_PATH } = loadEnvConfig();

function shouldRunIntegration() {
  return !!(TEST_MPV_PATH && TEST_VIDEO_PATH &&
    fs.existsSync(TEST_MPV_PATH) && fs.existsSync(TEST_VIDEO_PATH));
}

function describeIntegration(description, fn) {
  if (shouldRunIntegration()) {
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
    let launchedProcess;

    afterEach(() => {
      if (launchedProcess && !launchedProcess.killed) {
        launchedProcess.kill();
      }
    });

    test('应该成功启动 MPV 进程（无视频）', async () => {
      const result = await MPVLauncher.launch(TEST_MPV_PATH);

      expect(result.process).toBeDefined();
      expect(result.process.pid).toBeGreaterThan(0);
      expect(result.pipeName).toMatch(/\\\.\\pipe\\mpvsocket-/);
      launchedProcess = result.process;
    }, 10000);

    test('应该成功启动 MPV 进程并加载视频', async () => {
      const result = await MPVLauncher.launch(TEST_MPV_PATH, TEST_VIDEO_PATH);

      expect(result.process).toBeDefined();
      expect(result.process.pid).toBeGreaterThan(0);
      expect(result.pipeName).toMatch(/\\\.\\pipe\\mpvsocket-/);
      launchedProcess = result.process;
    }, 10000);

    test('应该在 MPV 路径无效时拒绝', async () => {
      await expect(MPVLauncher.launch('invalid-path')).rejects.toThrow('MPV 路径无效');
    });
  });
});
