const path = require('path');
const fs = require('fs');
const { spawn } = require('child_process');
const net = require('net');
const MPVClient = require('../src/mpv-client');
const MPVLauncher = require('../src/mpv-launcher');

jest.mock('net', () => {
  let mockSocketInstance = null;

  const createMockSocket = () => {
    mockSocketInstance = {
      write: jest.fn((data, callback) => {
        if (callback) callback();
      }),
      on: jest.fn(),
      removeListener: jest.fn(),
      destroy: jest.fn(),
      end: jest.fn(),
      writable: true
    };
    return mockSocketInstance;
  };

  return {
    createConnection: jest.fn((options, connectCallback) => {
      const socket = createMockSocket();
      connectCallback();
      return socket;
    })
  };
});

function loadEnvConfig() {
  if (process.env.TEST_MPV_PATH && process.env.TEST_VIDEO_PATH) {
    return { mpvPath: process.env.TEST_MPV_PATH, videoPath: process.env.TEST_VIDEO_PATH };
  }

  const envPath = path.join(__dirname, '..', 'eval_file', '.env');
  if (!fs.existsSync(envPath)) {
    return { mpvPath: null, videoPath: null };
  }

  const envContent = fs.readFileSync(envPath, 'utf-8');
  const config = {};
  envContent.split('\n').forEach(line => {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) return;
    const match = trimmed.match(/^(\w+)\s*=\s*"?([^"]*)"?/);
    if (match) {
      config[match[1]] = match[2];
    }
  });

  return {
    mpvPath: config.TEST_MPV_PATH || null,
    videoPath: config.TEST_VIDEO_PATH || null
  };
}

const { mpvPath: TEST_MPV_PATH, videoPath: TEST_VIDEO_PATH } = loadEnvConfig();

function shouldRunIntegration() {
  return !!(TEST_MPV_PATH && TEST_VIDEO_PATH &&
    fs.existsSync(TEST_MPV_PATH) && fs.existsSync(TEST_VIDEO_PATH));
}

function describeIntegration(description, fn) {
  if (shouldRunIntegration()) {
    describe(description, fn);
  } else {
    describe.skip(description + ' (需要设置 TEST_MPV_PATH 和 TEST_VIDEO_PATH 环境变量)', fn);
  }
}

describe('MPVClient', () => {
  let client;
  let netMock;

  beforeEach(() => {
    client = new MPVClient();
    netMock = require('net');
  });

  afterEach(() => {
    jest.clearAllMocks();
    if (client.socket) {
      client.disconnect();
    }
  });

  describe('connect', () => {
    test('应该成功连接到指定端口', async () => {
      await expect(client.connect('127.0.0.1', 6666)).resolves.toBeUndefined();
      expect(netMock.createConnection).toHaveBeenCalledWith(
        { host: '127.0.0.1', port: 6666 },
        expect.any(Function)
      );
    });

    test('应该使用命名管道连接', async () => {
      const pipePath = '\\\\.\\pipe\\test-pipe';
      await client.connect(null, pipePath);
      expect(netMock.createConnection).toHaveBeenCalledWith(
        { path: pipePath },
        expect.any(Function)
      );
    });

    test('应该销毁旧连接再建立新连接', async () => {
      await client.connect('127.0.0.1', 6666);
      const oldSocket = client.socket;
      await client.connect('127.0.0.1', 7777);
      expect(oldSocket.destroy).toHaveBeenCalled();
    });
  });

  describe('sendCommand', () => {
    beforeEach(async () => {
      await client.connect('127.0.0.1', 6666);
    });

    test('应该按 MPV JSON IPC 格式发送 loadfile 命令', async () => {
      client.socket.write.mockImplementation((data, callback) => {
        if (callback) callback();
        return true;
      });

      const mediaFilePath = path.join('media', 'sample.mp4');
      const loadPromise = client.loadFile(mediaFilePath);

      const writtenData = client.socket.write.mock.calls[0][0];
      const parsed = JSON.parse(writtenData);
      client.handleData(JSON.stringify({ request_id: parsed.request_id, error: 'success', data: null }) + '\n');

      expect(parsed.command[0]).toBe('loadfile');
      expect(parsed.command).toContain(mediaFilePath);
      expect(typeof parsed.request_id).toBe('number');
      await expect(loadPromise).resolves.toBeNull();
    });

    test('应该按 MPV JSON IPC 格式发送 get_property 命令', async () => {
      client.socket.write.mockImplementation((data, callback) => {
        if (callback) callback();
        return true;
      });

      const propertyPromise = client.getProperty('media-title');

      const writtenData = client.socket.write.mock.calls[0][0];
      const parsed = JSON.parse(writtenData);
      client.handleData(JSON.stringify({ request_id: parsed.request_id, error: 'success', data: 'demo-title' }) + '\n');

      expect(parsed.command[0]).toBe('get_property');
      expect(parsed.command).toContain('media-title');
      await expect(propertyPromise).resolves.toBe('demo-title');
    });

    test('应该把 error=success 视为成功响应', async () => {
      client.socket.write.mockImplementation((data, callback) => {
        if (callback) callback();
        return true;
      });

      const propertyPromise = client.getProperty('time-pos');

      const writtenData = client.socket.write.mock.calls[0][0];
      const parsed = JSON.parse(writtenData);
      client.handleData(JSON.stringify({ request_id: parsed.request_id, error: 'success', data: 42.5 }) + '\n');

      await expect(propertyPromise).resolves.toBe(42.5);
    });

    test('应该处理分片到达的 JSON IPC 响应', async () => {
      client.socket.write.mockImplementation((data, callback) => {
        if (callback) callback();
        return true;
      });

      const propertyPromise = client.getProperty('duration');
      const writtenData = client.socket.write.mock.calls[0][0];
      const parsed = JSON.parse(writtenData);

      const response = JSON.stringify({ request_id: parsed.request_id, error: 'success', data: 1800 });
      const splitIndex = Math.floor(response.length / 2);

      client.handleData(response.slice(0, splitIndex));
      client.handleData(response.slice(splitIndex) + '\n');

      await expect(propertyPromise).resolves.toBe(1800);
    });

    test('应该在未连接时拒绝发送命令', async () => {
      const disconnectedClient = new MPVClient();
      await expect(disconnectedClient.getProperty('media-title')).rejects.toThrow('未连接');
    });

    test('应该在 socket 写入失败时拒绝', async () => {
      client.socket.write.mockImplementation((data, callback) => {
        if (callback) callback(new Error('write EPIPE'));
        return false;
      });

      await expect(client.getProperty('time-pos')).rejects.toThrow('EPIPE');
    });

    test('应该处理非 success 错误响应', async () => {
      client.socket.write.mockImplementation((data, callback) => {
        if (callback) callback();
        return true;
      });

      const propertyPromise = client.getProperty('chapter-list');
      const writtenData = client.socket.write.mock.calls[0][0];
      const parsed = JSON.parse(writtenData);
      client.handleData(JSON.stringify({ request_id: parsed.request_id, error: 'property unavailable', data: null }) + '\n');

      await expect(propertyPromise).rejects.toThrow('property unavailable');
    });
  });

  describe('disconnect', () => {
    test('应该正确断开连接', async () => {
      await client.connect('127.0.0.1', 6666);
      const socket = client.socket;
      client.disconnect();

      expect(socket.end).toHaveBeenCalled();
    });

    test('应该清理 responseBuffer', async () => {
      await client.connect('127.0.0.1', 6666);
      client.responseBuffer = 'partial data';
      client.disconnect();

      expect(client.responseBuffer).toBe('');
    });
  });

  describe('getMediaTitle', () => {
    test('应该返回媒体标题', async () => {
      await client.connect('127.0.0.1', 6666);
      client.socket.write.mockImplementation((data, callback) => {
        if (callback) callback();
        return true;
      });

      const titlePromise = client.getMediaTitle();
      const writtenData = client.socket.write.mock.calls[0][0];
      const parsed = JSON.parse(writtenData);
      client.handleData(JSON.stringify({ request_id: parsed.request_id, error: 'success', data: 'My Movie' }) + '\n');

      await expect(titlePromise).resolves.toBe('My Movie');
    });

    test('应该在获取失败时返回 null', async () => {
      await client.connect('127.0.0.1', 6666);
      client.socket.write.mockImplementation((data, callback) => {
        if (callback) callback();
        return true;
      });

      const titlePromise = client.getMediaTitle();
      const writtenData = client.socket.write.mock.calls[0][0];
      const parsed = JSON.parse(writtenData);
      client.handleData(JSON.stringify({ request_id: parsed.request_id, error: 'property unavailable', data: null }) + '\n');

      await expect(titlePromise).resolves.toBeNull();
    });
  });

  describe('socket close event', () => {
    test('应该在 socket 关闭时拒绝所有 pending 请求', async () => {
      await client.connect('127.0.0.1', 6666);
      client.socket.write.mockImplementation((data, callback) => {
        if (callback) callback();
        return true;
      });

      const promise = client.getProperty('time-pos');
      const writtenData = client.socket.write.mock.calls[0][0];
      const parsed = JSON.parse(writtenData);

      const closeHandler = client.socket.on.mock.calls.find(c => c[0] === 'close');
      closeHandler[1]();

      await expect(promise).rejects.toThrow('MPV 连接已关闭');
    });
  });

});
