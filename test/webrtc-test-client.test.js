class FakeDataChannel {
  constructor(label) {
    this.label = label;
    this.partner = null;
    this.onmessage = null;
    this.close = jest.fn();
  }

  send(data) {
    if (this.partner && typeof this.partner.onmessage === 'function') {
      this.partner.onmessage({ data });
    }
  }
}

class FakePeerConnection {
  constructor(role) {
    this.role = role;
    this.peer = null;
    this.onicecandidate = null;
    this.ondatachannel = null;
    this.localDescription = null;
    this.remoteDescription = null;
    this.addIceCandidate = jest.fn(async () => {});
    this.close = jest.fn();
    this.createOffer = jest.fn(async () => ({ type: 'offer', sdp: `offer-${this.role}` }));
    this.createAnswer = jest.fn(async () => ({ type: 'answer', sdp: `answer-${this.role}` }));
    this.setLocalDescription = jest.fn(async (description) => {
      this.localDescription = description;
      if (typeof this.onicecandidate === 'function') {
        this.onicecandidate({
          candidate: {
            candidate: `candidate-${this.role}`,
            sdpMid: '0',
            sdpMLineIndex: 0
          }
        });
        this.onicecandidate({ candidate: null });
      }
    });
    this.setRemoteDescription = jest.fn(async (description) => {
      this.remoteDescription = description;
      if (description && description.type === 'offer' && this.incomingChannel && typeof this.ondatachannel === 'function') {
        this.ondatachannel({ channel: this.incomingChannel });
      }
    });

    this.createDataChannel = jest.fn((label) => {
      const localChannel = new FakeDataChannel(label);
      const remoteChannel = new FakeDataChannel(label);
      localChannel.partner = remoteChannel;
      remoteChannel.partner = localChannel;

      if (!this.incomingChannel) {
        this.incomingChannel = localChannel;
      }

      if (this.peer && !this.peer.incomingChannel) {
        this.peer.incomingChannel = remoteChannel;
      }

      return localChannel;
    });
  }
}

function createFakePeerConnectionPair() {
  const offererPeerConnection = new FakePeerConnection('offerer');
  const answererPeerConnection = new FakePeerConnection('answerer');
  offererPeerConnection.peer = answererPeerConnection;
  answererPeerConnection.peer = offererPeerConnection;

  let callCount = 0;
  const peerConnectionFactory = jest.fn(() => {
    callCount += 1;
    return callCount === 1 ? offererPeerConnection : answererPeerConnection;
  });

  return {
    offererPeerConnection,
    answererPeerConnection,
    peerConnectionFactory
  };
}

describe('webrtc test client config', () => {
  let createWebRTCTestClient;
  let connectWebRTCTestClients;

  beforeEach(() => {
    jest.resetModules();
    ({
      createWebRTCTestClient,
      connectWebRTCTestClients
    } = require('../src/webrtc-test-client'));
  });

  test('默认使用 Cloudflare STUN 配置创建 PeerConnection', () => {
    const peerConnection = {
      createDataChannel: jest.fn(() => ({ label: 'sync' })),
      close: jest.fn()
    };
    const peerConnectionFactory = jest.fn(() => peerConnection);

    const client = createWebRTCTestClient({ peerConnectionFactory });

    expect(peerConnectionFactory).toHaveBeenCalledWith({
      iceServers: [
        {
          urls: ['stun:stun.cloudflare.com:3478']
        }
      ]
    });
    expect(peerConnection.createDataChannel).toHaveBeenCalledWith('videoparty-sync');
    expect(client.channel.label).toBe('sync');
  });

  test('支持自定义 STUN 地址和端口', () => {
    const peerConnection = {
      createDataChannel: jest.fn(() => ({ label: 'custom' })),
      close: jest.fn()
    };
    const peerConnectionFactory = jest.fn(() => peerConnection);

    createWebRTCTestClient({
      peerConnectionFactory,
      stunServer: {
        host: 'stun.example.com',
        port: 1234
      }
    });

    expect(peerConnectionFactory).toHaveBeenCalledWith({
      iceServers: [
        {
          urls: ['stun:stun.example.com:1234']
        }
      ]
    });
  });

  test('两个本地测试客户端能够完成最小 offer/answer 握手', async () => {
    const {
      peerConnectionFactory,
      offererPeerConnection,
      answererPeerConnection
    } = createFakePeerConnectionPair();

    const offerer = createWebRTCTestClient({ peerConnectionFactory });
    const answerer = createWebRTCTestClient({ peerConnectionFactory });

    const result = await connectWebRTCTestClients(offerer, answerer);

    expect(result.offer).toEqual({ type: 'offer', sdp: 'offer-offerer' });
    expect(result.answer).toEqual({ type: 'answer', sdp: 'answer-answerer' });
    expect(offererPeerConnection.createDataChannel).toHaveBeenCalledWith('videoparty-sync');
    expect(offererPeerConnection.setLocalDescription).toHaveBeenCalledWith(result.offer);
    expect(answererPeerConnection.setRemoteDescription).toHaveBeenCalledWith(result.offer);
    expect(answererPeerConnection.setLocalDescription).toHaveBeenCalledWith(result.answer);
    expect(offererPeerConnection.setRemoteDescription).toHaveBeenCalledWith(result.answer);
    expect(answererPeerConnection.addIceCandidate).toHaveBeenCalledWith({
      candidate: 'candidate-offerer',
      sdpMid: '0',
      sdpMLineIndex: 0
    });
    expect(offererPeerConnection.addIceCandidate).toHaveBeenCalledWith({
      candidate: 'candidate-answerer',
      sdpMid: '0',
      sdpMLineIndex: 0
    });
  });

  test('握手后能够通过同步通道收发 JSON 消息', async () => {
    const { peerConnectionFactory } = createFakePeerConnectionPair();
    const answererMessages = [];

    const offerer = createWebRTCTestClient({ peerConnectionFactory });
    const answerer = createWebRTCTestClient({
      peerConnectionFactory,
      onMessage: (message) => {
        answererMessages.push(message);
      }
    });

    await connectWebRTCTestClients(offerer, answerer);
    await offerer.sendSyncMessage({ type: 'sync', timePos: 42, paused: true });

    expect(answererMessages).toEqual([
      { type: 'sync', timePos: 42, paused: true }
    ]);
  });
});
