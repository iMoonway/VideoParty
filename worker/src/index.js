import { DurableObject } from 'cloudflare:workers';

import {
  closeRoom,
  markHostConnected,
  markHostDisconnected,
  shouldExpireRoom,
  touchRoomActivity
} from './room-lifecycle.js';
import {
  createAudienceSession,
  createRoomRecord,
  findAudienceSessionByPeerId,
  findAudienceSessionByToken,
  findPeerByToken,
  verifyRoomPassword
} from './room-service.js';
import {
  REGISTRY_ROOM_NAME,
  buildRoomRegistryEntry,
  buildRoomRegistryStorageKey
} from './room-registry.js';
import { RoomSignalingHub } from './room-signaling.js';
import { createWorkerApp } from './worker-app.js';

function buildSocketAttachment(peer) {
  return {
    role: peer.role,
    peerId: peer.peerId
  };
}

function buildConnectionFromSocket(socket, peer) {
  return {
    role: peer.role,
    peerId: peer.peerId,
    send(message) {
      socket.send(JSON.stringify(message));
    }
  };
}

export class RoomDurableObject extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    this.ctx = ctx;
    this.env = env;
    this.signalingHub = this.createSignalingHub();
    this.liveSockets = new Map();
    this.restoreHibernatedSockets();
  }

  createSignalingHub() {
    return new RoomSignalingHub({
      onHostClose: () => {
        void this.forceCloseRoom();
      }
    });
  }

  restoreHibernatedSockets() {
    for (const socket of this.ctx.getWebSockets()) {
      const attachment = socket.deserializeAttachment();
      if (!attachment || typeof attachment.role !== 'string' || typeof attachment.peerId !== 'string') {
        try {
          socket.close(1008, 'Missing websocket attachment');
        } catch {}
        continue;
      }

      this.liveSockets.set(attachment.peerId, socket);
      this.signalingHub.restore(buildConnectionFromSocket(socket, attachment));
    }
  }

  getRoomRegistryStub() {
    if (!this.env.ROOM_REGISTRY || typeof this.env.ROOM_REGISTRY.getByName !== 'function') {
      return null;
    }

    return this.env.ROOM_REGISTRY.getByName(REGISTRY_ROOM_NAME);
  }

  async syncRoomRegistry(room) {
    const registry = this.getRoomRegistryStub();
    if (!registry || typeof registry.updateRoom !== 'function') {
      return;
    }

    await registry.updateRoom(buildRoomRegistryEntry(room));
  }

  async deleteRoomRegistryEntry(roomId) {
    const registry = this.getRoomRegistryStub();
    if (!registry || typeof registry.deleteRoom !== 'function') {
      return;
    }

    await registry.deleteRoom(roomId);
  }

  async persistRoom(room) {
    await this.ctx.storage.put('room', room);
    await this.ctx.storage.setAlarm(room.expiresAt);
    await this.syncRoomRegistry(room);
  }

  async forceCloseRoom() {
    const room = await this.ctx.storage.get('room');
    if (!room) {
      return;
    }

    closeRoom(room, Date.now());

    for (const socket of this.liveSockets.values()) {
      try {
        socket.send(JSON.stringify({ type: 'room-closing' }));
      } catch {}

      try {
        socket.close(1000, 'Room closed by host');
      } catch {}
    }

    this.liveSockets.clear();
    this.signalingHub = this.createSignalingHub();
    await this.ctx.storage.deleteAll();
    await this.deleteRoomRegistryEntry(room.roomId);
  }

  async createRoom(payload) {
    const existingRoom = await this.ctx.storage.get('room');
    if (existingRoom) {
      return {
        success: false,
        error: 'Room already exists',
        status: 409
      };
    }

    const room = await createRoomRecord({
      roomId: payload.roomId,
      password: payload.password,
      stunServers: payload.stunServers,
      createdAt: Date.now()
    });

    await this.persistRoom(room);

    return {
      success: true,
      roomId: room.roomId,
      hostToken: room.hostToken,
      stunServers: room.stunServers
    };
  }

  async deleteRoom() {
    const room = await this.ctx.storage.get('room');
    if (!room) {
      return {
        success: false,
        error: 'Room not found',
        status: 404
      };
    }

    await this.forceCloseRoom();

    return {
      success: true,
      roomId: room.roomId,
      deleted: true
    };
  }

  async joinRoom(payload) {
    const room = await this.ctx.storage.get('room');
    if (!room) {
      return {
        success: false,
        error: 'Room not found',
        status: 404
      };
    }

    const passwordMatches = await verifyRoomPassword(room, payload.password);
    if (!passwordMatches) {
      return {
        success: false,
        error: 'Invalid room password',
        status: 403
      };
    }

    let session;
    try {
      session = createAudienceSession(room);
    } catch (error) {
      if (error instanceof Error && error.message === 'Room audience capacity reached') {
        return {
          success: false,
          error: error.message,
          status: 409
        };
      }

      throw error;
    }

    touchRoomActivity(room, Date.now());
    await this.persistRoom(room);

    return {
      success: true,
      roomId: room.roomId,
      role: 'audience',
      peerId: session.peerId,
      peerToken: session.token,
      stunServers: room.stunServers
    };
  }

  async fetch(request) {
    const url = new URL(request.url);
    const websocketMatch = url.pathname.match(/^\/ws\/rooms\/([^/]+)$/);
    if (websocketMatch) {
      return this.connectWebSocket(url.searchParams.get('token'));
    }

    return new Response('room-do-ok');
  }

  async connectWebSocket(token) {
    const room = await this.ctx.storage.get('room');
    if (!room) {
      return new Response('Room not found', { status: 404 });
    }

    const peer = findPeerByToken(room, token);
    if (!peer) {
      return new Response('Invalid room token', { status: 403 });
    }

    const pair = new WebSocketPair();
    const client = pair[0];
    const server = pair[1];
    this.ctx.acceptWebSocket(server);

    const now = Date.now();
    let reconnecting = false;

    if (peer.role === 'host') {
      reconnecting = room.hostConnectedAt !== null;
      markHostConnected(room, now);
    } else {
      const session = findAudienceSessionByToken(room, token);
      reconnecting = session ? session.lastConnectedAt !== null : false;
      if (session) {
        session.lastConnectedAt = now;
        session.lastDisconnectedAt = null;
      }
      touchRoomActivity(room, now);
    }

    await this.persistRoom(room);

    const existingSocket = this.liveSockets.get(peer.peerId);
    if (existingSocket) {
      try {
        existingSocket.close(1012, 'Replaced by a new connection');
      } catch {}
      this.signalingHub.disconnect(peer.peerId);
    }

    server.serializeAttachment(buildSocketAttachment(peer));

    const connection = buildConnectionFromSocket(server, peer);

    this.liveSockets.set(peer.peerId, server);
    this.signalingHub.connect(connection, { reconnecting });

    return new Response(null, {
      status: 101,
      webSocket: client
    });
  }

  async cleanupSocket(peerId, socket) {
    if (this.liveSockets.get(peerId) !== socket) {
      return;
    }

    this.liveSockets.delete(peerId);
    this.signalingHub.disconnect(peerId);

    const room = await this.ctx.storage.get('room');
    if (!room) {
      return;
    }

    if (peerId === 'host') {
      markHostDisconnected(room, Date.now());
    } else {
      const session = findAudienceSessionByPeerId(room, peerId);
      if (session) {
        session.lastDisconnectedAt = Date.now();
      }
      touchRoomActivity(room, Date.now());
    }

    await this.persistRoom(room);
  }

  async webSocketMessage(socket, message) {
    const attachment = socket.deserializeAttachment();
    if (!attachment || typeof attachment.peerId !== 'string') {
      return;
    }

    const rawData = typeof message === 'string' ? message : String(message);
    this.signalingHub.handleMessage(attachment.peerId, rawData);
  }

  async webSocketClose(socket) {
    const attachment = socket.deserializeAttachment();
    if (!attachment || typeof attachment.peerId !== 'string') {
      return;
    }

    await this.cleanupSocket(attachment.peerId, socket);
  }

  async webSocketError(socket) {
    const attachment = socket.deserializeAttachment();
    if (!attachment || typeof attachment.peerId !== 'string') {
      return;
    }

    await this.cleanupSocket(attachment.peerId, socket);
  }

  async alarm() {
    const room = await this.ctx.storage.get('room');
    if (!room) {
      return;
    }

    const now = Date.now();
    if (!shouldExpireRoom(room, now)) {
      await this.ctx.storage.setAlarm(room.expiresAt);
      return;
    }

    closeRoom(room, now);

    for (const socket of this.liveSockets.values()) {
      try {
        socket.send(JSON.stringify({ type: 'room-closing' }));
      } catch {}

      try {
        socket.close(1001, 'Room expired');
      } catch {}
    }

    this.liveSockets.clear();
    this.signalingHub = this.createSignalingHub();
    await this.ctx.storage.deleteAll();
    await this.deleteRoomRegistryEntry(room.roomId);
  }
}

export class RoomRegistryDurableObject extends DurableObject {
  async updateRoom(entry) {
    if (!entry || typeof entry.roomId !== 'string' || !entry.roomId) {
      return {
        success: false,
        error: 'Invalid room registry entry',
        status: 400
      };
    }

    await this.ctx.storage.put(buildRoomRegistryStorageKey(entry.roomId), entry);
    return {
      success: true,
      roomId: entry.roomId
    };
  }

  async deleteRoom(roomId) {
    if (typeof roomId !== 'string' || !roomId) {
      return {
        success: false,
        error: 'Room not found',
        status: 404
      };
    }

    await this.ctx.storage.delete(buildRoomRegistryStorageKey(roomId));
    return {
      success: true,
      roomId,
      deleted: true
    };
  }

  async listRooms() {
    const entries = await this.ctx.storage.list({ prefix: 'room:' });
    const rooms = Array.from(entries.values()).sort((left, right) => {
      if (left.createdAt !== right.createdAt) {
        return left.createdAt - right.createdAt;
      }
      return left.roomId.localeCompare(right.roomId);
    });

    return {
      success: true,
      rooms
    };
  }
}

export default createWorkerApp();
