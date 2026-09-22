import test from 'node:test';
import assert from 'node:assert/strict';

import { createWorkerApp } from '../src/worker-app.js';

async function readJson(response) {
  return response.json();
}

test('POST /api/rooms creates a room through the matching durable object', async () => {
  let usedRoomId = null;
  let createPayload = null;
  const app = createWorkerApp({
    generateRoomId: () => 'room-123'
  });
  const env = {
    ROOMS: {
      getByName(roomId) {
        usedRoomId = roomId;
        return {
          async createRoom(payload) {
            createPayload = payload;
            return {
              success: true,
              roomId,
              hostToken: 'host-token',
              stunServers: [{
                host: 'stun.cloudflare.com',
                port: 3478
              }]
            };
          }
        };
      }
    }
  };

  const response = await app.fetch(new Request('https://example.com/api/rooms', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({
      password: 'secret-pass',
      stunServers: [{
        host: 'stun.example.com',
        port: 1234
      }]
    })
  }), env);

  assert.equal(response.status, 201);
  assert.equal(usedRoomId, 'room-123');
  assert.deepEqual(createPayload, {
    roomId: 'room-123',
    password: 'secret-pass',
    stunServers: [{
      host: 'stun.example.com',
      port: 1234
    }]
  });
  assert.deepEqual(await readJson(response), {
    success: true,
    roomId: 'room-123',
    hostToken: 'host-token',
    stunServers: [{
      host: 'stun.cloudflare.com',
      port: 3478
    }]
  });
});

test('POST /api/rooms uses a caller-provided roomId when present', async () => {
  let usedRoomId = null;
  let createPayload = null;
  const app = createWorkerApp({
    generateRoomId: () => 'generated-room-id'
  });
  const env = {
    ROOMS: {
      getByName(roomId) {
        usedRoomId = roomId;
        return {
          async createRoom(payload) {
            createPayload = payload;
            return {
              success: true,
              roomId,
              hostToken: 'host-token',
              stunServers: [{
                host: 'stun.cloudflare.com',
                port: 3478
              }]
            };
          }
        };
      }
    }
  };

  const response = await app.fetch(new Request('https://example.com/api/rooms', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({
      roomId: 'custom-room',
      password: 'secret-pass'
    })
  }), env);

  assert.equal(response.status, 201);
  assert.equal(usedRoomId, 'custom-room');
  assert.deepEqual(createPayload, {
    roomId: 'custom-room',
    password: 'secret-pass',
    stunServers: undefined
  });
  assert.deepEqual(await readJson(response), {
    success: true,
    roomId: 'custom-room',
    hostToken: 'host-token',
    stunServers: [{
      host: 'stun.cloudflare.com',
      port: 3478
    }]
  });
});

test('create room requires a matching bearer token when api auth is enabled', async () => {
  const app = createWorkerApp();
  const env = {
    VIDEO_PARTY_API_TOKEN: 'top-secret',
    ROOMS: {
      getByName() {
        throw new Error('should not be called');
      }
    }
  };

  const response = await app.fetch(new Request('https://example.com/api/rooms', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ password: 'secret-pass' })
  }), env);

  assert.equal(response.status, 401);
  assert.deepEqual(await readJson(response), {
    success: false,
    error: 'Unauthorized'
  });
});

test('join room accepts a matching bearer token when api auth is enabled', async () => {
  const app = createWorkerApp();
  let called = false;
  const env = {
    VIDEO_PARTY_API_TOKEN: 'top-secret',
    ROOMS: {
      getByName() {
        return {
          async joinRoom() {
            called = true;
            return {
              success: true,
              roomId: 'room-xyz',
              role: 'audience',
              peerId: 'peer-1',
              peerToken: 'audience-token'
            };
          }
        };
      }
    }
  };

  const response = await app.fetch(new Request('https://example.com/api/rooms/room-xyz/join', {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      authorization: 'Bearer top-secret'
    },
    body: JSON.stringify({ password: 'secret-pass' })
  }), env);

  assert.equal(response.status, 200);
  assert.equal(called, true);
});

test('POST /api/rooms/:roomId/join forwards join requests to the matching durable object', async () => {
  let joinedRoomId = null;
  let joinPayload = null;
  const app = createWorkerApp();
  const env = {
    ROOMS: {
      getByName(roomId) {
        joinedRoomId = roomId;
        return {
          async joinRoom(payload) {
            joinPayload = payload;
            return {
              success: true,
              roomId,
              role: 'audience',
              peerId: 'peer-1',
              peerToken: 'audience-token'
            };
          }
        };
      }
    }
  };

  const response = await app.fetch(new Request('https://example.com/api/rooms/room-xyz/join', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ password: 'secret-pass' })
  }), env);

  assert.equal(response.status, 200);
  assert.equal(joinedRoomId, 'room-xyz');
  assert.deepEqual(joinPayload, { password: 'secret-pass' });
  assert.deepEqual(await readJson(response), {
    success: true,
    roomId: 'room-xyz',
    role: 'audience',
    peerId: 'peer-1',
    peerToken: 'audience-token'
  });
});

test('join route decodes encoded roomId segments', async () => {
  let joinedRoomId = null;
  const app = createWorkerApp();
  const env = {
    ROOMS: {
      getByName(roomId) {
        joinedRoomId = roomId;
        return {
          async joinRoom() {
            return {
              success: true,
              roomId,
              role: 'audience',
              peerId: 'peer-1',
              peerToken: 'audience-token'
            };
          }
        };
      }
    }
  };

  const response = await app.fetch(new Request('https://example.com/api/rooms/my%20room/join', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ password: 'secret-pass' })
  }), env);

  assert.equal(response.status, 200);
  assert.equal(joinedRoomId, 'my room');
});

test('join room forwards denial details from the durable object', async () => {
  const app = createWorkerApp();
  const env = {
    ROOMS: {
      getByName() {
        return {
          async joinRoom() {
            return {
              success: false,
              error: 'Invalid room password',
              status: 403
            };
          }
        };
      }
    }
  };

  const response = await app.fetch(new Request('https://example.com/api/rooms/room-xyz/join', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ password: 'wrong-pass' })
  }), env);

  assert.equal(response.status, 403);
  assert.deepEqual(await readJson(response), {
    success: false,
    error: 'Invalid room password',
    status: 403
  });
});

test('join room returns 409 when the room audience capacity is full', async () => {
  const app = createWorkerApp();
  const env = {
    ROOMS: {
      getByName() {
        return {
          async joinRoom() {
            return {
              success: false,
              error: 'Room audience capacity reached',
              status: 409
            };
          }
        };
      }
    }
  };

  const response = await app.fetch(new Request('https://example.com/api/rooms/room-xyz/join', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ password: 'secret-pass' })
  }), env);

  assert.equal(response.status, 409);
  assert.deepEqual(await readJson(response), {
    success: false,
    error: 'Room audience capacity reached',
    status: 409
  });
});

test('create room rejects invalid JSON bodies', async () => {
  const app = createWorkerApp();
  const env = {
    ROOMS: {
      getByName() {
        throw new Error('should not be called');
      }
    }
  };

  const response = await app.fetch(new Request('https://example.com/api/rooms', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: '{invalid-json'
  }), env);

  assert.equal(response.status, 400);
  assert.deepEqual(await readJson(response), {
    success: false,
    error: 'Invalid JSON body'
  });
});

test('join route returns 405 for unsupported methods', async () => {
  const app = createWorkerApp();
  const response = await app.fetch(new Request('https://example.com/api/rooms/room-xyz/join', {
    method: 'GET'
  }), { ROOMS: { getByName() {} } });

  assert.equal(response.status, 405);
  assert.equal(response.headers.get('allow'), 'POST');
});

test('GET /api/rooms lists all existing rooms through the registry durable object', async () => {
  let listCalled = false;
  const app = createWorkerApp();
  const env = {
    VIDEO_PARTY_API_TOKEN: 'top-secret',
    ROOM_REGISTRY: {
      getByName(name) {
        assert.equal(name, '__room_registry__');
        return {
          async listRooms() {
            listCalled = true;
            return {
              success: true,
              rooms: [
                {
                  roomId: 'room-xyz',
                  status: 'active',
                  audienceCount: 2,
                  connectedAudienceCount: 1,
                  hostOnline: true
                }
              ]
            };
          }
        };
      }
    }
  };

  const response = await app.fetch(new Request('https://example.com/api/rooms', {
    method: 'GET',
    headers: {
      authorization: 'Bearer top-secret'
    }
  }), env);

  assert.equal(response.status, 200);
  assert.equal(listCalled, true);
  assert.deepEqual(await readJson(response), {
    success: true,
    rooms: [
      {
        roomId: 'room-xyz',
        status: 'active',
        audienceCount: 2,
        connectedAudienceCount: 1,
        hostOnline: true
      }
    ]
  });
});

test('GET /api/rooms requires a matching bearer token when api auth is enabled', async () => {
  const app = createWorkerApp();
  const env = {
    VIDEO_PARTY_API_TOKEN: 'top-secret',
    ROOM_REGISTRY: {
      getByName() {
        throw new Error('should not be called');
      }
    }
  };

  const response = await app.fetch(new Request('https://example.com/api/rooms', {
    method: 'GET'
  }), env);

  assert.equal(response.status, 401);
  assert.deepEqual(await readJson(response), {
    success: false,
    error: 'Unauthorized'
  });
});

test('DELETE /api/rooms/:roomId removes the target room through the matching durable object', async () => {
  let deletedRoomId = null;
  const app = createWorkerApp();
  const env = {
    VIDEO_PARTY_API_TOKEN: 'top-secret',
    ROOMS: {
      getByName(roomId) {
        deletedRoomId = roomId;
        return {
          async deleteRoom() {
            return {
              success: true,
              roomId,
              deleted: true
            };
          }
        };
      }
    }
  };

  const response = await app.fetch(new Request('https://example.com/api/rooms/my%20room', {
    method: 'DELETE',
    headers: {
      authorization: 'Bearer top-secret'
    }
  }), env);

  assert.equal(response.status, 200);
  assert.equal(deletedRoomId, 'my room');
  assert.deepEqual(await readJson(response), {
    success: true,
    roomId: 'my room',
    deleted: true
  });
});

test('DELETE /api/rooms/:roomId requires a matching bearer token when api auth is enabled', async () => {
  const app = createWorkerApp();
  const env = {
    VIDEO_PARTY_API_TOKEN: 'top-secret',
    ROOMS: {
      getByName() {
        throw new Error('should not be called');
      }
    }
  };

  const response = await app.fetch(new Request('https://example.com/api/rooms/room-xyz', {
    method: 'DELETE'
  }), env);

  assert.equal(response.status, 401);
  assert.deepEqual(await readJson(response), {
    success: false,
    error: 'Unauthorized'
  });
});

test('room management route rejects unsupported methods', async () => {
  const app = createWorkerApp();
  const response = await app.fetch(new Request('https://example.com/api/rooms/room-xyz', {
    method: 'POST'
  }), { ROOMS: { getByName() {} } });

  assert.equal(response.status, 405);
  assert.equal(response.headers.get('allow'), 'DELETE');
});

test('websocket route forwards requests to the matching durable object', async () => {
  let receivedRequest = null;
  const app = createWorkerApp();
  const env = {
    ROOMS: {
      getByName(roomId) {
        assert.equal(roomId, 'room-xyz');
        return {
          async fetch(request) {
            receivedRequest = request;
            return new Response('websocket-ok');
          }
        };
      }
    }
  };

  const response = await app.fetch(new Request('https://example.com/ws/rooms/room-xyz?token=peer-token', {
    method: 'GET',
    headers: {
      upgrade: 'websocket'
    }
  }), env);

  assert.equal(response.status, 200);
  assert.equal(await response.text(), 'websocket-ok');
  assert.equal(receivedRequest.headers.get('upgrade'), 'websocket');
});

test('websocket route decodes encoded roomId segments', async () => {
  let usedRoomId = null;
  const app = createWorkerApp();
  const env = {
    ROOMS: {
      getByName(roomId) {
        usedRoomId = roomId;
        return {
          async fetch() {
            return new Response('websocket-ok');
          }
        };
      }
    }
  };

  const response = await app.fetch(new Request('https://example.com/ws/rooms/my%20room?token=peer-token', {
    method: 'GET',
    headers: {
      upgrade: 'websocket'
    }
  }), env);

  assert.equal(response.status, 200);
  assert.equal(usedRoomId, 'my room');
});

test('websocket route requires a token', async () => {
  const app = createWorkerApp();
  const response = await app.fetch(new Request('https://example.com/ws/rooms/room-xyz', {
    method: 'GET',
    headers: {
      upgrade: 'websocket'
    }
  }), { ROOMS: { getByName() { throw new Error('should not be called'); } } });

  assert.equal(response.status, 400);
  assert.deepEqual(await readJson(response), {
    success: false,
    error: 'Missing room token'
  });
});

test('websocket route requires websocket upgrade requests', async () => {
  const app = createWorkerApp();
  const response = await app.fetch(new Request('https://example.com/ws/rooms/room-xyz?token=peer-token', {
    method: 'GET'
  }), { ROOMS: { getByName() { throw new Error('should not be called'); } } });

  assert.equal(response.status, 426);
  assert.deepEqual(await readJson(response), {
    success: false,
    error: 'Expected websocket upgrade request'
  });
});
