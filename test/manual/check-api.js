/**
 * 运行时验证 - 基础 API 面（不需要 MPV / .env）
 *
 * 验证内容：
 *   - preload 是否成功注入 window.electronAPI（contextBridge 正常）
 *   - 19 个 IPC 方法是否全部可用
 *   - ipcMain.handle <-> ipcRenderer.invoke 往返是否正常
 *   - Windows 标题栏覆盖层（titleBarOverlay）是否生效
 *   - 渲染层是否有 JS 异常 / 控制台错误
 *
 * 单独运行：node test/manual/check-api.js [CDP端口]
 */
const { attach, snapshotExpression } = require('./cdp');

const EXPECTED_API_METHODS = [
  'startPlayback',
  'getPlaybackStatus',
  'selectVideoFile',
  'selectMPVDirectory',
  'calculateFileHash',
  'applyPlaybackSync',
  'hostRoom',
  'closeRoom',
  'joinRoom',
  'stopSync',
  'hostWebRTCRoom',
  'joinWebRTCRoom',
  'sendWebRTCSync',
  'closeWebRTCRoom',
  'startLanSync',
  'stopLanSync',
  'onMainLog',
  'onSyncStatus',
  'onWebRTCEvent'
];

async function run({ port }) {
  const cdp = await attach(port);
  const details = {};
  const failures = [];

  details.page = await cdp.evaluate(
    '({ url: location.href, title: document.title, readyState: document.readyState, userAgent: navigator.userAgent })'
  );

  const api = await cdp.evaluate('({ type: typeof window.electronAPI, methods: Object.keys(window.electronAPI || {}) })');
  details.electronAPI = api;

  if (!api || api.type !== 'object') {
    failures.push('window.electronAPI 未注入（preload / contextBridge 可能失效）');
  } else {
    const missing = EXPECTED_API_METHODS.filter((name) => !api.methods.includes(name));
    if (missing.length > 0) {
      failures.push(`electronAPI 缺少方法: ${missing.join(', ')}`);
    }
  }

  details.getPlaybackStatus = await cdp.evaluate('window.electronAPI.getPlaybackStatus()');
  if (!details.getPlaybackStatus || details.getPlaybackStatus.success !== true) {
    failures.push(`getPlaybackStatus IPC 往返失败: ${JSON.stringify(details.getPlaybackStatus)}`);
  }

  details.applyPlaybackSync = await cdp.evaluate('window.electronAPI.applyPlaybackSync({ paused: true })');
  if (!details.applyPlaybackSync || details.applyPlaybackSync.success !== true) {
    failures.push(`applyPlaybackSync IPC 往返失败: ${JSON.stringify(details.applyPlaybackSync)}`);
  }

  details.snapshot = await cdp.evaluate(snapshotExpression());

  // Windows 标题栏覆盖层：生效时 env(titlebar-area-height) 应等于 main.js 里配置的高度
  details.titleBarOverlay = await cdp.evaluate(`(() => {
    const probe = document.createElement('div');
    probe.style.cssText = 'position:fixed;top:0;left:0;height:env(titlebar-area-height,0px);width:env(titlebar-area-width,0px);';
    document.body.appendChild(probe);
    const rect = probe.getBoundingClientRect();
    const result = { height: rect.height, width: rect.width };
    probe.remove();
    return result;
  })()`);

  if (process.platform === 'win32') {
    if (!details.titleBarOverlay || details.titleBarOverlay.height <= 0) {
      failures.push(`Windows 标题栏覆盖层未生效: ${JSON.stringify(details.titleBarOverlay)}`);
    }
  }

  const errors = cdp.collectErrors();
  details.rendererErrors = errors;
  if (errors.consoleErrors.length > 0 || errors.exceptions.length > 0) {
    failures.push(`渲染层存在错误: ${JSON.stringify(errors)}`);
  }

  cdp.close();
  return { ok: failures.length === 0, failures, details };
}

module.exports = { run, EXPECTED_API_METHODS };

if (require.main === module) {
  const port = Number(process.argv[2] || 9222);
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
