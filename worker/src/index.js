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
import { RoomSignalingHub } from './room-signaling.js';
import { createWorkerApp } from './worker-app.js';

export class RoomDurableObject extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    this.ctx = ctx;
    this.env = env;
    this.signalingHub = this.createSignalingHub();
    this.liveSockets = new Map();
  }

  createSignalingHub() {
    return new RoomSignalingHub({
      onHostClose: () => {
        void this.forceCloseRoom();
      }
    });
  }

  async persistRoom(room) {
    await this.ctx.storage.put('room', room);
    await this.ctx.storage.setAlarm(room.expiresAt);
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
      stunServer: payload.stunServer,
      createdAt: Date.now()
    });

    await this.persistRoom(room);

    return {
      success: true,
      roomId: room.roomId,
      hostToken: room.hostToken,
      stunServer: room.stunServer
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
      stunServer: room.stunServer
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
    server.accept();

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

    const connection = {
      role: peer.role,
      peerId: peer.peerId,
      send: (message) => {
        server.send(JSON.stringify(message));
      }
    };

    this.liveSockets.set(peer.peerId, server);
    this.signalingHub.connect(connection, { reconnecting });

    server.addEventListener('message', (event) => {
      const rawData = typeof event.data === 'string' ? event.data : String(event.data);
      this.signalingHub.handleMessage(peer.peerId, rawData);
    });

    const cleanup = async () => {
      if (this.liveSockets.get(peer.peerId) === server) {
        this.liveSockets.delete(peer.peerId);
        this.signalingHub.disconnect(peer.peerId);

        const latestRoom = await this.ctx.storage.get('room');
        if (latestRoom) {
          if (peer.role === 'host') {
            markHostDisconnected(latestRoom, Date.now());
          } else {
            const session = findAudienceSessionByPeerId(latestRoom, peer.peerId);
            if (session) {
              session.lastDisconnectedAt = Date.now();
            }
            touchRoomActivity(latestRoom, Date.now());
          }
          await this.persistRoom(latestRoom);
        }
      }
    };

    server.addEventListener('close', () => {
      void cleanup();
    });
    server.addEventListener('error', () => {
      void cleanup();
    });

    return new Response(null, {
      status: 101,
      webSocket: client
    });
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
  }
}

export default createWorkerApp();
