const {
  formatSeconds,
  buildProgressText,
  normalizePlaybackStatus,
  fetchPlaybackStatus
} = require('../src/playback-status');

describe('PlaybackStatus', () => {
  describe('formatSeconds', () => {
    test('应该把秒数格式化为 MM:SS', () => {
      expect(formatSeconds(0)).toBe('00:00');
      expect(formatSeconds(65)).toBe('01:05');
    });

    test('应该在时长超过一小时时格式化为 HH:MM:SS', () => {
      expect(formatSeconds(3661)).toBe('01:01:01');
    });

    test('应该在输入非法时返回占位符', () => {
      expect(formatSeconds(null)).toBe('--:--');
      expect(formatSeconds(-1)).toBe('--:--');
      expect(formatSeconds('abc')).toBe('--:--');
    });
  });

  describe('buildProgressText', () => {
    test('应该在有总时长时显示百分比', () => {
      expect(buildProgressText(30, 120)).toBe('进度: 00:30 / 02:00 (25%)');
    });

    test('应该在无总时长时隐藏百分比', () => {
      expect(buildProgressText(30, null)).toBe('进度: 00:30 / --:--');
    });
  });

  describe('normalizePlaybackStatus', () => {
    test('应该标准化标题和进度字段', () => {
      const result = normalizePlaybackStatus({
        title: '  Movie A  ',
        timePos: '90.2',
        duration: '180',
        paused: true
      });

      expect(result.connected).toBe(true);
      expect(result.title).toBe('Movie A');
      expect(result.displayTitle).toBe('Movie A');
      expect(result.paused).toBe(true);
      expect(result.progressText).toBe('进度: 01:30 / 03:00 (50%)');
    });

    test('应该在缺少标题时使用默认文案', () => {
      const result = normalizePlaybackStatus({
        title: null,
        timePos: null,
        duration: null
      });

      expect(result.displayTitle).toBe('未知影片');
      expect(result.progressText).toBe('进度: --:-- / --:--');
    });
  });

  describe('fetchPlaybackStatus', () => {
    test('应该在客户端不可用时返回未连接状态', async () => {
      const result = await fetchPlaybackStatus(null);

      expect(result.connected).toBe(false);
      expect(result.displayTitle).toBe('未连接 MPV');
      expect(result.progressText).toBe('进度: --:-- / --:--');
    });

    test('应该从客户端读取标题和进度', async () => {
      const client = {
        getProperty: jest.fn((name) => {
          if (name === 'media-title') return Promise.resolve('Demo Movie');
          if (name === 'filename') return Promise.resolve(null);
          if (name === 'path') return Promise.resolve(null);
          if (name === 'time-pos') return Promise.resolve(42);
          if (name === 'duration') return Promise.resolve(84);
          if (name === 'pause') return Promise.resolve(true);
          return Promise.resolve(null);
        })
      };

      const result = await fetchPlaybackStatus(client);

      expect(client.getProperty).toHaveBeenCalledWith('media-title');
      expect(client.getProperty).toHaveBeenCalledWith('filename');
      expect(client.getProperty).toHaveBeenCalledWith('path');
      expect(client.getProperty).toHaveBeenCalledWith('time-pos');
      expect(client.getProperty).toHaveBeenCalledWith('duration');
      expect(client.getProperty).toHaveBeenCalledWith('pause');
      expect(result.connected).toBe(true);
      expect(result.displayTitle).toBe('Demo Movie');
      expect(result.paused).toBe(true);
      expect(result.progressText).toBe('进度: 00:42 / 01:24 (50%)');
    });

    test('应该在 media-title 缺失时回退到 filename', async () => {
      const client = {
        getProperty: jest.fn((name) => {
          if (name === 'media-title') return Promise.resolve(null);
          if (name === 'filename') return Promise.resolve('fallback-title.mp4');
          if (name === 'path') return Promise.resolve('videos/fallback-title.mp4');
          if (name === 'time-pos') return Promise.resolve(0);
          if (name === 'duration') return Promise.resolve(100);
          return Promise.resolve(null);
        })
      };

      const result = await fetchPlaybackStatus(client);

      expect(result.displayTitle).toBe('fallback-title.mp4');
      expect(result.progressText).toBe('进度: 00:00 / 01:40 (0%)');
    });

    test('应该在属性读取失败时降级为空值', async () => {
      const client = {
        getProperty: jest.fn((name) => {
          if (name === 'media-title') return Promise.resolve('Movie B');
          return Promise.reject(new Error('IPC error'));
        })
      };

      const result = await fetchPlaybackStatus(client);

      expect(result.displayTitle).toBe('Movie B');
      expect(result.progressText).toBe('进度: --:-- / --:--');
    });
  });
});
