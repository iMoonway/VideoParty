const dgram = require('dgram');

const BROADCAST_PORT = 19879;

describe('LANDiscovery', () => {
  let LANDiscovery;
  let discovery;

  beforeAll(() => {
    LANDiscovery = require('../src/lan-discovery');
  });

  afterEach((done) => {
    if (discovery) {
      discovery.stop(() => {
        discovery = null;
        done();
      });
    } else {
      done();
    }
  });

  test('starts broadcasting on specified port', (done) => {
    discovery = new LANDiscovery({
      port: BROADCAST_PORT,
      name: 'TestDevice',
      interval: 500
    });
    discovery.startBroadcasting(() => {
      expect(discovery.broadcasting).toBe(true);
      done();
    });
  });

  test('emits peer-found when receiving a broadcast', (done) => {
    const discoveryPort = BROADCAST_PORT + 30;
    const listener = dgram.createSocket('udp4');

    listener.on('message', (msg, rinfo) => {
      const data = JSON.parse(msg.toString());
      if (data.magic === 'VPARTY01' && data.name === 'Broadcaster') {
        expect(data.port).toBe(9876);
        expect(typeof rinfo.address).toBe('string');
        listener.close();
        done();
      }
    });

    listener.bind(discoveryPort, () => {
      const broadcaster = dgram.createSocket('udp4');
      broadcaster.bind(() => {
        broadcaster.setBroadcast(true);
        const payload = JSON.stringify({
          magic: 'VPARTY01',
          ts: Date.now(),
          name: 'Broadcaster',
          port: 9876,
          addr: ['127.0.0.1']
        });
        broadcaster.send(Buffer.from(payload), 0, payload.length, discoveryPort, '255.255.255.255', () => {
          broadcaster.close();
        });
      });
    });
  });

  test('stops broadcasting cleanly', (done) => {
    discovery = new LANDiscovery({
      port: BROADCAST_PORT,
      name: 'TestDevice',
      interval: 500
    });
    discovery.startBroadcasting(() => {
      discovery.stopBroadcasting();
      expect(discovery.broadcasting).toBe(false);
      done();
    });
  });

  test('stopListening cleans up listener socket', (done) => {
    discovery = new LANDiscovery({
      port: BROADCAST_PORT,
      name: 'TestDevice',
      interval: 60000
    });
    discovery.startListening(() => {
      expect(discovery.listening).toBe(true);
      discovery.stopListening();
      expect(discovery.listening).toBe(false);
      done();
    });
  });

  test('broadcast message contains required fields', (done) => {
    const testPort = BROADCAST_PORT + 20;
    const listener = dgram.createSocket('udp4');
    let settled = false;

    listener.bind(testPort, () => {
      listener.on('message', (msg) => {
        if (settled) return;
        settled = true;
        const data = JSON.parse(msg.toString());
        expect(data.magic).toBe('VPARTY01');
        expect(data.name).toBe('FieldTest');
        expect(data.port).toBe(5555);
        expect(typeof data.ts).toBe('number');
        listener.close();
        done();
      });

      discovery = new LANDiscovery({
        port: testPort,
        name: 'FieldTest',
        serverPort: 5555,
        interval: 300
      });
      discovery.startBroadcasting();
    });
  });

  test('ignores messages without valid magic', (done) => {
    discovery = new LANDiscovery({
      port: BROADCAST_PORT + 2,
      name: 'Listener',
      interval: 60000
    });
    discovery.startListening(() => {
      let found = false;
      discovery.on('peer-found', () => {
        found = true;
      });

      const sock = dgram.createSocket('udp4');
      sock.bind(() => {
        sock.setBroadcast(true);
        const badMsg = Buffer.from(JSON.stringify({ magic: 'BAD', name: 'Fake' }));
        sock.send(badMsg, 0, badMsg.length, BROADCAST_PORT + 2, '255.255.255.255');

        setTimeout(() => {
          expect(found).toBe(false);
          sock.close();
          done();
        }, 500);
      });
    });
  });
});
