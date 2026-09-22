import { REGISTRY_ROOM_NAME } from './room-registry.js';

function jsonResponse(payload, status = 200, headers = {}) {
  return new Response(JSON.stringify(payload), {
    status,
    headers: {
      'content-type': 'application/json; charset=utf-8',
      ...headers
    }
  });
}

async function readJsonBody(request) {
  try {
    return await request.json();
  } catch {
    return null;
  }
}

function methodNotAllowed(allow) {
  return new Response(null, {
    status: 405,
    headers: {
      allow
    }
  });
}

function hasValidApiToken(request, env) {
  const expectedToken = typeof env.VIDEO_PARTY_API_TOKEN === 'string' ? env.VIDEO_PARTY_API_TOKEN.trim() : '';
  if (!expectedToken) {
    return true;
  }

  const authorization = request.headers.get('authorization') || '';
  const prefix = 'Bearer ';
  if (!authorization.startsWith(prefix)) {
    return false;
  }

  return authorization.slice(prefix.length) === expectedToken;
}

function defaultRoomId() {
  return crypto.randomUUID().replace(/-/g, '').slice(0, 12);
}

function decodePathSegment(value) {
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
}

function resolveRequestedRoomId(input, generateRoomId) {
  if (typeof input === 'string') {
    const trimmed = input.trim();
    if (trimmed.length > 0) {
      return trimmed;
    }
  }

  return generateRoomId();
}

export function createWorkerApp(options = {}) {
  const generateRoomId = options.generateRoomId || defaultRoomId;

  function getRoomRegistryStub(env) {
    if (!env.ROOM_REGISTRY || typeof env.ROOM_REGISTRY.getByName !== 'function') {
      return null;
    }

    return env.ROOM_REGISTRY.getByName(REGISTRY_ROOM_NAME);
  }

  return {
    async fetch(request, env) {
      const url = new URL(request.url);

      if (url.pathname === '/') {
        return new Response('worker-ok');
      }

      if (url.pathname === '/api/rooms') {
        if (request.method === 'GET') {
          if (!hasValidApiToken(request, env)) {
            return jsonResponse({ success: false, error: 'Unauthorized' }, 401);
          }

          const registry = getRoomRegistryStub(env);
          if (!registry || typeof registry.listRooms !== 'function') {
            return jsonResponse({ success: false, error: 'Room registry binding is not configured' }, 500);
          }

          const result = await registry.listRooms();
          return jsonResponse(result, result.success === false ? (result.status || 400) : 200);
        }

        if (request.method !== 'POST') {
          return methodNotAllowed('GET, POST');
        }

        if (!hasValidApiToken(request, env)) {
          return jsonResponse({ success: false, error: 'Unauthorized' }, 401);
        }

        const body = await readJsonBody(request);
        if (body === null) {
          return jsonResponse({ success: false, error: 'Invalid JSON body' }, 400);
        }

        const roomId = resolveRequestedRoomId(body.roomId, generateRoomId);
        const stub = env.ROOMS.getByName(roomId);
        const result = await stub.createRoom({
          roomId,
          password: body.password,
          stunServers: body.stunServers !== undefined ? body.stunServers : body.stunServer
        });

        return jsonResponse(result, result.success === false ? (result.status || 400) : 201);
      }

      const roomMatch = url.pathname.match(/^\/api\/rooms\/([^/]+)$/);
      if (roomMatch) {
        if (request.method !== 'DELETE') {
          return methodNotAllowed('DELETE');
        }

        if (!hasValidApiToken(request, env)) {
          return jsonResponse({ success: false, error: 'Unauthorized' }, 401);
        }

        const roomId = decodePathSegment(roomMatch[1]);
        const stub = env.ROOMS.getByName(roomId);
        const result = await stub.deleteRoom();
        return jsonResponse(result, result.success === false ? (result.status || 400) : 200);
      }

      const joinMatch = url.pathname.match(/^\/api\/rooms\/([^/]+)\/join$/);
      if (joinMatch) {
        if (request.method !== 'POST') {
          return methodNotAllowed('POST');
        }

        if (!hasValidApiToken(request, env)) {
          return jsonResponse({ success: false, error: 'Unauthorized' }, 401);
        }

        const body = await readJsonBody(request);
        if (body === null) {
          return jsonResponse({ success: false, error: 'Invalid JSON body' }, 400);
        }

        const roomId = decodePathSegment(joinMatch[1]);
        const stub = env.ROOMS.getByName(roomId);
        const result = await stub.joinRoom({
          password: body.password
        });

        return jsonResponse(result, result.success === false ? (result.status || 400) : 200);
      }

      const websocketMatch = url.pathname.match(/^\/ws\/rooms\/([^/]+)$/);
      if (websocketMatch) {
        const upgradeHeader = request.headers.get('upgrade');
        if (upgradeHeader !== 'websocket') {
          return jsonResponse({ success: false, error: 'Expected websocket upgrade request' }, 426);
        }

        const token = url.searchParams.get('token');
        if (!token) {
          return jsonResponse({ success: false, error: 'Missing room token' }, 400);
        }

        const roomId = decodePathSegment(websocketMatch[1]);
        const stub = env.ROOMS.getByName(roomId);
        return stub.fetch(request);
      }

      return new Response('Not Found', { status: 404 });
    }
  };
}
