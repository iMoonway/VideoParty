const { createWebRTCSyncRoom, normalizeSignalServerUrl } = require('../src/webrtc-sync-room');

class MockDataChannel {
  constructor(label) {
    this.label = label;
    this.readyState = 'connecting';
    this.sent = [];
    this.peer = null;
    this.onopen = null;
    this.onmessage = null;
    this.onclose = null;
  }

  linkPeer(peer) {
    this.peer = peer;
  }

  send(data) {
    this.sent.push(data);
    if (this.peer && typeof this.peer.onmessage === 'function') {
      this.peer.onmessage({ data });
    }
  }

  open() {
    this.readyState = 'open';
    if (typeof this.onopen === 'function') {
      this.onopen();
    }
  }

  close() {
    this.readyState = 'closed';
    if (typeof this.onclose === 'function') {
      this.onclose();
    }
  }
}

class MockPeerConnectionFactory {
  constructor() {
    this.instances = [];
    this.pending = null;
    this.counter = 0;
  }

  create = (config) => {
    const instance = new MockPeerConnection(config, this, ++this.counter);
    this.instances.push(instance);

    if (this.pending) {
      instance.partner = this.pending;
      this.pending.partner = instance;
      this.pending = null;
    } else {
      this.pending = instance;
    }

    return instance;
  };

  maybeLink(instance) {
    if (!instance.partner) {
      return;
    }

    const offerer = instance.channel ? instance : instance.partner.channel ? instance.partner : null;
    const answerer = offerer === instance ? instance.partner : instance;

    if (!offerer || !answerer) {
      return;
    }

    if (!offerer.localDescription || !offerer.remoteDescription || !answerer.localDescription || !answerer.remoteDescription) {
      return;
    }

    if (offerer.remoteChannelCreated) {
      return;
    }

    const remoteChannel = new MockDataChannel(offerer.channel.label);
    offerer.channel.linkPeer(remoteChannel);
    remoteChannel.linkPeer(offerer.channel);
    offerer.remoteChannelCreated = true;

    if (typeof answerer.ondatachannel === 'function') {
      answerer.ondatachannel({ channel: remoteChannel });
    }

    offerer.channel.open();
    remoteChannel.open();
  }
}

class MockPeerConnection {
  constructor(config, factory, id) {
    this.config = config;
    this.factory = factory;
    this.id = id;
    this.channel = null;
    this.partner = null;
    this.remoteChannelCreated = false;
    this.localDescription = null;
    this.remoteDescription = null;
    this.ondatachannel = null;
    this.onicecandidate = null;
  }

  createDataChannel(label) {
    this.channel = new MockDataChannel(label);
    return this.channel;
  }

  async createOffer() {
    return { type: 'offer', sdp: `offer-${this.id}` };
  }

  async createAnswer() {
    return { type: 'answer', sdp: `answer-${this.id}` };
  }

  async setLocalDescription(description) {
    this.localDescription = description;
    this.factory.maybeLink(this);
  }

  async setRemoteDescription(description) {
    this.remoteDescription = description;
    this.factory.maybeLink(this);
  }

  async addIceCandidate() {}

  close() {
    if (this.channel) {
      this.channel.close();
    }
  }
}

class MockWebSocket {
  constructor(url) {
    this.url = url;
    this.readyState = 0;
    this.sent = [];
    this.serverHandler = null;
    this.onopen = null;
    this.onmessage = null;
    this.onclose = null;
    this.onerror = null;
  }

  send(data) {
    const parsed = JSON.parse(data);
    this.sent.push(parsed);
    if (typeof this.serverHandler === 'function') {
      this.serverHandler(parsed, this);
    }
  }

  open() {
    this.readyState = 1;
    if (typeof this.onopen === 'function') {
      this.onopen();
    }
  }

  emitMessage(message) {
    if (typeof this.onmessage === 'function') {
      this.onmessage({ data: JSON.stringify(message) });
    }
  }

  close() {
    this.readyState = 3;
    if (typeof this.onclose === 'function') {
      this.onclose();
    }
  }
}

function createJsonResponse(payload, status = 200) {
  return {
    ok: status >= 200 && status < 300,
    status,
    async json() {
      return payload;
    }
  };
}

function flushAsync() {
  return new Promise((resolve) => setImmediate(resolve));
}

describe('WebRTCSyncRoom', () => {
  test('应该规范化裸信令服务器地址', () => {
    expect(normalizeSignalServerUrl('127.0.0.1:8787')).toBe('http://127.0.0.1:8787');
    expect(normalizeSignalServerUrl('https://example.com/')).toBe('https://example.com');
  });

  test('房主创建房间时应透传自定义 roomId', async () => {
    const fetchImpl = jest.fn(async (url, options) => {
      expect(url).toBe('http://127.0.0.1:8787/api/rooms');
      expect(options.headers).toEqual({
        'content-type': 'application/json',
        authorization: 'Bearer host-api-token'
      });
      expect(JSON.parse(options.body)).toEqual({
        password: 'host-room-pass',
        roomId: 'custom-room'
      });

      return createJsonResponse({
        success: true,
        roomId: 'custom-room',
        hostToken: 'host-token',
        stunServer: { host: 'stun.cloudflare.com', port: 3478 }
      }, 201);
    });

    let socket = null;
    const room = createWebRTCSyncRoom({
      fetchImpl,
      webSocketFactory: (url) => {
        socket = new MockWebSocket(url);
        return socket;
      },
      peerConnectionFactory: new MockPeerConnectionFactory().create
    });

    const hostPromise = room.host({
      serverUrl: '127.0.0.1:8787',
      localFileHash: 'same-hash',
      roomId: 'custom-room',
      password: 'host-room-pass',
      apiToken: 'host-api-token'
    });
    await flushAsync();

    socket.open();
    socket.emitMessage({ type: 'welcome', role: 'host', peerId: 'host', peers: [] });

    await expect(hostPromise).resolves.toEqual({
      roomId: 'custom-room',
      role: 'host',
      stunServer: { host: 'stun.cloudflare.com', port: 3478 }
    });
  });

  test('房主与观众应通过信令完成握手、hash 校验并收发 sync 消息', async () => {
    const events = [];
    const sockets = [];
    const peerConnectionFactory = new MockPeerConnectionFactory();
    const fetchImpl = jest.fn(async (url, options) => {
      if (url === 'http://127.0.0.1:8787/api/rooms') {
        expect(options.method).toBe('POST');
        expect(options.headers.authorization).toBe('Bearer shared-api-token');
        expect(JSON.parse(options.body)).toEqual({
          password: 'host-room-pass',
          roomId: undefined
        });
        return createJsonResponse({
          success: true,
          roomId: 'room-123',
          hostToken: 'host-token',
          stunServer: { host: 'stun.cloudflare.com', port: 3478 }
        }, 201);
      }

      if (url === 'http://127.0.0.1:8787/api/rooms/room-123/join') {
        expect(options.method).toBe('POST');
        expect(options.headers.authorization).toBe('Bearer shared-api-token');
        expect(JSON.parse(options.body)).toEqual({
          password: 'join-room-pass'
        });
        return createJsonResponse({
          success: true,
          roomId: 'room-123',
          role: 'audience',
          peerId: 'peer-1',
          peerToken: 'peer-token',
          stunServer: { host: 'stun.cloudflare.com', port: 3478 }
        });
      }

      throw new Error(`Unexpected fetch URL: ${url}`);
    });

    const webSocketFactory = (url) => {
      const socket = new MockWebSocket(url);
      sockets.push(socket);
      return socket;
    };

    const hostRoom = createWebRTCSyncRoom({
      fetchImpl,
      webSocketFactory,
      peerConnectionFactory: peerConnectionFactory.create,
      onEvent: (event) => events.push(event)
    });
    const audienceRoom = createWebRTCSyncRoom({
      fetchImpl,
      webSocketFactory,
      peerConnectionFactory: peerConnectionFactory.create,
      onEvent: (event) => events.push(event)
    });

    const relaySignal = (message, sourceSocket) => {
      const targetSocket = sourceSocket === sockets[0] ? sockets[1] : sockets[0];
      if (!targetSocket) {
        return;
      }

      if (sourceSocket === sockets[0]) {
        targetSocket.emitMessage({
          ...message,
          sourcePeerId: 'host'
        });
        return;
      }

      targetSocket.emitMessage({
        ...message,
        sourcePeerId: 'peer-1',
        targetPeerId: 'host'
      });
    };

    const hostPromise = hostRoom.host({
      serverUrl: '127.0.0.1:8787',
      localFileHash: 'same-hash',
      password: 'host-room-pass',
      apiToken: 'shared-api-token'
    });
    await flushAsync();

    const hostSocket = sockets[0];
    hostSocket.serverHandler = relaySignal;
    hostSocket.open();
    hostSocket.emitMessage({ type: 'welcome', role: 'host', peerId: 'host', peers: [] });

    await expect(hostPromise).resolves.toEqual({
      roomId: 'room-123',
      role: 'host',
      stunServer: { host: 'stun.cloudflare.com', port: 3478 }
    });

    const joinPromise = audienceRoom.join({
      serverUrl: '127.0.0.1:8787',
      roomId: 'room-123',
      localFileHash: 'same-hash',
      password: 'join-room-pass',
      apiToken: 'shared-api-token'
    });
    await flushAsync();

    const audienceSocket = sockets[1];
    audienceSocket.serverHandler = relaySignal;
    audienceSocket.open();
    audienceSocket.emitMessage({ type: 'welcome', role: 'audience', peerId: 'peer-1' });
    hostSocket.emitMessage({ type: 'peer-joined', peerId: 'peer-1' });

    await expect(joinPromise).resolves.toEqual({
      roomId: 'room-123',
      role: 'audience',
      peerId: 'peer-1',
      stunServer: { host: 'stun.cloudflare.com', port: 3478 }
    });

    await hostRoom.broadcastSync({ type: 'sync', timePos: 12, paused: true, duration: 42, ts: 1 });

    expect(events).toContainEqual({
      type: 'sync-message',
      data: { type: 'sync', timePos: 12, paused: true, duration: 42, ts: 1 }
    });
    expect(events).toContainEqual({
      type: 'status',
      status: { role: 'host', mode: 'webrtc', roomId: 'room-123', clients: 1 }
    });
    expect(events).toContainEqual({
      type: 'status',
      status: { role: 'client', mode: 'webrtc', roomId: 'room-123' }
    });
  });

  test('hash 不一致时观众加入应失败', async () => {
    const sockets = [];
    const peerConnectionFactory = new MockPeerConnectionFactory();
    const fetchImpl = jest.fn(async (url) => {
      if (url === 'http://127.0.0.1:8787/api/rooms') {
        return createJsonResponse({
          success: true,
          roomId: 'room-123',
          hostToken: 'host-token',
          stunServer: { host: 'stun.cloudflare.com', port: 3478 }
        }, 201);
      }

      if (url === 'http://127.0.0.1:8787/api/rooms/room-123/join') {
        return createJsonResponse({
          success: true,
          roomId: 'room-123',
          role: 'audience',
          peerId: 'peer-1',
          peerToken: 'peer-token',
          stunServer: { host: 'stun.cloudflare.com', port: 3478 }
        });
      }

      throw new Error(`Unexpected fetch URL: ${url}`);
    });

    const webSocketFactory = (url) => {
      const socket = new MockWebSocket(url);
      sockets.push(socket);
      return socket;
    };

    const hostRoom = createWebRTCSyncRoom({
      fetchImpl,
      webSocketFactory,
      peerConnectionFactory: peerConnectionFactory.create
    });
    const audienceRoom = createWebRTCSyncRoom({
      fetchImpl,
      webSocketFactory,
      peerConnectionFactory: peerConnectionFactory.create
    });

    const relaySignal = (message, sourceSocket) => {
      const targetSocket = sourceSocket === sockets[0] ? sockets[1] : sockets[0];
      if (!targetSocket) {
        return;
      }

      if (sourceSocket === sockets[0]) {
        targetSocket.emitMessage({ ...message, sourcePeerId: 'host' });
      } else {
        targetSocket.emitMessage({ ...message, sourcePeerId: 'peer-1', targetPeerId: 'host' });
      }
    };

    const hostPromise = hostRoom.host({
      serverUrl: '127.0.0.1:8787',
      localFileHash: 'host-hash'
    });
    await flushAsync();

    sockets[0].serverHandler = relaySignal;
    sockets[0].open();
    sockets[0].emitMessage({ type: 'welcome', role: 'host', peerId: 'host', peers: [] });
    await hostPromise;

    const joinPromise = audienceRoom.join({
      serverUrl: '127.0.0.1:8787',
      roomId: 'room-123',
      localFileHash: 'different-hash'
    });
    await flushAsync();

    sockets[1].serverHandler = relaySignal;
    sockets[1].open();
    sockets[1].emitMessage({ type: 'welcome', role: 'audience', peerId: 'peer-1' });
    sockets[0].emitMessage({ type: 'peer-joined', peerId: 'peer-1' });

    await expect(joinPromise).rejects.toThrow('影片文件不一致，无法加入房间');
  });

  test('房主关闭房间时应发送 close-room 并通知观众断开', async () => {
    const events = [];
    const sockets = [];
    const peerConnectionFactory = new MockPeerConnectionFactory();
    const fetchImpl = jest.fn(async (url) => {
      if (url === 'http://127.0.0.1:8787/api/rooms') {
        return createJsonResponse({
          success: true,
          roomId: 'room-123',
          hostToken: 'host-token',
          stunServer: { host: 'stun.cloudflare.com', port: 3478 }
        }, 201);
      }

      if (url === 'http://127.0.0.1:8787/api/rooms/room-123/join') {
        return createJsonResponse({
          success: true,
          roomId: 'room-123',
          role: 'audience',
          peerId: 'peer-1',
          peerToken: 'peer-token',
          stunServer: { host: 'stun.cloudflare.com', port: 3478 }
        });
      }

      throw new Error(`Unexpected fetch URL: ${url}`);
    });

    const webSocketFactory = (url) => {
      const socket = new MockWebSocket(url);
      sockets.push(socket);
      return socket;
    };

    const hostRoom = createWebRTCSyncRoom({
      fetchImpl,
      webSocketFactory,
      peerConnectionFactory: peerConnectionFactory.create,
      onEvent: (event) => events.push(event)
    });
    const audienceRoom = createWebRTCSyncRoom({
      fetchImpl,
      webSocketFactory,
      peerConnectionFactory: peerConnectionFactory.create,
      onEvent: (event) => events.push(event)
    });

    const relaySignal = (message, sourceSocket) => {
      if (message.type === 'close-room') {
        const targetSocket = sourceSocket === sockets[0] ? sockets[1] : sockets[0];
        if (targetSocket) {
          targetSocket.emitMessage({ type: 'room-closing' });
        }
        return;
      }

      const targetSocket = sourceSocket === sockets[0] ? sockets[1] : sockets[0];
      if (!targetSocket) {
        return;
      }

      if (sourceSocket === sockets[0]) {
        targetSocket.emitMessage({
          ...message,
          sourcePeerId: 'host'
        });
        return;
      }

      targetSocket.emitMessage({
        ...message,
        sourcePeerId: 'peer-1',
        targetPeerId: 'host'
      });
    };

    const hostPromise = hostRoom.host({
      serverUrl: '127.0.0.1:8787',
      localFileHash: 'same-hash'
    });
    await flushAsync();

    const hostSocket = sockets[0];
    hostSocket.serverHandler = relaySignal;
    hostSocket.open();
    hostSocket.emitMessage({ type: 'welcome', role: 'host', peerId: 'host', peers: [] });
    await hostPromise;

    const joinPromise = audienceRoom.join({
      serverUrl: '127.0.0.1:8787',
      roomId: 'room-123',
      localFileHash: 'same-hash'
    });
    await flushAsync();

    const audienceSocket = sockets[1];
    audienceSocket.serverHandler = relaySignal;
    audienceSocket.open();
    audienceSocket.emitMessage({ type: 'welcome', role: 'audience', peerId: 'peer-1' });
    hostSocket.emitMessage({ type: 'peer-joined', peerId: 'peer-1' });
    await joinPromise;

    hostRoom.close();

    expect(hostSocket.sent).toContainEqual({ type: 'close-room' });
    expect(events).toContainEqual({ type: 'room-closed', message: 'WebRTC 房间已关闭' });
  });
});
