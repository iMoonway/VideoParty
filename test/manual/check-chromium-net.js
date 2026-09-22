/**
 * 运行时验证 - Chromium 网络 / WebRTC 原语（自包含，不需要 .env 或外部服务）
 *
 * 为什么需要这个：src/webrtc-sync-room.js 依赖三个 Chromium 提供的全局原语
 *   - globalThis.WS         -> 信令通道（buildWebSocketUrl / connectSocket）
 *   - globalThis.fetch      -> Worker 房间创建 / 加入 HTTP API
 *   - globalThis.RTCPeerConnection -> videoparty-sync DataChannel
 * 而单元测试通过 webSocketFactory / peerConnectionFactory 注入「假对象」绕过了它们，
 * 因此 Chromium 版本升级（如 120 -> 152）对这三个原语的任何破坏都无法被 Jest 发现。
 *
 * 本脚本在真实应用进程内用真实 Chromium 实现验证这三者：
 *   - WebSocket 连接本地 echo 服务并完成收发回环
 *   - fetch 向本地 HTTP 服务发 POST 并解析 JSON
 *   - 两个 RTCPeerConnection 在本地 loopback 完成 offer/answer 协商、
 *     DataChannel 打开，并真实收发一条 sync 消息
 *
 * 单独运行：node test/manual/check-chromium-net.js [CDP端口]
 */
const http = require('http');
const WebSocket = require('ws');
const { attach, sleep } = require('./cdp');

const DEFAULT_CDP_PORT = 9222;
const WS_ECHO_PORT = 19333;
const HTTP_PROBE_PORT = 19334;

async function run({ port = DEFAULT_CDP_PORT } = {}) {
  const details = {};
  const failures = [];

  // 本地 WebSocket echo 服务
  const wsServer = new WebSocket.Server({ host: '127.0.0.1', port: WS_ECHO_PORT });
  wsServer.on('connection', (socket) => {
    socket.on('message', (data) => socket.send(`echo:${data.toString()}`));
  });
  await new Promise((resolve) => wsServer.on('listening', resolve));

  // 本地 HTTP 服务
  const httpServer = http.createServer((req, res) => {
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ ok: true, path: req.url, method: req.method }));
  });
  await new Promise((resolve) => httpServer.listen(HTTP_PROBE_PORT, '127.0.0.1', resolve));

  const cdp = await attach(port);

  try {
    // ---- 1) WebSocket ----
    details.webSocket = await cdp.evaluate(`(async () => {
      const result = { impl: typeof WebSocket };
      return await new Promise((resolve) => {
        const timer = setTimeout(() => resolve({ ...result, opened: false, error: 'timeout' }), 10000);
        let socket;
        try {
          socket = new WebSocket('ws://127.0.0.1:${WS_ECHO_PORT}');
        } catch (error) {
          clearTimeout(timer);
          return resolve({ ...result, opened: false, error: 'constructor: ' + error.message });
        }
        socket.onopen = () => { result.opened = true; socket.send('videoparty-ping'); };
        socket.onmessage = (event) => {
          clearTimeout(timer);
          result.reply = event.data;
          socket.close();
          resolve(result);
        };
        socket.onerror = () => { clearTimeout(timer); resolve({ ...result, opened: result.opened || false, error: 'onerror' }); };
      });
    })()`);
    if (!details.webSocket || details.webSocket.reply !== 'echo:videoparty-ping') {
      failures.push(`Chromium WebSocket 回环失败: ${JSON.stringify(details.webSocket)}`);
    }

    // ---- 2) fetch ----
    details.fetch = await cdp.evaluate(`(async () => {
      try {
        const response = await fetch('http://127.0.0.1:${HTTP_PROBE_PORT}/api/rooms', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ probe: true })
        });
        return { impl: typeof fetch, status: response.status, body: await response.json() };
      } catch (error) {
        return { impl: typeof fetch, error: error.message };
      }
    })()`);
    if (!details.fetch || details.fetch.status !== 200 || !details.fetch.body || details.fetch.body.ok !== true) {
      failures.push(`Chromium fetch 失败: ${JSON.stringify(details.fetch)}`);
    }

    // ---- 3) RTCPeerConnection + DataChannel（本地 loopback，不需要 STUN）----
    details.webRTC = await cdp.evaluate(`(async () => {
      const result = { impl: typeof RTCPeerConnection, iceServers: [] };
      let host, audience;
      try {
        host = new RTCPeerConnection({ iceServers: [] });
        audience = new RTCPeerConnection({ iceServers: [] });
      } catch (error) {
        return { ...result, error: '构造失败: ' + error.message };
      }

      host.onicecandidate = (event) => { if (event.candidate) audience.addIceCandidate(event.candidate).catch(() => {}); };
      audience.onicecandidate = (event) => { if (event.candidate) host.addIceCandidate(event.candidate).catch(() => {}); };

      const incomingChannel = new Promise((resolve) => { audience.ondatachannel = (event) => resolve(event.channel); });

      try {
        const channel = host.createDataChannel('videoparty-sync');
        const channelOpen = new Promise((resolve, reject) => {
          channel.onopen = () => resolve('open');
          channel.onerror = () => reject(new Error('datachannel error'));
          setTimeout(() => reject(new Error('datachannel open timeout')), 15000);
        });

        const offer = await host.createOffer();
        await host.setLocalDescription(offer);
        await audience.setRemoteDescription(host.localDescription);
        const answer = await audience.createAnswer();
        await audience.setLocalDescription(answer);
        await host.setRemoteDescription(audience.localDescription);
        result.sdpTypes = { offer: offer.type, answer: answer.type };

        await channelOpen;
        result.dataChannelState = channel.readyState;

        const remoteChannel = await incomingChannel;
        const received = new Promise((resolve, reject) => {
          remoteChannel.onmessage = (event) => resolve(event.data);
          setTimeout(() => reject(new Error('message timeout')), 10000);
        });
        channel.send(JSON.stringify({ type: 'sync', timePos: 12.5, paused: false, ts: Date.now() }));
        result.roundTrip = JSON.parse(await received);

        result.connectionState = host.connectionState;
        result.iceConnectionState = host.iceConnectionState;

        channel.close();
        remoteChannel.close();
        host.close();
        audience.close();
        return result;
      } catch (error) {
        try { host.close(); audience.close(); } catch {}
        return { ...result, error: error.message };
      }
    })()`);

    const rtc = details.webRTC || {};
    if (rtc.dataChannelState !== 'open' || rtc.connectionState !== 'connected') {
      failures.push(`Chromium RTCPeerConnection / DataChannel 失败: ${JSON.stringify(rtc)}`);
    }
    if (!rtc.roundTrip || rtc.roundTrip.type !== 'sync' || rtc.roundTrip.timePos !== 12.5) {
      failures.push(`DataChannel 同步消息回环失败: ${JSON.stringify(rtc.roundTrip)}`);
    }

    const errors = cdp.collectErrors();
    details.rendererErrors = errors;
    if (errors.consoleErrors.length > 0 || errors.exceptions.length > 0) {
      failures.push(`渲染层存在错误: ${JSON.stringify(errors)}`);
    }
  } finally {
    cdp.close();
    wsServer.close();
    httpServer.close();
    await sleep(100);
  }

  return { ok: failures.length === 0, failures, details };
}

module.exports = { run };

if (require.main === module) {
  const port = Number(process.argv[2] || DEFAULT_CDP_PORT);
  run({ port })
    .then((result) => {
      console.log(JSON.stringify(result, null, 2));
      process.exit(result.ok ? 0 : 1);
    })
    .catch((error) => {
      console.error(`验证失败: ${error.message}`);
      process.exit(1);
    });
}
