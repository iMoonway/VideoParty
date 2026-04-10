const path = require('path');
const MPVClient = require('../src/mpv-client');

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

describe('MPVClient', () => {
  let client;
  let net;

  beforeEach(() => {
    client = new MPVClient();
    net = require('net');
  });

  afterEach(() => {
    jest.clearAllMocks();
  });

  describe('connect', () => {
    test('应该成功连接到指定端口', async () => {
      await expect(client.connect('127.0.0.1', 6666)).resolves.toBeUndefined();
      expect(net.createConnection).toHaveBeenCalledWith(
        { host: '127.0.0.1', port: 6666 },
        expect.any(Function)
      );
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
  });

  describe('disconnect', () => {
    test('应该正确断开连接', async () => {
      await client.connect('127.0.0.1', 6666);
      const socket = client.socket;
      client.disconnect();

      expect(socket.end).toHaveBeenCalled();
    });
  });
});
