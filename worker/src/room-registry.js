export const REGISTRY_ROOM_NAME = '__room_registry__';

const ROOM_STORAGE_PREFIX = 'room:';

export function buildRoomRegistryStorageKey(roomId) {
  return `${ROOM_STORAGE_PREFIX}${roomId}`;
}

function isAudienceSessionConnected(session) {
  if (!session || session.lastConnectedAt === null) {
    return false;
  }

  return session.lastDisconnectedAt === null || session.lastConnectedAt > session.lastDisconnectedAt;
}

export function buildRoomRegistryEntry(room) {
  const audienceSessions = Array.isArray(room.audienceSessions) ? room.audienceSessions : [];
  const connectedAudienceCount = audienceSessions.filter(isAudienceSessionConnected).length;

  return {
    roomId: room.roomId,
    createdAt: room.createdAt,
    status: room.status,
    activatedAt: room.activatedAt,
    hostConnectedAt: room.hostConnectedAt,
    hostDisconnectedAt: room.hostDisconnectedAt,
    lastActivityAt: room.lastActivityAt,
    expiresAt: room.expiresAt,
    closedAt: room.closedAt,
    stunServer: room.stunServer,
    maxAudience: room.maxAudience,
    audienceCount: audienceSessions.length,
    connectedAudienceCount,
    hostOnline: room.hostConnectedAt !== null && room.hostDisconnectedAt === null
  };
}
