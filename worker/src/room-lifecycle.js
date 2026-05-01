export const PENDING_ROOM_TTL_MS = 10 * 60 * 1000;
export const HOST_RECONNECT_GRACE_MS = 5 * 60 * 1000;
export const MAX_ROOM_LIFETIME_MS = 4 * 60 * 60 * 1000;

export function initializeRoomLifecycle(now) {
  return {
    status: 'pending',
    activatedAt: null,
    hostConnectedAt: null,
    hostDisconnectedAt: null,
    lastActivityAt: now,
    expiresAt: now + PENDING_ROOM_TTL_MS,
    closedAt: null
  };
}

export function markHostConnected(room, now) {
  room.status = 'active';
  room.activatedAt = room.activatedAt ?? now;
  room.hostConnectedAt = now;
  room.hostDisconnectedAt = null;
  room.lastActivityAt = now;
  room.expiresAt = room.createdAt + MAX_ROOM_LIFETIME_MS;
  return room;
}

export function markHostDisconnected(room, now) {
  room.status = 'grace';
  room.hostDisconnectedAt = now;
  room.lastActivityAt = now;
  room.expiresAt = Math.min(now + HOST_RECONNECT_GRACE_MS, room.createdAt + MAX_ROOM_LIFETIME_MS);
  return room;
}

export function touchRoomActivity(room, now) {
  room.lastActivityAt = now;
  return room;
}

export function shouldExpireRoom(room, now) {
  return now >= room.expiresAt;
}

export function closeRoom(room, now) {
  room.status = 'closed';
  room.closedAt = now;
  room.lastActivityAt = now;
  room.expiresAt = now;
  return room;
}
