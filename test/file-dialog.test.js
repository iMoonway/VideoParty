const {
  buildVideoFileDialogOptions,
  buildMPVDirectoryDialogOptions,
  extractSelectedPath
} = require('../src/file-dialog');

describe('FileDialog', () => {
  describe('buildVideoFileDialogOptions', () => {
    test('应该返回视频文件选择对话框配置', () => {
      const options = buildVideoFileDialogOptions();

      expect(options.properties).toEqual(['openFile']);
      expect(options.filters).toBeDefined();
      expect(options.filters[0].name).toBe('视频文件');
      expect(options.filters[0].extensions).toContain('mp4');
      expect(options.filters[1].extensions).toContain('*');
    });
  });

  describe('buildMPVDirectoryDialogOptions', () => {
    test('应该返回 MPV 目录选择对话框配置', () => {
      const options = buildMPVDirectoryDialogOptions();

      expect(options.properties).toEqual(['openDirectory']);
      expect(options.title).toContain('MPV');
    });
  });

  describe('extractSelectedPath', () => {
    test('应该返回选中的首个路径', () => {
      const selectedPath = extractSelectedPath({
        canceled: false,
        filePaths: ['D:\\Video\\movie.mp4', 'D:\\Video\\extra.mp4']
      });

      expect(selectedPath).toBe('D:\\Video\\movie.mp4');
    });

    test('应该在取消选择时返回 null', () => {
      const selectedPath = extractSelectedPath({
        canceled: true,
        filePaths: ['D:\\Video\\movie.mp4']
      });

      expect(selectedPath).toBeNull();
    });

    test('应该在 filePaths 为空时返回 null', () => {
      const selectedPath = extractSelectedPath({
        canceled: false,
        filePaths: []
      });

      expect(selectedPath).toBeNull();
    });

    test('应该在输入非法时返回 null', () => {
      expect(extractSelectedPath(null)).toBeNull();
      expect(extractSelectedPath({ canceled: false })).toBeNull();
    });
  });
});
