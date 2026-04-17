const WebSocket = require('ws');

describe('SyncServer', () => {
  let SyncServer;
  let server;

  beforeAll(() => {
    SyncServer = require('../src/sync-server');
  });

  afterEach((done) => {
    if (server) {
      server.destroy(() => {
        server = null;
        done();
      });
    } else {
      done();
    }
  });

  test('starts listening on specified port', (done) => {
    server = new SyncServer({ port: 0 });
    server.start(() => {
      expect(server.port).toBeGreaterThan(0);
      expect(server.listening).toBe(true);
      done();
    });
  });

  test('emits client-joined when a client connects', (done) => {
    server = new SyncServer({ port: 0 });
    server.start(() => {
      server.on('client-joined', (clientId) => {
        expect(typeof clientId).toBe('number');
      });

      const ws = new WebSocket(`ws://127.0.0.1:${server.port}`);
      ws.on('open', () => {
        expect(server.clientCount).toBe(1);
        ws.close();
      });
      ws.on('close', () => done());
    });
  });

  test('emits client-left when a client disconnects', (done) => {
    server = new SyncServer({ port: 0 });
    server.start(() => {
      server.on('client-left', (clientId) => {
        expect(typeof clientId).toBe('number');
        done();
      });

      const ws = new WebSocket(`ws://127.0.0.1:${server.port}`);
      ws.on('open', () => ws.close());
    });
  });

  test('broadcasts message from one client to others', (done) => {
    server = new SyncServer({ port: 0 });
    server.start(() => {
      const msg = JSON.stringify({ type: 'sync', timePos: 42.5 });
      let received = false;

      const ws1 = new WebSocket(`ws://127.0.0.1:${server.port}`);
      const ws2 = new WebSocket(`ws://127.0.0.1:${server.port}`);

      ws2.on('message', (data) => {
        if (received) return;
        received = true;
        expect(data.toString()).toBe(msg);
        ws1.close();
        ws2.close();
      });

      let ready = 0;
      const trySend = () => {
        ready++;
        if (ready === 2) ws1.send(msg);
      };

      ws1.on('open', trySend);
      ws2.on('open', trySend);

      let closed = 0;
      const onClose = () => {
        closed++;
        if (closed === 2) done();
      };
      ws1.on('close', onClose);
      ws2.on('close', onClose);
    });
  });

  test('responds to ping with pong', (done) => {
    server = new SyncServer({ port: 0 });
    server.start(() => {
      const ws = new WebSocket(`ws://127.0.0.1:${server.port}`);
      ws.on('open', () => {
        ws.send(JSON.stringify({ type: 'ping', ts: Date.now() }));
      });
      ws.on('message', (data) => {
        const msg = JSON.parse(data.toString());
        expect(msg.type).toBe('pong');
        ws.close();
      });
      ws.on('close', () => done());
    });
  });

  test('does not broadcast ping messages', (done) => {
    server = new SyncServer({ port: 0 });
    server.start(() => {
      const ws1 = new WebSocket(`ws://127.0.0.1:${server.port}`);
      const ws2 = new WebSocket(`ws://127.0.0.1:${server.port}`);

      let timeout;
      ws2.on('message', () => {
        clearTimeout(timeout);
        done.fail('should not receive ping broadcast');
      });

      let ready = 0;
      const trySend = () => {
        ready++;
        if (ready === 2) {
          ws1.send(JSON.stringify({ type: 'ping', ts: Date.now() }));
          timeout = setTimeout(() => {
            ws1.close();
            ws2.close();
            done();
          }, 300);
        }
      };
      ws1.on('open', trySend);
      ws2.on('open', trySend);
    });
  });

  test('tracks connected client count', (done) => {
    server = new SyncServer({ port: 0 });
    server.start(() => {
      expect(server.clientCount).toBe(0);

      const ws1 = new WebSocket(`ws://127.0.0.1:${server.port}`);
      ws1.on('open', () => {
        expect(server.clientCount).toBe(1);
        const ws2 = new WebSocket(`ws://127.0.0.1:${server.port}`);
        ws2.on('open', () => {
          expect(server.clientCount).toBe(2);
          ws2.close();
        });
        ws2.on('close', () => {
          setTimeout(() => {
            expect(server.clientCount).toBe(1);
            ws1.close();
          }, 50);
        });
      });
      ws1.on('close', () => {
        setTimeout(() => {
          expect(server.clientCount).toBe(0);
          done();
        }, 50);
      });
    });
  });

  test('destroy closes all connections', (done) => {
    server = new SyncServer({ port: 0 });
    server.start(() => {
      const ws = new WebSocket(`ws://127.0.0.1:${server.port}`);
      ws.on('close', () => {
        expect(server.listening).toBe(false);
        done();
      });
      ws.on('open', () => {
        server.destroy();
      });
    });
  });

  test('emits message event when client sends data', (done) => {
    server = new SyncServer({ port: 0 });
    server.start(() => {
      const payload = { type: 'sync', timePos: 10 };
      const ws = new WebSocket(`ws://127.0.0.1:${server.port}`);

      server.on('message', (clientId, data) => {
        expect(data).toEqual(payload);
        ws.close();
      });

      ws.on('open', () => {
        ws.send(JSON.stringify(payload));
      });
      ws.on('close', () => done());
    });
  });

  test('responds with matched=true when file hash is the same', (done) => {
    server = new SyncServer({ port: 0, hostFileHash: 'abc123' });
    server.start(() => {
      const ws = new WebSocket(`ws://127.0.0.1:${server.port}`);

      ws.on('open', () => {
        ws.send(JSON.stringify({ type: 'verify-file-hash', hash: 'abc123' }));
      });

      ws.on('message', (data) => {
        const msg = JSON.parse(data.toString());
        if (msg.type !== 'verify-file-hash-result') {
          return;
        }

        expect(msg.matched).toBe(true);
        expect(msg.reason).toBeNull();
        ws.close();
      });

      ws.on('close', () => done());
    });
  });

  test('responds with matched=false when file hash differs', (done) => {
    server = new SyncServer({ port: 0, hostFileHash: 'host-hash' });
    server.start(() => {
      const ws = new WebSocket(`ws://127.0.0.1:${server.port}`);

      ws.on('open', () => {
        ws.send(JSON.stringify({ type: 'verify-file-hash', hash: 'client-hash' }));
      });

      ws.on('message', (data) => {
        const msg = JSON.parse(data.toString());
        if (msg.type !== 'verify-file-hash-result') {
          return;
        }

        expect(msg.matched).toBe(false);
        expect(msg.reason).toBe('hash_mismatch');
        ws.close();
      });

      ws.on('close', () => done());
    });
  });

  test('does not broadcast hash verify request to other clients', (done) => {
    server = new SyncServer({ port: 0, hostFileHash: 'host-hash' });
    server.start(() => {
      const ws1 = new WebSocket(`ws://127.0.0.1:${server.port}`);
      const ws2 = new WebSocket(`ws://127.0.0.1:${server.port}`);
      let timeoutId;

      ws2.on('message', (data) => {
        const msg = JSON.parse(data.toString());
        if (msg.type === 'verify-file-hash-result' || msg.type === 'verify-file-hash') {
          clearTimeout(timeoutId);
          ws1.close();
          ws2.close();
          done(new Error('hash verify messages should not be broadcast'));
        }
      });

      ws1.on('message', (data) => {
        const msg = JSON.parse(data.toString());
        if (msg.type === 'verify-file-hash-result') {
          clearTimeout(timeoutId);
          ws1.close();
          ws2.close();
        }
      });

      let ready = 0;
      const trySend = () => {
        ready++;
        if (ready === 2) {
          ws1.send(JSON.stringify({ type: 'verify-file-hash', hash: 'host-hash' }));
          timeoutId = setTimeout(() => {
            ws1.close();
            ws2.close();
          }, 200);
        }
      };

      ws1.on('open', trySend);
      ws2.on('open', trySend);

      let closed = 0;
      const onClose = () => {
        closed++;
        if (closed === 2) {
          done();
        }
      };
      ws1.on('close', onClose);
      ws2.on('close', onClose);
    });
  });
});
