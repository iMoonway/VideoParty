import test from 'node:test';
import assert from 'node:assert/strict';

import { RoomSignalingHub } from '../src/room-signaling.js';

function createPeer(role, peerId) {
  const sent = [];
  return {
    role,
    peerId,
    sent,
    send(message) {
      sent.push(message);
    }
  };
}

test('audience connect notifies host and each peer receives welcome state', () => {
  const hub = new RoomSignalingHub();
  const host = createPeer('host', 'host');
  const audience = createPeer('audience', 'peer-1');

  hub.connect(host);
  hub.connect(audience);

  assert.deepEqual(host.sent, [
    { type: 'welcome', role: 'host', peerId: 'host', peers: [] },
    { type: 'peer-joined', peerId: 'peer-1' }
  ]);
  assert.deepEqual(audience.sent, [
    { type: 'welcome', role: 'audience', peerId: 'peer-1' }
  ]);
});

test('audience reconnect notifies host that the peer is online again', () => {
  const hub = new RoomSignalingHub();
  const host = createPeer('host', 'host');
  const audience = createPeer('audience', 'peer-1');

  hub.connect(host);
  hub.connect(audience);
  host.sent.length = 0;

  hub.disconnect('peer-1');
  hub.connect(createPeer('audience', 'peer-1'), { reconnecting: true });

  assert.deepEqual(host.sent, [
    { type: 'peer-offline', peerId: 'peer-1' },
    { type: 'peer-online', peerId: 'peer-1' }
  ]);
});

test('host reconnect receives the currently connected peer list', () => {
  const hub = new RoomSignalingHub();
  const host = createPeer('host', 'host');
  const audience = createPeer('audience', 'peer-1');
  const replacementHost = createPeer('host', 'host');

  hub.connect(host);
  hub.connect(audience);
  hub.connect(replacementHost, { reconnecting: true });

  assert.deepEqual(replacementHost.sent, [
    { type: 'welcome', role: 'host', peerId: 'host', peers: ['peer-1'], resumed: true }
  ]);
});

test('host offer is relayed to the targeted audience peer', () => {
  const hub = new RoomSignalingHub();
  const host = createPeer('host', 'host');
  const audience = createPeer('audience', 'peer-1');

  hub.connect(host);
  hub.connect(audience);
  host.sent.length = 0;
  audience.sent.length = 0;

  hub.handleMessage('host', JSON.stringify({
    type: 'offer',
    targetPeerId: 'peer-1',
    sdp: 'offer-sdp'
  }));

  assert.deepEqual(audience.sent, [
    {
      type: 'offer',
      sourcePeerId: 'host',
      targetPeerId: 'peer-1',
      sdp: 'offer-sdp'
    }
  ]);
});

test('audience answer is relayed back to the host', () => {
  const hub = new RoomSignalingHub();
  const host = createPeer('host', 'host');
  const audience = createPeer('audience', 'peer-1');

  hub.connect(host);
  hub.connect(audience);
  host.sent.length = 0;

  hub.handleMessage('peer-1', JSON.stringify({
    type: 'answer',
    sdp: 'answer-sdp'
  }));

  assert.deepEqual(host.sent, [
    {
      type: 'answer',
      sourcePeerId: 'peer-1',
      targetPeerId: 'host',
      sdp: 'answer-sdp'
    }
  ]);
});

test('invalid message type sends an error back to the sender', () => {
  const hub = new RoomSignalingHub();
  const host = createPeer('host', 'host');

  hub.connect(host);
  host.sent.length = 0;
  hub.handleMessage('host', JSON.stringify({ type: 'unknown' }));

  assert.deepEqual(host.sent, [
    {
      type: 'error',
      error: 'Unsupported signaling message type'
    }
  ]);
});

test('peer disconnect notifies host when an audience peer goes offline', () => {
  const hub = new RoomSignalingHub();
  const host = createPeer('host', 'host');
  const audience = createPeer('audience', 'peer-1');

  hub.connect(host);
  hub.connect(audience);
  host.sent.length = 0;

  hub.disconnect('peer-1');

  assert.deepEqual(host.sent, [
    { type: 'peer-offline', peerId: 'peer-1' }
  ]);
});

test('host can request the room to close explicitly', () => {
  let closed = false;
  const hub = new RoomSignalingHub({
    onHostClose() {
      closed = true;
    }
  });
  const host = createPeer('host', 'host');

  hub.connect(host);
  host.sent.length = 0;

  hub.handleMessage('host', JSON.stringify({ type: 'close-room' }));

  assert.equal(closed, true);
  assert.deepEqual(host.sent, []);
});

test('restored peers rebuild hub state without replaying welcome messages', () => {
  const hub = new RoomSignalingHub();
  const host = createPeer('host', 'host');
  const audience = createPeer('audience', 'peer-1');

  hub.restore(host);
  hub.restore(audience);

  assert.deepEqual(host.sent, []);
  assert.deepEqual(audience.sent, []);

  hub.handleMessage('host', JSON.stringify({
    type: 'offer',
    targetPeerId: 'peer-1',
    sdp: 'offer-sdp'
  }));

  assert.deepEqual(audience.sent, [
    {
      type: 'offer',
      sourcePeerId: 'host',
      targetPeerId: 'peer-1',
      sdp: 'offer-sdp'
    }
  ]);
});
