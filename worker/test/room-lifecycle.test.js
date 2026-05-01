import test from 'node:test';
import assert from 'node:assert/strict';

import {
  MAX_ROOM_LIFETIME_MS,
  HOST_RECONNECT_GRACE_MS,
  PENDING_ROOM_TTL_MS,
  closeRoom,
  initializeRoomLifecycle,
  markHostConnected,
  markHostDisconnected,
  shouldExpireRoom,
  touchRoomActivity
} from '../src/room-lifecycle.js';

test('initializeRoomLifecycle starts a room in pending state', () => {
  const lifecycle = initializeRoomLifecycle(1000);

  assert.deepEqual(lifecycle, {
    status: 'pending',
    activatedAt: null,
    hostConnectedAt: null,
    hostDisconnectedAt: null,
    lastActivityAt: 1000,
    expiresAt: 1000 + PENDING_ROOM_TTL_MS,
    closedAt: null
  });
});

test('markHostConnected activates the room and caps expiry by max lifetime', () => {
  const room = {
    createdAt: 1000,
    ...initializeRoomLifecycle(1000)
  };

  markHostConnected(room, 5000);

  assert.equal(room.status, 'active');
  assert.equal(room.activatedAt, 5000);
  assert.equal(room.hostConnectedAt, 5000);
  assert.equal(room.hostDisconnectedAt, null);
  assert.equal(room.expiresAt, 1000 + MAX_ROOM_LIFETIME_MS);
});

test('markHostDisconnected enters grace period with bounded reconnect deadline', () => {
  const room = {
    createdAt: 1000,
    ...initializeRoomLifecycle(1000)
  };

  markHostConnected(room, 5000);
  markHostDisconnected(room, 7000);

  assert.equal(room.status, 'grace');
  assert.equal(room.hostDisconnectedAt, 7000);
  assert.equal(room.expiresAt, Math.min(7000 + HOST_RECONNECT_GRACE_MS, 1000 + MAX_ROOM_LIFETIME_MS));
});

test('touchRoomActivity updates last activity without changing active expiry', () => {
  const room = {
    createdAt: 1000,
    ...initializeRoomLifecycle(1000)
  };

  markHostConnected(room, 5000);
  const previousExpiry = room.expiresAt;
  touchRoomActivity(room, 8000);

  assert.equal(room.lastActivityAt, 8000);
  assert.equal(room.expiresAt, previousExpiry);
});

test('shouldExpireRoom respects the computed expiry time', () => {
  const room = {
    createdAt: 1000,
    ...initializeRoomLifecycle(1000)
  };

  assert.equal(shouldExpireRoom(room, 1000 + PENDING_ROOM_TTL_MS - 1), false);
  assert.equal(shouldExpireRoom(room, 1000 + PENDING_ROOM_TTL_MS), true);
});

test('closeRoom marks the room as closed immediately', () => {
  const room = {
    createdAt: 1000,
    ...initializeRoomLifecycle(1000)
  };

  closeRoom(room, 9000);

  assert.equal(room.status, 'closed');
  assert.equal(room.closedAt, 9000);
  assert.equal(room.expiresAt, 9000);
});
