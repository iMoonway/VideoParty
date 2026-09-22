/**
 * renderer 层测试脚手架
 *
 * 供 `test/renderer-*.test.js` 共用：提供最小可用的 DOM mock 与 electronAPI mock，
 * 并在 `setupRenderer()` 中完成 global 注入与 `require('../renderer')`。
 *
 * 用法：
 *   const { setupRenderer, teardownRenderer } = require('./helpers/renderer-harness');
 *
 *   beforeEach(() => {
 *     ({ dom, electronAPI, syncStatusListener, webrtcEventListener } = setupRenderer());
 *   });
 *   afterEach(() => teardownRenderer());
 *
 * 注意：本文件不以 `.test.js` 结尾，因此不会被 Jest 收集为测试用例。
 */
class MockClassList {
  constructor() {
    this.classes = new Set();
  }

  add(...classNames) {
    classNames.forEach((className) => this.classes.add(className));
  }

  remove(...classNames) {
    classNames.forEach((className) => this.classes.delete(className));
  }

  toggle(className, force) {
    if (force === true) {
      this.classes.add(className);
      return true;
    }

    if (force === false) {
      this.classes.delete(className);
      return false;
    }

    if (this.classes.has(className)) {
      this.classes.delete(className);
      return false;
    }

    this.classes.add(className);
    return true;
  }
}

class MockElement {
  constructor(initialText = '') {
    this.value = '';
    this.textContent = initialText;
    this.disabled = false;
    this.hidden = false;
    this.className = '';
    this.placeholder = '';
    this.checked = false;
    this.classList = new MockClassList();
    this.listeners = new Map();
  }

  addEventListener(eventName, callback) {
    if (!this.listeners.has(eventName)) {
      this.listeners.set(eventName, []);
    }
    this.listeners.get(eventName).push(callback);
  }

  async click() {
    const callbacks = this.listeners.get('click') || [];
    for (const callback of callbacks) {
      await callback();
    }
  }
}

function createDom() {
  return {
    videoPath: new MockElement(),
    mpvPath: new MockElement(),
    syncAddress: new MockElement(),
    authToken: new MockElement(),
    roomId: new MockElement(),
    roomPassword: new MockElement(),
    chooseVideoPath: new MockElement('浏览...'),
    chooseMPVPath: new MockElement('浏览...'),
    startPlay: new MockElement('连接并播放'),
    hostPlay: new MockElement('开启房间并播放'),
    modeLAN: new MockElement('局域网连接'),
    modeWebRTC: new MockElement('WebRTC 连接'),
    syncAddressLabel: new MockElement('连接 IP 地址（局域网模式下可选，观众填房主 IP）'),
    authTokenGroup: new MockElement(),
    roomIdGroup: new MockElement(),
    status: new MockElement(),
    syncStatus: new MockElement(),
    playbackNotification: new MockElement(),
    playbackTitle: new MockElement('影片: 未连接 MPV'),
    playbackProgress: new MockElement('进度: --:-- / --:--'),
    lanSyncToggleGroup: new MockElement(),
    lanSyncToggle: (() => { const el = new MockElement(); el.checked = true; return el; })(),
    lanStatus: new MockElement()
  };
}

function createElectronAPI() {
  return {
    startPlayback: jest.fn(),
    getPlaybackStatus: jest.fn().mockResolvedValue({
      success: true,
      status: {
        connected: true,
        displayTitle: 'Mock Video',
        progressText: '进度: 00:01 / 00:10 (10%)'
      }
    }),
    selectVideoFile: jest.fn(),
    selectMPVDirectory: jest.fn(),
    calculateFileHash: jest.fn(),
    hostRoom: jest.fn(),
    hostWebRTCRoom: jest.fn(),
    joinRoom: jest.fn(),
    joinWebRTCRoom: jest.fn(),
    sendWebRTCSync: jest.fn(),
    closeWebRTCRoom: jest.fn(),
    applyPlaybackSync: jest.fn().mockResolvedValue({ success: true }),
    stopSync: jest.fn(),
    closeRoom: jest.fn(),
    startLanSync: jest.fn(),
    stopLanSync: jest.fn(),
    onMainLog: jest.fn(),
    onWebRTCEvent: jest.fn(),
    onSyncStatus: jest.fn()
  };
}

/**
 * 注入 global、触发 renderer 初始化，并返回可供断言的对象。
 *
 * @param {{ domOverrides?: object, electronAPIOverrides?: object, includeConfigAPI?: boolean }} [options]
 * @returns {{ dom: object, electronAPI: object, syncStatusListener: Function|null, webrtcEventListener: Function|null }}
 */
function setupRenderer(options = {}) {
  const { domOverrides = {}, electronAPIOverrides = {}, includeConfigAPI = false } = options;

  jest.resetModules();

  const dom = { ...createDom(), ...domOverrides };
  const electronAPI = { ...createElectronAPI(), ...electronAPIOverrides };

  if (includeConfigAPI) {
    electronAPI.getConfig = jest.fn().mockResolvedValue({ success: true, config: {}, mpvPathValid: null });
    electronAPI.saveConfig = jest.fn().mockResolvedValue({ success: true, config: {} });
  }

  const state = {
    dom,
    electronAPI,
    syncStatusListener: null,
    webrtcEventListener: null
  };

  electronAPI.onSyncStatus.mockImplementation((callback) => {
    state.syncStatusListener = callback;
  });
  electronAPI.onWebRTCEvent.mockImplementation((callback) => {
    state.webrtcEventListener = callback;
  });

  global.document = {
    getElementById: jest.fn((id) => dom[id])
  };

  global.window = {
    electronAPI,
    addEventListener: jest.fn()
  };

  jest.spyOn(global, 'setInterval').mockImplementation(() => 1);
  jest.spyOn(global, 'clearInterval').mockImplementation(() => {});

  require('../../renderer');

  return state;
}

function teardownRenderer() {
  jest.restoreAllMocks();
  delete global.document;
  delete global.window;
}

module.exports = {
  MockClassList,
  MockElement,
  createDom,
  createElectronAPI,
  setupRenderer,
  teardownRenderer
};
