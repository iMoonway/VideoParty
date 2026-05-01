const WebSocket = require('ws');

describe('SyncClient', () => {
  let SyncServer, SyncClient;
  let server;
  let client;

  beforeAll(() => {
    SyncServer = require('../src/sync-server');
    SyncClient = require('../src/sync-client');
  });

  afterEach((done) => {
    if (client) {
      client.disconnect();
      client = null;
    }
    if (server) {
      server.destroy(() => {
        server = null;
        done();
      });
    } else {
      done();
    }
  });

  function createServerAndClient(callback) {
    server = new SyncServer({ port: 0 });
    server.start(() => {
      client = new SyncClient();
      client.connect('127.0.0.1', server.port, () => {
        callback();
      });
    });
  }

  test('connects to a sync server', (done) => {
    createServerAndClient(() => {
      expect(client.connected).toBe(true);
      done();
    });
  });

  test('disconnects from server', (done) => {
    createServerAndClient(() => {
      client.disconnect();
      expect(client.connected).toBe(false);
      done();
    });
  });

  test('emits disconnected event when server closes', (done) => {
    createServerAndClient(() => {
      client.on('disconnected', () => {
        expect(client.connected).toBe(false);
        done();
      });
      server.destroy(() => { server = null; });
    });
  });

  test('sends messages to server', (done) => {
    createServerAndClient(() => {
      const payload = { type: 'sync', timePos: 30 };
      server.on('message', (clientId, data) => {
        expect(data).toEqual(payload);
        done();
      });
      client.send(payload);
    });
  });

  test('receives broadcast messages from server', (done) => {
    createServerAndClient(() => {
      const ws2 = new WebSocket(`ws://127.0.0.1:${server.port}`);
      ws2.on('open', () => {
        ws2.send(JSON.stringify({ type: 'chat', text: 'hello' }));
      });

      client.on('message', (data) => {
        if (data.type === 'chat') {
          expect(data.text).toBe('hello');
          ws2.close();
          done();
        }
      });
    });
  });

  test('ping/pong measures latency', (done) => {
    createServerAndClient(() => {
      client.on('pong', (latency) => {
        expect(typeof latency).toBe('number');
        expect(latency).toBeGreaterThanOrEqual(0);
        done();
      });
      client.ping();
    });
  });

  test('does not connect when already connected', (done) => {
    createServerAndClient(() => {
      const result = client.connect('127.0.0.1', server.port, () => {});
      expect(result).toBe(false);
      done();
    });
  });

  test('send returns false when not connected', () => {
    client = new SyncClient();
    const result = client.send({ type: 'test' });
    expect(result).toBe(false);
  });

  test('verifyFileHash resolves matched=true when host hash is same', (done) => {
    server = new SyncServer({ port: 0, hostFileHash: 'same-hash' });
    server.start(() => {
      client = new SyncClient();
      client.connect('127.0.0.1', server.port, async () => {
        const result = await client.verifyFileHash('same-hash', 500);
        expect(result.matched).toBe(true);
        done();
      });
    });
  });

  test('verifyFileHash resolves matched=false when host hash differs', (done) => {
    server = new SyncServer({ port: 0, hostFileHash: 'host-hash' });
    server.start(() => {
      client = new SyncClient();
      client.connect('127.0.0.1', server.port, async () => {
        const result = await client.verifyFileHash('client-hash', 500);
        expect(result.matched).toBe(false);
        expect(result.reason).toBe('hash_mismatch');
        done();
      });
    });
  });

  test('verifyFileHash rejects when not connected', async () => {
    client = new SyncClient();
    await expect(client.verifyFileHash('abc123')).rejects.toThrow('未连接到同步服务端');
  });
});
