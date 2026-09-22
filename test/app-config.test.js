const fs = require('fs');
const os = require('os');
const path = require('path');

const {
  createAppConfig,
  ALLOWED_KEYS,
  DEFAULT_FILE_NAME
} = require('../src/app-config');

describe('app-config', () => {
  let baseDir;

  beforeEach(() => {
    baseDir = fs.mkdtempSync(path.join(os.tmpdir(), 'videoparty-config-'));
  });

  afterEach(() => {
    fs.rmSync(baseDir, { recursive: true, force: true });
  });

  function configPath(dir = baseDir, fileName = DEFAULT_FILE_NAME) {
    return path.join(dir, fileName);
  }

  function writeRaw(content, dir = baseDir, fileName = DEFAULT_FILE_NAME) {
    fs.writeFileSync(configPath(dir, fileName), content, 'utf-8');
  }

  function readRaw(dir = baseDir, fileName = DEFAULT_FILE_NAME) {
    return fs.readFileSync(configPath(dir, fileName), 'utf-8');
  }

  function readJson(dir = baseDir, fileName = DEFAULT_FILE_NAME) {
    return JSON.parse(readRaw(dir, fileName));
  }

  describe('配置项白名单', () => {
    test('白名单包含 mpvPath 与上次目录', () => {
      expect(ALLOWED_KEYS).toContain('mpvPath');
      expect(ALLOWED_KEYS).toContain('lastVideoDir');
      expect(ALLOWED_KEYS).toContain('lastMpvDir');
    });

    test('默认配置文件名为 config.json', () => {
      expect(DEFAULT_FILE_NAME).toBe('config.json');
    });
  });

  describe('filePath', () => {
    test('默认指向 baseDir 下的 config.json', () => {
      const config = createAppConfig({ baseDir });

      expect(config.filePath).toBe(configPath());
    });

    test('支持自定义文件名', () => {
      const config = createAppConfig({ baseDir, fileName: 'settings.json' });

      expect(config.filePath).toBe(configPath(baseDir, 'settings.json'));
    });
  });

  describe('读取', () => {
    test('配置文件不存在时返回空配置', () => {
      const config = createAppConfig({ baseDir });

      expect(config.getAll()).toEqual({});
    });

    test('配置文件不存在时 get 返回 undefined', () => {
      const config = createAppConfig({ baseDir });

      expect(config.get('mpvPath')).toBeUndefined();
    });

    test('能读回已存在于文件中的值', () => {
      writeRaw(JSON.stringify({ mpvPath: 'D:\\mpv.net', lastMpvDir: 'D:\\tools' }));

      const config = createAppConfig({ baseDir });

      expect(config.get('mpvPath')).toBe('D:\\mpv.net');
      expect(config.get('lastMpvDir')).toBe('D:\\tools');
    });

    test('JSON 损坏时回退为空配置且不抛异常', () => {
      writeRaw('{ this is not valid json');

      const config = createAppConfig({ baseDir });

      expect(config.getAll()).toEqual({});
    });

    test('JSON 顶层不是对象时回退为空配置', () => {
      writeRaw(JSON.stringify(['mpvPath']));

      const config = createAppConfig({ baseDir });

      expect(config.getAll()).toEqual({});
    });

    test('顶层为 null 时回退为空配置', () => {
      writeRaw('null');

      const config = createAppConfig({ baseDir });

      expect(config.getAll()).toEqual({});
    });

    test('容忍 UTF-8 BOM', () => {
      writeRaw('\uFEFF' + JSON.stringify({ mpvPath: 'D:\\mpv.net' }));

      const config = createAppConfig({ baseDir });

      expect(config.get('mpvPath')).toBe('D:\\mpv.net');
    });

    test('过滤白名单之外的键', () => {
      writeRaw(JSON.stringify({ mpvPath: 'D:\\mpv.net', evil: 'x', __proto__: 'y' }));

      const config = createAppConfig({ baseDir });

      expect(config.getAll()).toEqual({ mpvPath: 'D:\\mpv.net' });
    });

    test('过滤非字符串值', () => {
      writeRaw(JSON.stringify({ mpvPath: 123, lastVideoDir: null, lastMpvDir: ['a'] }));

      const config = createAppConfig({ baseDir });

      expect(config.getAll()).toEqual({});
    });

    test('过滤空白字符串值', () => {
      writeRaw(JSON.stringify({ mpvPath: '   ', lastVideoDir: '' }));

      const config = createAppConfig({ baseDir });

      expect(config.getAll()).toEqual({});
    });

    test('返回的配置是副本，外部修改不影响后续读取', () => {
      writeRaw(JSON.stringify({ mpvPath: 'D:\\mpv.net' }));
      const config = createAppConfig({ baseDir });

      const first = config.getAll();
      first.mpvPath = 'mutated';

      expect(config.get('mpvPath')).toBe('D:\\mpv.net');
    });
  });

  describe('写入', () => {
    test('写入后可立即读回', () => {
      const config = createAppConfig({ baseDir });

      config.set({ mpvPath: 'D:\\mpv.net' });

      expect(config.get('mpvPath')).toBe('D:\\mpv.net');
    });

    test('set 返回净化后的完整配置', () => {
      const config = createAppConfig({ baseDir });
      config.set({ mpvPath: 'D:\\mpv.net' });

      const result = config.set({ lastVideoDir: 'D:\\movies' });

      expect(result).toEqual({ mpvPath: 'D:\\mpv.net', lastVideoDir: 'D:\\movies' });
    });

    test('set 为合并语义，不丢失已有键', () => {
      const config = createAppConfig({ baseDir });
      config.set({ mpvPath: 'D:\\mpv.net' });

      config.set({ lastVideoDir: 'D:\\movies' });

      expect(readJson()).toEqual({ mpvPath: 'D:\\mpv.net', lastVideoDir: 'D:\\movies' });
    });

    test('set 会更新已存在的键', () => {
      const config = createAppConfig({ baseDir });
      config.set({ mpvPath: 'D:\\old' });

      config.set({ mpvPath: 'D:\\new' });

      expect(config.get('mpvPath')).toBe('D:\\new');
    });

    test('白名单之外的键不会被写入文件', () => {
      const config = createAppConfig({ baseDir });

      config.set({ mpvPath: 'D:\\mpv.net', evil: 'x' });

      expect(readJson()).toEqual({ mpvPath: 'D:\\mpv.net' });
    });

    test('非字符串值不会被写入文件', () => {
      const config = createAppConfig({ baseDir });

      config.set({ mpvPath: 42, lastVideoDir: {} });

      expect(readJson()).toEqual({});
    });

    test('空白值等价于未设置', () => {
      const config = createAppConfig({ baseDir });
      config.set({ mpvPath: 'D:\\mpv.net' });

      config.set({ mpvPath: '   ' });

      expect(readJson()).toEqual({});
      expect(config.get('mpvPath')).toBeUndefined();
    });

    test('baseDir 不存在时自动创建', () => {
      const nested = path.join(baseDir, 'deep', 'nested');
      const config = createAppConfig({ baseDir: nested });

      config.set({ mpvPath: 'D:\\mpv.net' });

      expect(fs.existsSync(path.join(nested, DEFAULT_FILE_NAME))).toBe(true);
    });

    test('写入结束后不残留临时文件', () => {
      const config = createAppConfig({ baseDir });

      config.set({ mpvPath: 'D:\\mpv.net' });
      config.set({ lastVideoDir: 'D:\\movies' });

      expect(fs.readdirSync(baseDir)).toEqual([DEFAULT_FILE_NAME]);
    });

    test('可从损坏的配置文件中恢复并写出合法 JSON', () => {
      writeRaw('{ broken');
      const config = createAppConfig({ baseDir });

      config.set({ mpvPath: 'D:\\mpv.net' });

      expect(readJson()).toEqual({ mpvPath: 'D:\\mpv.net' });
    });

    test('写入失败时抛出错误', () => {
      // 用一个同名目录占据配置文件路径，使写入必然失败
      fs.mkdirSync(configPath());
      const config = createAppConfig({ baseDir });

      expect(() => config.set({ mpvPath: 'D:\\mpv.net' })).toThrow();
    });
  });

  describe('重启持久化', () => {
    test('新实例能读回上一次写入的值', () => {
      createAppConfig({ baseDir }).set({
        mpvPath: 'D:\\mpv.net',
        lastVideoDir: 'D:\\movies',
        lastMpvDir: 'D:\\tools'
      });

      const reloaded = createAppConfig({ baseDir });

      expect(reloaded.getAll()).toEqual({
        mpvPath: 'D:\\mpv.net',
        lastVideoDir: 'D:\\movies',
        lastMpvDir: 'D:\\tools'
      });
    });
  });
});
