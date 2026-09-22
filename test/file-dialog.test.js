const path = require('path');
const {
  buildVideoFileDialogOptions,
  buildMPVDirectoryDialogOptions,
  extractSelectedPath,
  resolveDialogDirectory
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

  // Electron 43 起，dialog 方法未传 defaultPath 时会固定打开 Downloads，
  // 且操作系统不再记忆上次目录。因此需要由应用自己维护「上次目录」。
  describe('defaultPath 透传', () => {
    const moviesDir = path.join('D:', 'movies');

    test('未提供 defaultPath 时不包含该字段（视频文件对话框）', () => {
      expect(buildVideoFileDialogOptions()).not.toHaveProperty('defaultPath');
      expect(buildVideoFileDialogOptions({})).not.toHaveProperty('defaultPath');
    });

    test('提供 defaultPath 时透传（视频文件对话框）', () => {
      expect(buildVideoFileDialogOptions({ defaultPath: moviesDir }).defaultPath).toBe(moviesDir);
    });

    test('空白或非字符串 defaultPath 被忽略（视频文件对话框）', () => {
      expect(buildVideoFileDialogOptions({ defaultPath: '   ' })).not.toHaveProperty('defaultPath');
      expect(buildVideoFileDialogOptions({ defaultPath: 42 })).not.toHaveProperty('defaultPath');
      expect(buildVideoFileDialogOptions({ defaultPath: null })).not.toHaveProperty('defaultPath');
    });

    test('未提供 defaultPath 时不包含该字段（MPV 路径对话框）', () => {
      expect(buildMPVDirectoryDialogOptions()).not.toHaveProperty('defaultPath');
      expect(buildMPVDirectoryDialogOptions({})).not.toHaveProperty('defaultPath');
    });

    test('提供 defaultPath 时透传（MPV 路径对话框）', () => {
      expect(buildMPVDirectoryDialogOptions({ defaultPath: moviesDir }).defaultPath).toBe(moviesDir);
    });

    test('空白或非字符串 defaultPath 被忽略（MPV 路径对话框）', () => {
      expect(buildMPVDirectoryDialogOptions({ defaultPath: '   ' })).not.toHaveProperty('defaultPath');
      expect(buildMPVDirectoryDialogOptions({ defaultPath: {} })).not.toHaveProperty('defaultPath');
    });
  });

  describe('resolveDialogDirectory', () => {
    const statAsFile = () => ({ isDirectory: () => false });
    const statAsDirectory = () => ({ isDirectory: () => true });
    const statThrows = () => {
      throw new Error('ENOENT');
    };

    test('选中文件时返回其所在目录', () => {
      const selectedFile = path.join('D:', 'movies', 'movie.mp4');

      const directory = resolveDialogDirectory(selectedFile, { stat: statAsFile });

      expect(directory).toBe(path.join('D:', 'movies'));
    });

    test('选中目录时返回目录本身，而不是其上级目录', () => {
      const selectedDirectory = path.join('D:', 'mpv.net');

      const directory = resolveDialogDirectory(selectedDirectory, { stat: statAsDirectory });

      expect(directory).toBe(selectedDirectory);
    });

    test('路径不存在时回退为按文件处理', () => {
      const selectedPath = path.join('D:', 'missing', 'movie.mp4');

      const directory = resolveDialogDirectory(selectedPath, { stat: statThrows });

      expect(directory).toBe(path.join('D:', 'missing'));
    });

    test('输入非法时返回 null', () => {
      expect(resolveDialogDirectory(null, { stat: statAsFile })).toBeNull();
      expect(resolveDialogDirectory('', { stat: statAsFile })).toBeNull();
      expect(resolveDialogDirectory('   ', { stat: statAsFile })).toBeNull();
      expect(resolveDialogDirectory(42, { stat: statAsFile })).toBeNull();
    });

    test('无法推导出目录时返回 null', () => {
      expect(resolveDialogDirectory('movie.mp4', { stat: statAsFile })).toBeNull();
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
