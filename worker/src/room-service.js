import { normalizeStunServerInput } from './stun-config.js';
import { initializeRoomLifecycle } from './room-lifecycle.js';

const textEncoder = new TextEncoder();
export const DEFAULT_MAX_AUDIENCE = 16;

function randomToken() {
  return crypto.randomUUID().replace(/-/g, '');
}

function normalizePassword(password) {
  return typeof password === 'string' ? password : '';
}

async function sha256Hex(value) {
  const buffer = await crypto.subtle.digest('SHA-256', textEncoder.encode(value));
  return Array.from(new Uint8Array(buffer), (byte) => byte.toString(16).padStart(2, '0')).join('');
}

export async function createRoomRecord(options) {
  const password = normalizePassword(options.password);

  return {
    roomId: options.roomId,
    createdAt: options.createdAt,
    hostToken: options.hostToken || randomToken(),
    passwordHash: await sha256Hex(password),
    stunServer: normalizeStunServerInput(options.stunServer),
    maxAudience: options.maxAudience || DEFAULT_MAX_AUDIENCE,
    audienceSessions: [],
    ...initializeRoomLifecycle(options.createdAt)
  };
}

export function isAudienceSessionConnected(session) {
  if (!session || session.lastConnectedAt === null) {
    return false;
  }

  return session.lastDisconnectedAt === null || session.lastConnectedAt > session.lastDisconnectedAt;
}

export function createAudienceSession(room, options = {}) {
  const maxAudience = room.maxAudience || DEFAULT_MAX_AUDIENCE;
  const connectedCount = (room.audienceSessions || []).filter(isAudienceSessionConnected).length;
  if (connectedCount >= maxAudience) {
    throw new Error('Room audience capacity reached');
  }

  const session = {
    token: options.token || randomToken(),
    peerId: options.peerId || randomToken().slice(0, 12),
    createdAt: options.createdAt || Date.now(),
    lastConnectedAt: null,
    lastDisconnectedAt: null
  };

  room.audienceSessions.push(session);
  return session;
}

export function findAudienceSessionByToken(room, token) {
  return (room.audienceSessions || []).find((entry) => entry.token === token) || null;
}

export function findAudienceSessionByPeerId(room, peerId) {
  return (room.audienceSessions || []).find((entry) => entry.peerId === peerId) || null;
}

export function findPeerByToken(room, token) {
  if (!token) {
    return null;
  }

  if (token === room.hostToken) {
    return {
      role: 'host',
      peerId: 'host',
      token
    };
  }

  const session = findAudienceSessionByToken(room, token);
  if (!session) {
    return null;
  }

  return {
    role: 'audience',
    peerId: session.peerId,
    token: session.token
  };
}

export async function verifyRoomPassword(record, password) {
  const providedHash = await sha256Hex(normalizePassword(password));
  return providedHash === record.passwordHash;
}
