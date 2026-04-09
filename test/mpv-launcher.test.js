const MPVLauncher = require('../src/mpv-launcher');

describe('MPVLauncher', () => {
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
      expect(MPVLauncher.validatePath('C:\\NonExistent\\Path')).toBe(false);
    });

    test('应该拒绝不包含 mpvnet.exe 的路径', () => {
      expect(MPVLauncher.validatePath('C:\\Windows')).toBe(false);
    });
  });

  describe('buildMPVCommand', () => {
    test('应该正确构建启动命令', () => {
      const mpvPath = 'D:\\MPV';
      const videoPath = 'D:\\video.mp4';

      const cmd = MPVLauncher.buildMPVCommand(mpvPath, videoPath);
      
      expect(cmd.command).toContain('mpvnet.exe');
      expect(cmd.args.join(' ')).toContain('--input-ipc-server');
      expect(cmd.args.join(' ')).toContain('D:\\video.mp4');
      expect(cmd.pipeName).toMatch(/\\\\\.\\pipe\\mpvsocket-/);
    });

    test('应该正确处理无视频文件的情况', () => {
      const mpvPath = 'D:\\MPV';

      const cmd = MPVLauncher.buildMPVCommand(mpvPath);
      
      expect(cmd.command).toContain('mpvnet.exe');
      expect(cmd.args.join(' ')).toContain('--input-ipc-server');
      expect(cmd.pipeName).toMatch(/\\\\\.\\pipe\\mpvsocket-/);
    });

    test('应该使用 --no-terminal 参数', () => {
      const mpvPath = 'D:\\MPV';

      const cmd = MPVLauncher.buildMPVCommand(mpvPath);
      
      expect(cmd.args).toContain('--no-terminal');
    });
  });
});
