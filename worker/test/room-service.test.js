import test from 'node:test';
import assert from 'node:assert/strict';

import {
  createRoomRecord,
  createAudienceSession,
  findPeerByToken,
  verifyRoomPassword
} from '../src/room-service.js';

test('createRoomRecord stores normalized STUN config and hashed password', async () => {
  const record = await createRoomRecord({
    roomId: 'room-1',
    password: 'secret-pass',
    stunServer: {
      host: 'stun.example.com',
      port: 1234
    },
    createdAt: 12345,
    hostToken: 'host-token'
  });

  assert.equal(record.roomId, 'room-1');
  assert.equal(record.createdAt, 12345);
  assert.equal(record.hostToken, 'host-token');
  assert.deepEqual(record.stunServer, {
    host: 'stun.example.com',
    port: 1234
  });
  assert.deepEqual(findPeerByToken(record, 'host-token'), {
    role: 'host',
    peerId: 'host',
    token: 'host-token'
  });
  assert.notEqual(record.passwordHash, 'secret-pass');
  assert.equal(await verifyRoomPassword(record, 'secret-pass'), true);
  assert.equal(await verifyRoomPassword(record, 'wrong-pass'), false);
}, { concurrency: false });

test('createRoomRecord uses default Cloudflare STUN config', async () => {
  const record = await createRoomRecord({
    roomId: 'room-2',
    password: '',
    createdAt: 1,
    hostToken: 'room-2-host'
  });

  assert.deepEqual(record.stunServer, {
    host: 'stun.cloudflare.com',
    port: 3478
  });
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

test('createAudienceSession rejects the 17th audience by default', async () => {
  const room = await createRoomRecord({
    roomId: 'room-4',
    password: 'secret-pass',
    createdAt: 1,
    hostToken: 'room-4-host'
  });

  for (let index = 0; index < 16; index += 1) {
    createAudienceSession(room, {
      token: `audience-token-${index}`,
      peerId: `peer-${index}`,
      createdAt: 2 + index
    });
  }

  assert.throws(() => createAudienceSession(room, {
    token: 'audience-token-17',
    peerId: 'peer-17',
    createdAt: 20
  }), /Room audience capacity reached/);
});
