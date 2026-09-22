import test from 'node:test';
import assert from 'node:assert/strict';

import {
  REGISTRY_ROOM_NAME,
  buildRoomRegistryEntry,
  buildRoomRegistryStorageKey
} from '../src/room-registry.js';

test('room registry uses a fixed durable object name', () => {
  assert.equal(REGISTRY_ROOM_NAME, '__room_registry__');
});

test('buildRoomRegistryStorageKey namespaces room ids', () => {
  assert.equal(buildRoomRegistryStorageKey('room-123'), 'room:room-123');
});

test('buildRoomRegistryEntry strips secrets and computes live counters', () => {
  const entry = buildRoomRegistryEntry({
    roomId: 'room-123',
    createdAt: 1000,
    status: 'active',
    activatedAt: 2000,
    hostConnectedAt: 3000,
    hostDisconnectedAt: null,
    lastActivityAt: 4000,
    expiresAt: 5000,
    closedAt: null,
    stunServers: [{
      host: 'stun.cloudflare.com',
      port: 3478
    }],
    maxAudience: 8,
    audienceSessions: [
      {
        token: 'peer-token-1',
        peerId: 'peer-1',
        createdAt: 1100,
        lastConnectedAt: 3100,
        lastDisconnectedAt: null
      },
      {
        token: 'peer-token-2',
        peerId: 'peer-2',
        createdAt: 1200,
        lastConnectedAt: 3200,
        lastDisconnectedAt: 3300
      }
    ],
    hostToken: 'host-token',
    passwordHash: 'secret-hash'
  });

  assert.deepEqual(entry, {
    roomId: 'room-123',
    createdAt: 1000,
    status: 'active',
    activatedAt: 2000,
    hostConnectedAt: 3000,
    hostDisconnectedAt: null,
    lastActivityAt: 4000,
    expiresAt: 5000,
    closedAt: null,
    stunServers: [{
      host: 'stun.cloudflare.com',
      port: 3478
    }],
    maxAudience: 8,
    audienceCount: 2,
    connectedAudienceCount: 1,
    hostOnline: true
  });
});
