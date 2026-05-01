const fs = require('fs');
const path = require('path');
const { loadEnvConfig, shouldRunIntegration } = require('./test-env');

describe('test-env', () => {
  const originalEnv = process.env;

  afterEach(() => {
    process.env = { ...originalEnv };
    jest.restoreAllMocks();
  });

  test('应优先使用环境变量而不是读取 .env 文件', () => {
    process.env = {
      ...originalEnv,
      TEST_MPV_PATH: 'env-mpv-path',
      TEST_VIDEO_PATH: 'env-video-path'
    };

    const existsSyncSpy = jest.spyOn(fs, 'existsSync');
    const readFileSyncSpy = jest.spyOn(fs, 'readFileSync');

    expect(loadEnvConfig()).toEqual({
      mpvPath: 'env-mpv-path',
      videoPath: 'env-video-path'
    });
    expect(existsSyncSpy).not.toHaveBeenCalledWith(path.join(__dirname, '..', '.env'));
    expect(readFileSyncSpy).not.toHaveBeenCalled();
  });

  test('应从项目根目录 .env 文件读取集成测试配置', () => {
    process.env = { ...originalEnv };

    const envPath = path.join(__dirname, '..', '.env');
    const existsSyncSpy = jest.spyOn(fs, 'existsSync').mockImplementation((targetPath) => targetPath === envPath);
    const readFileSyncSpy = jest.spyOn(fs, 'readFileSync').mockReturnValue([
      'TEST_MPV_PATH = "root-mpv-path"',
      'TEST_VIDEO_PATH = "root-video-path"'
    ].join('\n'));

    expect(loadEnvConfig()).toEqual({
      mpvPath: 'root-mpv-path',
      videoPath: 'root-video-path'
    });
    expect(existsSyncSpy).toHaveBeenCalledWith(envPath);
    expect(readFileSyncSpy).toHaveBeenCalledWith(envPath, 'utf-8');
  });

  test('应在项目根目录 .env 缺失时返回空配置', () => {
    process.env = { ...originalEnv };

    jest.spyOn(fs, 'existsSync').mockReturnValue(false);

    expect(loadEnvConfig()).toEqual({
      mpvPath: null,
      videoPath: null
    });
  });

  test('应只在路径都存在时允许运行集成测试', () => {
    const existsSyncSpy = jest.spyOn(fs, 'existsSync').mockImplementation((targetPath) => {
      return targetPath === 'mpv-path' || targetPath === 'video-path';
    });

    expect(shouldRunIntegration({
      mpvPath: 'mpv-path',
      videoPath: 'video-path'
    })).toBe(true);

    existsSyncSpy.mockReturnValue(false);

    expect(shouldRunIntegration({
      mpvPath: 'mpv-path',
      videoPath: 'video-path'
    })).toBe(false);
  });
});
