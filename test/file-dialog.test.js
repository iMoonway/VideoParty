const path = require('path');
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
    test('应该返回 MPV 路径选择对话框配置', () => {
      const options = buildMPVDirectoryDialogOptions();

      expect(options.properties).toEqual(['openDirectory', 'openFile']);
      expect(options.title).toContain('MPV');
      expect(options.filters[0].extensions).toContain('exe');
      expect(options.filters[0].extensions).toContain('com');
    });
  });

  describe('extractSelectedPath', () => {
    test('应该返回选中的首个路径', () => {
      const firstSelectedPath = path.join('videos', 'movie.mp4');
      const secondSelectedPath = path.join('videos', 'extra.mp4');

      const selectedPath = extractSelectedPath({
        canceled: false,
        filePaths: [firstSelectedPath, secondSelectedPath]
      });

      expect(selectedPath).toBe(firstSelectedPath);
    });

    test('应该在取消选择时返回 null', () => {
      const selectedPath = extractSelectedPath({
        canceled: true,
        filePaths: [path.join('videos', 'movie.mp4')]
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
