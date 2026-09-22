import { isAudienceSessionConnected } from './room-service.js';

export const REGISTRY_ROOM_NAME = '__room_registry__';

const ROOM_STORAGE_PREFIX = 'room:';

export function buildRoomRegistryStorageKey(roomId) {
  return `${ROOM_STORAGE_PREFIX}${roomId}`;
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
    stunServers: room.stunServers,
    maxAudience: room.maxAudience,
    audienceCount: audienceSessions.length,
    connectedAudienceCount,
    hostOnline: room.hostConnectedAt !== null && room.hostDisconnectedAt === null
  };
}
