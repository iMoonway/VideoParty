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

describe('renderer host room button behavior', () => {
  let dom;
  let electronAPI;
  let syncStatusListener;
  let webrtcEventListener;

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
      onWebRTCEvent: jest.fn((callback) => {
        webrtcEventListener = callback;
      }),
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

  test('切换到 WebRTC 模式时应显示房间号输入并保留信令服务器地址', async () => {
    dom.syncAddress.value = 'http://127.0.0.1:8787';

    await dom.modeWebRTC.click();

    expect(dom.status.textContent).toBe('');
    expect(dom.syncAddress.disabled).toBe(false);
    expect(dom.syncAddress.value).toBe('http://127.0.0.1:8787');
    expect(dom.authTokenGroup.hidden).toBe(false);
    expect(dom.roomIdGroup.hidden).toBe(false);
    expect(dom.syncAddressLabel.textContent).toBe('信令服务器地址');
  });

  test('选择视频文件只应更新输入框，不应直接触发播放', async () => {
    electronAPI.selectVideoFile.mockResolvedValue({
      canceled: false,
      path: 'C:/video-selected.mp4'
    });

    await dom.chooseVideoPath.click();

    expect(dom.videoPath.value).toBe('C:/video-selected.mp4');
    expect(electronAPI.startPlayback).not.toHaveBeenCalled();
    expect(electronAPI.joinRoom).not.toHaveBeenCalled();
    expect(electronAPI.hostRoom).not.toHaveBeenCalled();
    expect(electronAPI.joinWebRTCRoom).not.toHaveBeenCalled();
    expect(electronAPI.hostWebRTCRoom).not.toHaveBeenCalled();
  });

  test('局域网模式下地址留空时应仅本地播放', async () => {
    dom.mpvPath.value = 'C:/mpv';
    dom.videoPath.value = 'C:/video.mp4';
    dom.syncAddress.value = '';

    electronAPI.startPlayback.mockResolvedValue({
      success: true,
      title: 'Movie A',
      message: '播放成功: Movie A'
    });

    await dom.startPlay.click();

    expect(electronAPI.startPlayback).toHaveBeenCalledWith('C:/mpv', 'C:/video.mp4');
    expect(electronAPI.joinRoom).not.toHaveBeenCalled();
    expect(dom.status.textContent).toContain('播放成功');
  });

  test('局域网观众断联时应自动暂停本地播放器', async () => {
    dom.mpvPath.value = 'C:/mpv';
    dom.videoPath.value = 'C:/video.mp4';
    dom.syncAddress.value = '192.168.1.100';

    electronAPI.joinRoom.mockResolvedValue({
      success: true,
      title: 'Movie A',
      message: '播放成功: Movie A | 已连接到 192.168.1.100:9876',
      syncRole: 'client'
    });

    await dom.startPlay.click();

    syncStatusListener({ role: 'none', message: '与房主的连接已断开' });

    expect(electronAPI.applyPlaybackSync).toHaveBeenCalledWith({ paused: true });
    expect(dom.startPlay.textContent).toBe('连接并播放');
  });

  test('WebRTC 模式下连接按钮应调用 joinWebRTCRoom 而不是局域网 joinRoom', async () => {
    dom.mpvPath.value = 'C:/mpv';
    dom.videoPath.value = 'C:/video.mp4';
    dom.syncAddress.value = '127.0.0.1:8787';
    dom.authToken.value = 'api-token-1';
    dom.roomId.value = 'room-123';
    dom.roomPassword.value = 'room-pass-1';

    electronAPI.calculateFileHash.mockResolvedValue({ success: true, fileHash: 'same-hash' });
    electronAPI.joinWebRTCRoom.mockResolvedValue({ success: true, roomId: 'room-123' });
    electronAPI.startPlayback.mockResolvedValue({ success: true, title: 'Movie A', message: '播放成功: Movie A' });

    await dom.modeWebRTC.click();
    await dom.startPlay.click();

    expect(electronAPI.joinWebRTCRoom).toHaveBeenCalledWith('127.0.0.1:8787', 'room-123', 'same-hash', 'room-pass-1', 'api-token-1');
    expect(electronAPI.joinRoom).not.toHaveBeenCalled();
    expect(electronAPI.startPlayback).toHaveBeenCalledWith('C:/mpv', 'C:/video.mp4');
  });

  test('WebRTC 模式下房主按钮应调用 hostWebRTCRoom', async () => {
    dom.mpvPath.value = 'C:/mpv';
    dom.videoPath.value = 'C:/video.mp4';
    dom.syncAddress.value = '127.0.0.1:8787';
    dom.authToken.value = 'api-token-2';
    dom.roomId.value = 'custom-room';
    dom.roomPassword.value = 'room-pass-2';

    electronAPI.calculateFileHash.mockResolvedValue({ success: true, fileHash: 'same-hash' });
    electronAPI.startPlayback.mockResolvedValue({ success: true, title: 'Movie A', message: '播放成功: Movie A' });
    electronAPI.hostWebRTCRoom.mockResolvedValue({ success: true, roomId: 'room-123' });

    await dom.modeWebRTC.click();
    await dom.hostPlay.click();

    expect(electronAPI.hostWebRTCRoom).toHaveBeenCalledWith('127.0.0.1:8787', 'same-hash', 'custom-room', 'room-pass-2', 'api-token-2');
    expect(electronAPI.hostRoom).not.toHaveBeenCalled();
  });

  test('WebRTC 观众房间关闭时应自动暂停本地播放器', async () => {
    dom.mpvPath.value = 'C:/mpv';
    dom.videoPath.value = 'C:/video.mp4';
    dom.syncAddress.value = '127.0.0.1:8787';
    dom.roomId.value = 'room-123';

    electronAPI.calculateFileHash.mockResolvedValue({ success: true, fileHash: 'same-hash' });
    electronAPI.joinWebRTCRoom.mockResolvedValue({ success: true, roomId: 'room-123' });
    electronAPI.startPlayback.mockResolvedValue({ success: true, title: 'Movie A', message: '播放成功: Movie A' });

    await dom.modeWebRTC.click();
    await dom.startPlay.click();

    webrtcEventListener({ type: 'room-closed', message: 'WebRTC 房间已关闭' });

    expect(electronAPI.applyPlaybackSync).toHaveBeenCalledWith({ paused: true });
    expect(dom.startPlay.textContent).toBe('连接并播放');
  });

  test('WebRTC 观众重连失败时应提示可重新加入房间并恢复按钮状态', async () => {
    dom.mpvPath.value = 'C:/mpv';
    dom.videoPath.value = 'C:/video.mp4';
    dom.syncAddress.value = '127.0.0.1:8787';
    dom.roomId.value = 'room-123';

    electronAPI.calculateFileHash.mockResolvedValue({ success: true, fileHash: 'same-hash' });
    electronAPI.joinWebRTCRoom.mockResolvedValue({ success: true, roomId: 'room-123' });
    electronAPI.startPlayback.mockResolvedValue({ success: true, title: 'Movie A', message: '播放成功: Movie A' });

    await dom.modeWebRTC.click();
    await dom.startPlay.click();

    webrtcEventListener({ type: 'reconnect-failed', message: '连接恢复失败，可重新加入房间' });

    expect(electronAPI.applyPlaybackSync).toHaveBeenCalledWith({ paused: true });
    expect(dom.status.textContent).toBe('连接恢复失败，可重新加入房间');
    expect(dom.startPlay.textContent).toBe('连接并播放');
  });

  test('缺少新版 WebRTC preload API 时页面仍应能加载并响应模式切换', async () => {
    jest.resetModules();

    const legacyDom = createDom();
    delete legacyDom.syncAddressLabel;
    delete legacyDom.authTokenGroup;
    delete legacyDom.authToken;
    delete legacyDom.roomIdGroup;
    delete legacyDom.roomId;
    delete legacyDom.roomPassword;

    const legacyElectronAPI = {
      startPlayback: jest.fn(),
      getPlaybackStatus: jest.fn().mockResolvedValue({ success: true, status: { connected: false } }),
      selectVideoFile: jest.fn(),
      selectMPVDirectory: jest.fn(),
      hostRoom: jest.fn(),
      joinRoom: jest.fn(),
      stopSync: jest.fn(),
      closeRoom: jest.fn(),
      onMainLog: jest.fn(),
      onSyncStatus: jest.fn()
    };

    global.document = {
      getElementById: jest.fn((id) => legacyDom[id] || null)
    };

    global.window = {
      electronAPI: legacyElectronAPI,
      addEventListener: jest.fn()
    };

    jest.spyOn(global, 'setInterval').mockImplementation(() => 1);
    jest.spyOn(global, 'clearInterval').mockImplementation(() => {});

    expect(() => require('../renderer')).not.toThrow();

    await legacyDom.modeWebRTC.click();

    expect(legacyDom.modeWebRTC.classList.classes.has('active')).toBe(true);
    expect(legacyDom.modeLAN.classList.classes.has('active')).toBe(false);
  });

  test('WebRTC 模式下开启房间时应调用 startLanSync（开关默认开）', async () => {
    dom.mpvPath.value = 'C:/mpv';
    dom.videoPath.value = 'C:/video.mp4';
    dom.syncAddress.value = '127.0.0.1:8787';
    dom.roomId.value = 'room-123';

    electronAPI.calculateFileHash.mockResolvedValue({ success: true, fileHash: 'video-hash' });
    electronAPI.startPlayback.mockResolvedValue({ success: true, title: 'Movie A', message: '播放成功: Movie A' });
    electronAPI.hostWebRTCRoom.mockResolvedValue({ success: true, roomId: 'room-123' });
    electronAPI.startLanSync.mockResolvedValue({ success: true, port: 54321 });

    await dom.modeWebRTC.click();
    await dom.hostPlay.click();

    expect(electronAPI.startLanSync).toHaveBeenCalledWith('video-hash');
    expect(dom.hostPlay.textContent).toBe('关闭房间');
  });

  test('WebRTC 模式下开关关闭时不调用 startLanSync', async () => {
    dom.mpvPath.value = 'C:/mpv';
    dom.videoPath.value = 'C:/video.mp4';
    dom.syncAddress.value = '127.0.0.1:8787';
    dom.roomId.value = 'room-123';
    dom.lanSyncToggle.checked = false;

    electronAPI.calculateFileHash.mockResolvedValue({ success: true, fileHash: 'video-hash' });
    electronAPI.startPlayback.mockResolvedValue({ success: true, title: 'Movie A', message: '播放成功: Movie A' });
    electronAPI.hostWebRTCRoom.mockResolvedValue({ success: true, roomId: 'room-123' });

    await dom.modeWebRTC.click();
    await dom.hostPlay.click();

    expect(electronAPI.startLanSync).not.toHaveBeenCalled();
    expect(dom.hostPlay.textContent).toBe('关闭房间');
  });

  test('LAN 状态事件应正确渲染到局域网状态行', () => {
    syncStatusListener({ role: 'host', lanPort: 54321, lanClients: 2 });

    expect(dom.lanStatus.textContent).toContain('54321');
    expect(dom.lanStatus.textContent).toContain('2');
  });

  test('关闭房间时应清空局域网状态行', async () => {
    dom.mpvPath.value = 'C:/mpv';
    dom.videoPath.value = 'C:/video.mp4';

    electronAPI.hostRoom.mockResolvedValue({ success: true, message: '房间已开启' });
    electronAPI.closeRoom.mockResolvedValue({ success: true, message: '房间已关闭' });

    await dom.hostPlay.click();
    syncStatusListener({ role: 'host', lanPort: 54321, lanClients: 1 });
    expect(dom.lanStatus.textContent).toContain('54321');

    await dom.hostPlay.click();

    expect(dom.lanStatus.textContent).toBe('');
  });

  test('切换到 LAN 模式时应隐藏局域网同步开关', async () => {
    await dom.modeWebRTC.click();
    expect(dom.lanSyncToggleGroup.hidden).toBe(false);

    await dom.modeLAN.click();
    expect(dom.lanSyncToggleGroup.hidden).toBe(true);
  });

  test('切换到 WebRTC 模式时应显示局域网同步开关', async () => {
    dom.lanSyncToggleGroup.hidden = true;

    await dom.modeWebRTC.click();

    expect(dom.lanSyncToggleGroup.hidden).toBe(false);
  });

  test('开启房间后开关应禁用，关闭房间后恢复', async () => {
    dom.mpvPath.value = 'C:/mpv';
    dom.videoPath.value = 'C:/video.mp4';
    dom.syncAddress.value = '127.0.0.1:8787';
    dom.roomId.value = 'room-123';

    electronAPI.calculateFileHash.mockResolvedValue({ success: true, fileHash: 'hash' });
    electronAPI.startPlayback.mockResolvedValue({ success: true, title: 'Movie', message: '播放成功' });
    electronAPI.hostWebRTCRoom.mockResolvedValue({ success: true, roomId: 'room-123' });
    electronAPI.startLanSync.mockResolvedValue({ success: true, port: 54321 });
    electronAPI.closeRoom.mockResolvedValue({ success: true, message: '房间已关闭' });

    await dom.modeWebRTC.click();
    await dom.hostPlay.click();

    expect(dom.lanSyncToggle.disabled).toBe(true);

    await dom.hostPlay.click();

    expect(dom.lanSyncToggle.disabled).toBe(false);
  });
});
