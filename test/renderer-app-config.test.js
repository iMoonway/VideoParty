const { setupRenderer, teardownRenderer } = require('./helpers/renderer-harness');

/** 等待 renderer 里未被 await 的异步初始化流程完成 */
const flushAsync = () => new Promise((resolve) => setImmediate(resolve));

function configResponse(config, mpvPathValid = null) {
  return { success: true, config, mpvPathValid };
}

describe('renderer 启动时恢复已保存配置', () => {
  let dom;
  let electronAPI;

  afterEach(() => {
    teardownRenderer();
  });

  function setupWithGetConfig(getConfig) {
    ({ dom, electronAPI } = setupRenderer({
      electronAPIOverrides: { getConfig }
    }));
  }

  test('应把已保存的 mpvPath 回填到输入框', async () => {
    setupWithGetConfig(jest.fn().mockResolvedValue(configResponse({ mpvPath: 'D:\\mpv.net' }, true)));

    await flushAsync();

    expect(dom.mpvPath.value).toBe('D:\\mpv.net');
  });

  test('不应覆盖用户在配置返回前已输入的内容', async () => {
    setupWithGetConfig(jest.fn().mockResolvedValue(configResponse({ mpvPath: 'D:\\mpv.net' }, true)));

    // 模拟用户在异步配置返回之前已经手动输入
    dom.mpvPath.value = 'C:\\typed-by-user';

    await flushAsync();

    expect(dom.mpvPath.value).toBe('C:\\typed-by-user');
  });

  test('配置中已保存的路径失效时应回填并提示重新选择', async () => {
    setupWithGetConfig(jest.fn().mockResolvedValue(configResponse({ mpvPath: 'D:\\moved-away' }, false)));

    await flushAsync();

    expect(dom.mpvPath.value).toBe('D:\\moved-away');
    expect(dom.status.textContent).toContain('无效');
    expect(dom.status.textContent).toContain('D:\\moved-away');
  });

  test('已保存的路径有效时不应提示', async () => {
    setupWithGetConfig(jest.fn().mockResolvedValue(configResponse({ mpvPath: 'D:\\mpv.net' }, true)));

    await flushAsync();

    expect(dom.status.textContent).toBe('');
  });

  test('配置中没有 mpvPath 时输入框应保持为空', async () => {
    setupWithGetConfig(jest.fn().mockResolvedValue(configResponse({ lastVideoDir: 'D:\\movies' })));

    await flushAsync();

    expect(dom.mpvPath.value).toBe('');
    expect(dom.status.textContent).toBe('');
  });

  test('getConfig 返回失败时不应影响页面', async () => {
    setupWithGetConfig(jest.fn().mockResolvedValue({ success: false, error: '读取配置失败' }));

    await flushAsync();

    expect(dom.mpvPath.value).toBe('');
    expect(dom.status.textContent).toBe('');
  });

  test('getConfig 抛异常时应静默处理', async () => {
    setupWithGetConfig(jest.fn().mockRejectedValue(new Error('boom')));

    await flushAsync();

    expect(dom.mpvPath.value).toBe('');
    expect(dom.status.textContent).toBe('');
  });

  test('preload 未提供 getConfig 时页面仍应正常加载', async () => {
    // 默认 mock 不含 getConfig，等价于旧版本 preload
    ({ dom, electronAPI } = setupRenderer());

    await flushAsync();

    expect(dom.mpvPath.value).toBe('');
    expect(dom.status.textContent).toBe('');
  });
});
