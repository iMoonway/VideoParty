import test from 'node:test';
import assert from 'node:assert/strict';

import {
  createRoomRecord,
  createAudienceSession,
  findPeerByToken,
  verifyRoomPassword
} from '../src/room-service.js';
import { DEFAULT_STUN_SERVERS } from '../src/stun-config.js';

test('createRoomRecord stores normalized STUN config and hashed password', async () => {
  const record = await createRoomRecord({
    roomId: 'room-1',
    password: 'secret-pass',
    stunServers: [{
      host: 'stun.example.com',
      port: 1234
    }],
    createdAt: 12345,
    hostToken: 'host-token'
  });

  assert.equal(record.roomId, 'room-1');
  assert.equal(record.createdAt, 12345);
  assert.equal(record.hostToken, 'host-token');
  assert.deepEqual(record.stunServers, [{
    host: 'stun.example.com',
    port: 1234
  }]);
  assert.deepEqual(findPeerByToken(record, 'host-token'), {
    role: 'host',
    peerId: 'host',
    token: 'host-token'
  });
  assert.notEqual(record.passwordHash, 'secret-pass');
  assert.equal(await verifyRoomPassword(record, 'secret-pass'), true);
  assert.equal(await verifyRoomPassword(record, 'wrong-pass'), false);
}, { concurrency: false });

test('createRoomRecord uses the default STUN server list', async () => {
  const record = await createRoomRecord({
    roomId: 'room-2',
    password: '',
    createdAt: 1,
    hostToken: 'room-2-host'
  });

  assert.deepEqual(record.stunServers, DEFAULT_STUN_SERVERS);
  assert.equal(await verifyRoomPassword(record, ''), true);
});

test('createAudienceSession appends a joinable audience token', async () => {
  const room = await createRoomRecord({
    roomId: 'room-3',
    password: 'secret-pass',
    createdAt: 1,
    hostToken: 'room-3-host'
  });

  const session = createAudienceSession(room, {
    token: 'audience-token',
    peerId: 'peer-1',
    createdAt: 2
  });

  assert.equal(session.token, 'audience-token');
  assert.equal(session.peerId, 'peer-1');
  assert.deepEqual(findPeerByToken(room, 'audience-token'), {
    role: 'audience',
    peerId: 'peer-1',
    token: 'audience-token'
  });
});

test('createAudienceSession counts only connected sessions toward capacity', async () => {
  const room = await createRoomRecord({
    roomId: 'room-capacity',
    password: '',
    createdAt: 1,
    hostToken: 'host-capacity',
    maxAudience: 3
  });

  // Fill room to capacity
  const s1 = createAudienceSession(room, { token: 't1', peerId: 'p1', createdAt: 2 });
  const s2 = createAudienceSession(room, { token: 't2', peerId: 'p2', createdAt: 3 });
  const s3 = createAudienceSession(room, { token: 't3', peerId: 'p3', createdAt: 4 });

  assert.equal(room.audienceSessions.length, 3);

  // All three are connected (lastConnectedAt set, never disconnected)
  s1.lastConnectedAt = 100;
  s2.lastConnectedAt = 100;
  s3.lastConnectedAt = 100;

  // Room is at capacity with all connected — should reject
  assert.throws(() => createAudienceSession(room, { token: 't4', peerId: 'p4', createdAt: 5 }),
    /Room audience capacity reached/);

  // Disconnect two sessions
  s1.lastDisconnectedAt = 200;
  s2.lastDisconnectedAt = 200;

  // Now only 1 of 3 is connected — should allow a new join
  const s4 = createAudienceSession(room, { token: 't4', peerId: 'p4', createdAt: 5 });
  assert.equal(s4.token, 't4');
  assert.equal(room.audienceSessions.length, 4);
});

test('createAudienceSession rejects when connected sessions reach capacity', async () => {
  const room = await createRoomRecord({
    roomId: 'room-conn-cap',
    password: '',
    createdAt: 1,
    hostToken: 'host-conn-cap',
    maxAudience: 2
  });

  const s1 = createAudienceSession(room, { token: 't1', peerId: 'p1', createdAt: 2 });
  const s2 = createAudienceSession(room, { token: 't2', peerId: 'p2', createdAt: 3 });
  s1.lastConnectedAt = 100;
  s2.lastConnectedAt = 100;

  // Both connected — at capacity
  assert.throws(() => createAudienceSession(room, { token: 't3', peerId: 'p3', createdAt: 4 }),
    /Room audience capacity reached/);
});

test('createAudienceSession rejects the 17th connected audience by default', async () => {
  const room = await createRoomRecord({
    roomId: 'room-4',
    password: 'secret-pass',
    createdAt: 1,
    hostToken: 'room-4-host'
  });

  for (let index = 0; index < 16; index += 1) {
    const session = createAudienceSession(room, {
      token: `audience-token-${index}`,
      peerId: `peer-${index}`,
      createdAt: 2 + index
    });
    session.lastConnectedAt = 100;
  }

  assert.throws(() => createAudienceSession(room, {
    token: 'audience-token-17',
    peerId: 'peer-17',
    createdAt: 20
  }), /Room audience capacity reached/);
});
