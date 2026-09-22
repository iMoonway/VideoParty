/**
 * CDP 验证工具 - 共享辅助模块
 *
 * 这一组工具（test/manual/）用于验证 Jest 覆盖不到的那一层：真实 Electron 运行时
 * 与打包（asar）后的行为。原因：Jest 跑在纯 Node 中、从不加载 Electron，因此无法
 * 发现 preload/contextBridge 失效、IPC 通道不匹配、asar 模块解析问题，以及
 * `globalThis.WebSocket` / `RTCPeerConnection` 这类 Chromium 版本相关的原语回归
 * （src/webrtc-sync-room.js 的信令与 DataChannel 依赖它们，而单元测试会用假对象绕过）。
 *
 * 使用方式见 docs/test-cases.md 的「运行时验证工具（CDP）」章节。
 */
const http = require('http');
const WebSocket = require('ws');

function fetchJson(url) {
  return new Promise((resolve, reject) => {
    const request = http.get(url, (res) => {
      let body = '';
      res.on('data', (chunk) => (body += chunk));
      res.on('end', () => {
        try {
          resolve(JSON.parse(body));
        } catch (error) {
          reject(new Error(`响应不是合法 JSON: ${url} -> ${body.slice(0, 200)}`));
        }
      });
    });
    request.on('error', reject);
    request.setTimeout(10000, () => request.destroy(new Error(`请求超时: ${url}`)));
  });
}

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/** 等待某个 CDP 端口可用 */
async function waitForCdp(port, timeoutMs = 30000) {
  const deadline = Date.now() + timeoutMs;
  let lastError = null;
  while (Date.now() < deadline) {
    try {
      const targets = await fetchJson(`http://127.0.0.1:${port}/json/list`);
      const page = targets.find((target) => target.type === 'page');
      if (page) {
        return page;
      }
      lastError = new Error(`端口 ${port} 上未找到 type=page 的目标`);
    } catch (error) {
      lastError = error;
    }
    await sleep(500);
  }
  throw new Error(`等待 CDP 端口 ${port} 超时: ${lastError ? lastError.message : '未知原因'}`);
}

/**
 * 附着到指定 CDP 端口上的页面
 * @returns {Promise<{ evaluate: Function, collectErrors: Function, close: Function, page: object }>}
 */
async function attach(port) {
  const page = await waitForCdp(port);
  const socket = new WebSocket(page.webSocketDebuggerUrl, { perMessageDeflate: false });

  let seq = 0;
  const pending = new Map();
  const events = [];

  socket.on('message', (raw) => {
    let message;
    try {
      message = JSON.parse(raw.toString());
    } catch {
      return;
    }
    if (message.id && pending.has(message.id)) {
      const { resolve } = pending.get(message.id);
      pending.delete(message.id);
      resolve(message);
      return;
    }
    if (message.method) {
      events.push(message);
    }
  });

  const send = (method, params) =>
    new Promise((resolve) => {
      const id = ++seq;
      pending.set(id, { resolve });
      socket.send(JSON.stringify({ id, method, params }));
    });

  await new Promise((resolve, reject) => {
    socket.on('open', resolve);
    socket.on('error', reject);
  });

  await send('Runtime.enable');
  await send('Log.enable');

  async function evaluate(expression) {
    const reply = await send('Runtime.evaluate', {
      expression,
      awaitPromise: true,
      returnByValue: true
    });
    const result = reply.result || {};
    if (result.exceptionDetails) {
      const description = (result.exceptionDetails.exception || {}).description;
      return { __error: description || result.exceptionDetails.text };
    }
    return result.result ? result.result.value : undefined;
  }

  function collectErrors() {
    return {
      consoleErrors: events
        .filter((event) => event.method === 'Log.entryAdded' && event.params.entry.level === 'error')
        .map((event) => event.params.entry.text),
      exceptions: events
        .filter((event) => event.method === 'Runtime.exceptionThrown')
        .map((event) => event.params.exceptionDetails.text)
    };
  }

  return { evaluate, collectErrors, close: () => socket.close(), page };
}

/** 渲染层 DOM 快照表达式（用于每次验证统一汇报页面状态） */
function snapshotExpression() {
  return `({
    url: location.href,
    status: (document.getElementById('status') || {}).textContent ? document.getElementById('status').textContent.trim() : '',
    syncStatus: (document.getElementById('syncStatus') || {}).textContent ? document.getElementById('syncStatus').textContent.trim() : '',
    lanStatus: (document.getElementById('lanStatus') || {}).textContent ? document.getElementById('lanStatus').textContent.trim() : '',
    playbackTitle: (document.getElementById('playbackTitle') || {}).textContent || '',
    playbackProgress: (document.getElementById('playbackProgress') || {}).textContent || '',
    startPlayText: (document.getElementById('startPlay') || {}).textContent || '',
    hostPlayText: (document.getElementById('hostPlay') || {}).textContent || ''
  })`;
}

/** 在页面内点击某个元素并等待状态栏出现文字 */
function clickAndWaitForStatus(elementId, timeoutMs = 60000, setupScript = '') {
  return `(async () => {
    ${setupScript}
    const statusEl = document.getElementById('status');
    document.getElementById('${elementId}').click();
    const deadline = Date.now() + ${timeoutMs};
    while (Date.now() < deadline) {
      await new Promise((resolve) => setTimeout(resolve, 500));
      const text = (statusEl.textContent || '').trim();
      if (text) return { status: text };
    }
    return { status: '', timeout: true };
  })()`;
}

module.exports = {
  fetchJson,
  sleep,
  waitForCdp,
  attach,
  snapshotExpression,
  clickAndWaitForStatus
};
