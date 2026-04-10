const path = require('path');
const fs = require('fs');
const MPVLauncher = require('../src/mpv-launcher');

describe('MPVLauncher', () => {
  let existsSyncSpy;

  beforeEach(() => {
    existsSyncSpy = jest.spyOn(fs, 'existsSync').mockReturnValue(false);
  });

  afterEach(() => {
    existsSyncSpy.mockRestore();
  });

  describe('validatePath', () => {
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

    test('应该支持直接传入 mpvnet 可执行文件路径', () => {
      const mpvExecutablePath = path.join('mock-tools', 'mpv', 'mpvnet.exe');
      existsSyncSpy.mockImplementation((targetPath) => targetPath === mpvExecutablePath);

      const cmd = MPVLauncher.buildMPVCommand(mpvExecutablePath);

      expect(cmd.command).toBe(mpvExecutablePath);
    });
  });
});
