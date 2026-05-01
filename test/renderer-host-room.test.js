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
    this.className = '';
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
    chooseVideoPath: new MockElement('浏览...'),
    chooseMPVPath: new MockElement('浏览...'),
    startPlay: new MockElement('连接并播放'),
    hostPlay: new MockElement('开启房间并播放'),
    modeLAN: new MockElement('局域网连接'),
    modeWebRTC: new MockElement('WebRTC 连接'),
    status: new MockElement(),
    syncStatus: new MockElement(),
    playbackNotification: new MockElement(),
    playbackTitle: new MockElement('影片: 未连接 MPV'),
    playbackProgress: new MockElement('进度: --:-- / --:--')
  };
}

describe('renderer host room button behavior', () => {
  let dom;
  let electronAPI;
  let syncStatusListener;

  beforeEach(() => {
    jest.resetModules();

    dom = createDom();

    electronAPI = {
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
      hostRoom: jest.fn(),
      joinRoom: jest.fn(),
      stopSync: jest.fn(),
      closeRoom: jest.fn(),
      onMainLog: jest.fn(),
      onSyncStatus: jest.fn((callback) => {
        syncStatusListener = callback;
      })
    };

    global.document = {
      getElementById: jest.fn((id) => dom[id])
    };

    global.window = {
      electronAPI,
      addEventListener: jest.fn()
    };

    jest.spyOn(global, 'setInterval').mockImplementation(() => 1);
    jest.spyOn(global, 'clearInterval').mockImplementation(() => {});

    require('../renderer');
  });

  afterEach(() => {
    jest.restoreAllMocks();
    delete global.document;
    delete global.window;
  });

  test('第二次点击"关闭房间"时应关闭房间而不是再次开启 MPV', async () => {
    dom.mpvPath.value = 'C:/mpv';
    dom.videoPath.value = 'C:/video.mp4';

    electronAPI.hostRoom.mockResolvedValue({
      success: true,
      message: '房间已开启'
    });
    electronAPI.closeRoom.mockResolvedValue({
      success: true,
      message: '房间已关闭'
    });

    await dom.hostPlay.click();

    expect(electronAPI.hostRoom).toHaveBeenCalledTimes(1);
    expect(dom.hostPlay.textContent).toBe('关闭房间');

    await dom.hostPlay.click();

    expect(electronAPI.closeRoom).toHaveBeenCalledTimes(1);
    expect(electronAPI.hostRoom).toHaveBeenCalledTimes(1);
    expect(dom.hostPlay.textContent).toBe('开启房间并播放');
  });

  test('MPV 关闭后收到断开状态时应立即恢复按钮文案', async () => {
    dom.mpvPath.value = 'C:/mpv';

    electronAPI.hostRoom.mockResolvedValue({
      success: true,
      message: '房间已开启'
    });

    await dom.hostPlay.click();

    expect(dom.hostPlay.textContent).toBe('关闭房间');

    syncStatusListener({ role: 'none', message: 'MPV 已关闭' });

    expect(dom.hostPlay.textContent).toBe('开启房间并播放');
  });

  test('收到 role=none 状态时不应在同步状态区域重复显示通知', () => {
    syncStatusListener({ role: 'none', message: '房间已关闭，MPV 已断开' });

    expect(dom.syncStatus.textContent).toBe('');
    expect(dom.status.textContent).toBe('房间已关闭，MPV 已断开');
  });

  test('切换到 WebRTC 模式时不应再提示暂未开放，并保留地址输入', async () => {
    dom.syncAddress.value = 'stun.example.com:1234';

    await dom.modeWebRTC.click();

    expect(dom.status.textContent).toBe('');
    expect(dom.syncAddress.disabled).toBe(false);
    expect(dom.syncAddress.value).toBe('stun.example.com:1234');
  });
});
