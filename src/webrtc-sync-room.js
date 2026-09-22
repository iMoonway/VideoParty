const { buildWebRTCIceServers } = require('./webrtc-ice-config');

const DEFAULT_CONNECT_TIMEOUT_MS = 10000;
const DEFAULT_RECONNECT_DELAY_MS = 1000;
const DEFAULT_RECONNECT_WINDOW_MS = 5 * 60 * 1000;
const DATA_CHANNEL_NAME = 'videoparty-sync';

function normalizeSignalServerUrl(input) {
  if (typeof input !== 'string' || input.trim().length === 0) {
    throw new Error('信令服务器地址不能为空');
  }

  const trimmed = input.trim();
  const normalizedInput = /^[a-z]+:\/\//i.test(trimmed) ? trimmed : `http://${trimmed}`;

  let url;
  try {
    url = new URL(normalizedInput);
  } catch {
    throw new Error('信令服务器地址格式无效');
  }

  if (!['http:', 'https:'].includes(url.protocol)) {
    throw new Error('信令服务器地址必须使用 http 或 https');
  }

  const pathname = url.pathname === '/' ? '' : url.pathname.replace(/\/+$/, '');
  return `${url.protocol}//${url.host}${pathname}`;
}

function buildApiUrl(serverUrl, pathName) {
  return `${normalizeSignalServerUrl(serverUrl)}${pathName}`;
}

function buildWebSocketUrl(serverUrl, roomId, token) {
  const baseUrl = new URL(normalizeSignalServerUrl(serverUrl));
  baseUrl.protocol = baseUrl.protocol === 'https:' ? 'wss:' : 'ws:';
  baseUrl.pathname = `${baseUrl.pathname === '/' ? '' : baseUrl.pathname}/ws/rooms/${encodeURIComponent(roomId)}`;
  baseUrl.search = `token=${encodeURIComponent(token)}`;
  return baseUrl.toString();
}

function buildHeaders(apiToken) {
  const headers = {
    'content-type': 'application/json'
  };

  if (typeof apiToken === 'string' && apiToken.trim().length > 0) {
    headers.authorization = `Bearer ${apiToken.trim()}`;
  }

  return headers;
}

async function parseJsonResponse(response) {
  let payload;
  try {
    payload = await response.json();
  } catch {
    throw new Error('信令服务器返回了无效响应');
  }

  if (!response.ok || !payload || payload.success === false) {
    throw new Error((payload && payload.error) || `请求失败 (${response.status})`);
  }

  return payload;
}

function safeClose(target) {
  if (!target || typeof target.close !== 'function') {
    return;
  }

  try {
    target.close();
  } catch {}
}

function safeParseJson(rawData) {
  if (typeof rawData !== 'string') {
    return null;
  }

  try {
    return JSON.parse(rawData);
  } catch {
    return null;
  }
}

function resolveFetchImpl(fetchImpl) {
  const resolved = fetchImpl || globalThis.fetch;
  if (typeof resolved !== 'function') {
    throw new Error('当前环境不支持 fetch');
  }
  return resolved;
}

function resolveWebSocketFactory(webSocketFactory) {
  if (typeof webSocketFactory === 'function') {
    return webSocketFactory;
  }

  if (typeof globalThis.WebSocket === 'function') {
    return (url) => new globalThis.WebSocket(url);
  }

  throw new Error('当前环境不支持 WebSocket');
}

function resolvePeerConnectionFactory(peerConnectionFactory) {
  if (typeof peerConnectionFactory === 'function') {
    return peerConnectionFactory;
  }

  if (typeof globalThis.RTCPeerConnection === 'function') {
    return (config) => new globalThis.RTCPeerConnection(config);
  }

  throw new Error('当前环境不支持 RTCPeerConnection');
}

function createWebRTCSyncRoom(options = {}) {
  const fetchImpl = resolveFetchImpl(options.fetchImpl);
  const webSocketFactory = resolveWebSocketFactory(options.webSocketFactory);
  const peerConnectionFactory = resolvePeerConnectionFactory(options.peerConnectionFactory);
  const onEvent = typeof options.onEvent === 'function' ? options.onEvent : () => {};
  const connectTimeoutMs = Number.isInteger(options.connectTimeoutMs) && options.connectTimeoutMs > 0
    ? options.connectTimeoutMs
    : DEFAULT_CONNECT_TIMEOUT_MS;
  const reconnectDelayMs = Number.isInteger(options.reconnectDelayMs) && options.reconnectDelayMs >= 0
    ? options.reconnectDelayMs
    : DEFAULT_RECONNECT_DELAY_MS;
  const reconnectWindowMs = Number.isInteger(options.reconnectWindowMs) && options.reconnectWindowMs > 0
    ? options.reconnectWindowMs
    : DEFAULT_RECONNECT_WINDOW_MS;

  let socket = null;
  let role = 'none';
  let roomId = null;
  let peerId = null;
  let localFileHash = null;
  let stunServers = null;
  let manualClose = false;
  let joinState = null;
  let clientVerified = false;
  let signalServerUrl = null;
  let signalToken = null;
  let roomClosing = false;
  let reconnectTimer = null;
  let reconnectStartedAt = 0;
  let closingEventEmitted = false;
  const peerConnections = new Map();
  const verifiedPeers = new Set();

  function emit(event) {
    onEvent(event);
  }

  function emitStatus() {
    if (!roomId) {
      return;
    }

    if (role === 'host') {
      emit({
        type: 'status',
        status: {
          role: 'host',
          mode: 'webrtc',
          roomId,
          clients: peerConnections.size
        }
      });
      return;
    }

    if (role === 'audience' && clientVerified) {
      emit({
        type: 'status',
        status: {
          role: 'client',
          mode: 'webrtc',
          roomId
        }
      });
    }
  }

  function cleanupJoinState(error) {
    if (!joinState) {
      return;
    }

    const pending = joinState;
    joinState = null;
    clearTimeout(pending.timer);

    if (error) {
      pending.reject(error);
    }
  }

  function clearReconnectTimer() {
    if (reconnectTimer !== null) {
      clearTimeout(reconnectTimer);
      reconnectTimer = null;
    }
  }

  function clearReconnectState() {
    clearReconnectTimer();
    reconnectStartedAt = 0;
    roomClosing = false;
    closingEventEmitted = false;
  }

  function resetState() {
    cleanupJoinState();
    clearReconnectState();
    role = 'none';
    roomId = null;
    peerId = null;
    localFileHash = null;
    stunServers = null;
    signalServerUrl = null;
    signalToken = null;
    clientVerified = false;
    verifiedPeers.clear();

    for (const connection of peerConnections.values()) {
      safeClose(connection.channel);
      safeClose(connection.peerConnection);
    }
    peerConnections.clear();

    if (socket) {
      const currentSocket = socket;
      socket = null;
      currentSocket.onclose = null;
      currentSocket.onerror = null;
      currentSocket.onmessage = null;
      safeClose(currentSocket);
    }
  }

  function closeConnection(peerKey) {
    const connection = peerConnections.get(peerKey);
    if (!connection) {
      return;
    }

    verifiedPeers.delete(peerKey);
    safeClose(connection.channel);
    safeClose(connection.peerConnection);
    peerConnections.delete(peerKey);
  }

  function handleUnexpectedClose(message) {
    if (manualClose || role === 'none' || closingEventEmitted) {
      return;
    }

    clearReconnectState();
    closingEventEmitted = true;
    cleanupJoinState(new Error(message));
    emit({ type: 'room-closed', message });
    resetState();
  }

  function handleReconnectFailed(message) {
    if (manualClose || role === 'none' || closingEventEmitted) {
      return;
    }

    clearReconnectState();
    closingEventEmitted = true;
    cleanupJoinState(new Error(message));
    emit({ type: 'reconnect-failed', message });
    resetState();
  }

  function shouldKeepReconnecting() {
    if (manualClose || roomClosing || role === 'none' || !roomId || !signalServerUrl || !signalToken) {
      return false;
    }

    if (reconnectStartedAt === 0) {
      reconnectStartedAt = Date.now();
      return true;
    }

    return (Date.now() - reconnectStartedAt) < reconnectWindowMs;
  }

  async function reconnectSignalSocket(message) {
    if (!shouldKeepReconnecting()) {
      if (role === 'audience') {
        handleReconnectFailed(message);
      } else {
        handleUnexpectedClose(message);
      }
      return;
    }

    clearReconnectTimer();

    reconnectTimer = setTimeout(async () => {
      reconnectTimer = null;

      if (role === 'audience') {
        closeConnection('host');
      }

      try {
        await connectSocket(signalServerUrl, signalToken);
        reconnectStartedAt = 0;

        if (role === 'audience' && clientVerified) {
          emitStatus();
        }
      } catch {
        await reconnectSignalSocket(message);
      }
    }, reconnectDelayMs);
  }

  function attachChannel(peerKey, channel) {
    if (!channel) {
      return;
    }

    const connection = peerConnections.get(peerKey);
    if (connection) {
      connection.channel = channel;
    }

    channel.onopen = () => {
      if (role === 'audience') {
        channel.send(JSON.stringify({
          type: 'verify-file-hash-request',
          fileHash: localFileHash
        }));
      }
    };

    channel.onmessage = (event) => {
      const message = safeParseJson(event && event.data);
      if (!message || typeof message.type !== 'string') {
        return;
      }

      if (role === 'host' && message.type === 'verify-file-hash-request') {
        const matched = message.fileHash === localFileHash;
        if (matched) {
          verifiedPeers.add(peerKey);
        } else {
          verifiedPeers.delete(peerKey);
        }

        channel.send(JSON.stringify({
          type: 'verify-file-hash-result',
          matched
        }));
        return;
      }

      if (role === 'audience' && message.type === 'verify-file-hash-result') {
        if (!joinState) {
          return;
        }

        if (!message.matched) {
          const error = new Error('影片文件不一致，无法加入房间');
          cleanupJoinState(error);
          manualClose = true;
          resetState();
          manualClose = false;
          return;
        }

        clientVerified = true;
        const pending = joinState;
        joinState = null;
        clearTimeout(pending.timer);
        emitStatus();
        pending.resolve({
          roomId,
          role: 'audience',
          peerId,
          stunServers
        });
        return;
      }

      if (message.type === 'sync') {
        emit({ type: 'sync-message', data: message });
      }
    };

    channel.onclose = () => {
      if (role === 'host') {
        verifiedPeers.delete(peerKey);
      }
    };
  }

  /**
   * 取出 Worker 下发的 STUN 配置并统一成数组。
   *
   * 新 Worker 下发 `stunServers` 数组；旧 Worker 只下发单个 `stunServer` 对象。
   * 这里一并兼容，保证内部表示始终是数组（或 null）。
   */
  function normalizeAnnouncedStunServers(result) {
    const announced = result ? (result.stunServers || result.stunServer) : null;

    if (!announced) {
      return null;
    }

    return Array.isArray(announced) ? announced : [announced];
  }

  function createPeerConnectionConfig() {
    return {
      iceServers: buildWebRTCIceServers(stunServers)
    };
  }

  function sendSignal(message) {
    if (!socket || typeof socket.send !== 'function') {
      throw new Error('信令连接未建立');
    }

    socket.send(JSON.stringify(message));
  }

  async function createHostOffer(targetPeerId) {
    closeConnection(targetPeerId);

    const peerConnection = peerConnectionFactory(createPeerConnectionConfig());
    const channel = peerConnection.createDataChannel(DATA_CHANNEL_NAME);

    peerConnections.set(targetPeerId, {
      peerConnection,
      channel
    });

    attachChannel(targetPeerId, channel);
    emitStatus();

    peerConnection.onicecandidate = (event) => {
      if (!event || !event.candidate) {
        return;
      }

      sendSignal({
        type: 'ice-candidate',
        targetPeerId,
        candidate: event.candidate
      });
    };

    const offer = await peerConnection.createOffer();
    await peerConnection.setLocalDescription(offer);

    sendSignal({
      type: 'offer',
      targetPeerId,
      sdp: peerConnection.localDescription || offer
    });
  }

  function ensureAudiencePeerConnection() {
    const existing = peerConnections.get('host');
    if (existing) {
      return existing;
    }

    const peerConnection = peerConnectionFactory(createPeerConnectionConfig());
    const connection = {
      peerConnection,
      channel: null
    };

    peerConnection.onicecandidate = (event) => {
      if (!event || !event.candidate) {
        return;
      }

      sendSignal({
        type: 'ice-candidate',
        candidate: event.candidate
      });
    };

    peerConnection.ondatachannel = (event) => {
      if (!event || !event.channel) {
        return;
      }

      attachChannel('host', event.channel);
    };

    peerConnections.set('host', connection);
    return connection;
  }

  async function handleSocketMessage(message) {
    if (!message || typeof message.type !== 'string') {
      return;
    }

    if (message.type === 'welcome') {
      if (role === 'host') {
        emitStatus();
        for (const connectedPeerId of message.peers || []) {
          await createHostOffer(connectedPeerId);
        }
      } else if (role === 'audience' && clientVerified) {
        emitStatus();
      }
      return;
    }

    if (message.type === 'peer-joined' || message.type === 'peer-online') {
      if (role === 'host' && typeof message.peerId === 'string' && message.peerId) {
        await createHostOffer(message.peerId);
      }
      return;
    }

    if (message.type === 'peer-offline') {
      if (role === 'host' && typeof message.peerId === 'string' && message.peerId) {
        closeConnection(message.peerId);
        emitStatus();
      }
      return;
    }

    if (message.type === 'offer' && role === 'audience') {
      closeConnection('host');
      const connection = ensureAudiencePeerConnection();
      await connection.peerConnection.setRemoteDescription(message.sdp);
      const answer = await connection.peerConnection.createAnswer();
      await connection.peerConnection.setLocalDescription(answer);
      sendSignal({
        type: 'answer',
        sdp: connection.peerConnection.localDescription || answer
      });
      return;
    }

    if (message.type === 'answer' && role === 'host') {
      const connection = peerConnections.get(message.sourcePeerId);
      if (connection) {
        await connection.peerConnection.setRemoteDescription(message.sdp);
      }
      return;
    }

    if (message.type === 'ice-candidate') {
      const targetConnection = role === 'host'
        ? peerConnections.get(message.sourcePeerId)
        : peerConnections.get('host');

      if (targetConnection) {
        await targetConnection.peerConnection.addIceCandidate(message.candidate);
      }
      return;
    }

    if (message.type === 'room-closing') {
      roomClosing = true;
      handleUnexpectedClose('WebRTC 房间已关闭');
      return;
    }

    if (message.type === 'error') {
      emit({ type: 'error', error: message.error || '未知信令错误' });
    }
  }

  async function connectSocket(serverUrl, token) {
    const socketUrl = buildWebSocketUrl(serverUrl, roomId, token);

    return new Promise((resolve, reject) => {
      let settled = false;
      const activeSocket = webSocketFactory(socketUrl);
      socket = activeSocket;

      const timer = setTimeout(() => {
        if (settled) {
          return;
        }

        settled = true;
        reject(new Error('连接信令服务器超时'));
        safeClose(activeSocket);
      }, connectTimeoutMs);

      activeSocket.onopen = () => {};

      activeSocket.onerror = () => {
        if (settled) {
          return;
        }

        settled = true;
        clearTimeout(timer);
        reject(new Error('无法连接到信令服务器'));
      };

      activeSocket.onmessage = async (event) => {
        const message = safeParseJson(event && event.data);
        if (!message) {
          return;
        }

        try {
          await handleSocketMessage(message);
        } catch (error) {
          emit({ type: 'error', error: error.message });
        }

        if (!settled && message.type === 'welcome') {
          settled = true;
          clearTimeout(timer);
          resolve(message);
        }
      };

      activeSocket.onclose = () => {
        clearTimeout(timer);
        if (!settled) {
          settled = true;
          reject(new Error('无法连接到信令服务器'));
          return;
        }

        if (socket === activeSocket) {
          socket = null;
        }

        if (roomClosing) {
          handleUnexpectedClose('WebRTC 房间已关闭');
          return;
        }

        void reconnectSignalSocket('WebRTC 房间连接已断开');
      };
    });
  }

  return {
    async host(payload = {}) {
      manualClose = true;
      resetState();
      manualClose = false;

      const serverUrl = normalizeSignalServerUrl(payload.serverUrl);
      const response = await fetchImpl(buildApiUrl(serverUrl, '/api/rooms'), {
        method: 'POST',
        headers: buildHeaders(payload.apiToken),
        body: JSON.stringify({
          password: payload.password || '',
          roomId: typeof payload.roomId === 'string' ? payload.roomId.trim() : undefined
        })
      });
      const result = await parseJsonResponse(response);

      role = 'host';
      roomId = result.roomId;
      localFileHash = payload.localFileHash;
      stunServers = normalizeAnnouncedStunServers(result);
      signalServerUrl = serverUrl;
      signalToken = result.hostToken;

      await connectSocket(serverUrl, result.hostToken);

      return {
        roomId,
        role: 'host',
        stunServers
      };
    },

    async join(payload = {}) {
      manualClose = true;
      resetState();
      manualClose = false;

      if (typeof payload.roomId !== 'string' || payload.roomId.trim().length === 0) {
        throw new Error('房间号不能为空');
      }

      const serverUrl = normalizeSignalServerUrl(payload.serverUrl);
      const roomIdInput = payload.roomId.trim();
      const response = await fetchImpl(buildApiUrl(serverUrl, `/api/rooms/${encodeURIComponent(roomIdInput)}/join`), {
        method: 'POST',
        headers: buildHeaders(payload.apiToken),
        body: JSON.stringify({
          password: payload.password || ''
        })
      });
      const result = await parseJsonResponse(response);

      role = 'audience';
      roomId = result.roomId;
      peerId = result.peerId;
      localFileHash = payload.localFileHash;
      stunServers = normalizeAnnouncedStunServers(result);
      clientVerified = false;
      signalServerUrl = serverUrl;
      signalToken = result.peerToken;

      await connectSocket(serverUrl, result.peerToken);

      return new Promise((resolve, reject) => {
        const timer = setTimeout(() => {
          cleanupJoinState(new Error('等待房主完成校验超时'));
          manualClose = true;
          resetState();
          manualClose = false;
        }, connectTimeoutMs);

        joinState = { resolve, reject, timer };
      });
    },

    async broadcastSync(message) {
      if (role !== 'host') {
        return 0;
      }

      const serialized = JSON.stringify(message);
      let sentCount = 0;

      for (const peerKey of verifiedPeers) {
        const connection = peerConnections.get(peerKey);
        if (!connection || !connection.channel || connection.channel.readyState !== 'open') {
          continue;
        }

        connection.channel.send(serialized);
        sentCount += 1;
      }

      return sentCount;
    },

    close() {
      manualClose = true;

      if (role === 'host' && socket && socket.readyState === 1) {
        try {
          sendSignal({ type: 'close-room' });
        } catch {}
      }

      resetState();
      manualClose = false;
    }
  };
}

module.exports = {
  normalizeSignalServerUrl,
  createWebRTCSyncRoom
};
