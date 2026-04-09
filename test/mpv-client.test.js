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

    test('应该正确发送 loadfile 命令', async () => {
      client.socket.write.mockImplementation((data, callback) => {
        if (callback) callback();
        return true;
      });

      const loadPromise = client.loadFile('D:\\video.mp4');

      const writtenData = client.socket.write.mock.calls[0][0];
      const parsed = JSON.parse(writtenData);
      client.handleData(JSON.stringify({ rid: parsed.rid, data: null }) + '\n');

      expect(parsed.command).toBe('loadfile');
      expect(parsed.args).toContain('D:\\video.mp4');
      await expect(loadPromise).resolves.toBeNull();
    });

    test('应该正确发送 get_property 命令', async () => {
      client.socket.write.mockImplementation((data, callback) => {
        if (callback) callback();
        return true;
      });

      const propertyPromise = client.getProperty('media-title');

      const writtenData = client.socket.write.mock.calls[0][0];
      const parsed = JSON.parse(writtenData);
      client.handleData(JSON.stringify({ rid: parsed.rid, data: 'demo-title' }) + '\n');

      expect(parsed.command).toBe('get_property');
      expect(parsed.args).toContain('media-title');
      await expect(propertyPromise).resolves.toBe('demo-title');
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
