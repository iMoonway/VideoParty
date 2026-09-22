/**
 * 运行时验证 - 真实 MPV 播放链路（需要 .env 内的 TEST_MPV_PATH / TEST_VIDEO_PATH）
 *
 * 验证内容（在真实 Electron 主进程内）：
 *   - child_process.spawn 能否启动 mpvnet.exe
 *   - 能否通过命名管道建立 MPV JSON IPC
 *   - getMediaTitle 与属性读取（duration / time-pos / pause）是否正常
 *   - 3 秒播放状态轮询是否更新到渲染层
 *
 * 单独运行：node test/manual/check-playback.js [CDP端口]
 */
const { attach, sleep, snapshotExpression, clickAndWaitForStatus } = require('./cdp');
const { loadEnvConfig, shouldRunIntegration } = require('../test-env');

async function run({ port }) {
  const config = loadEnvConfig();
  if (!shouldRunIntegration(config)) {
    return {
      ok: false,
      skipped: true,
      failures: ['未配置 .env（TEST_MPV_PATH / TEST_VIDEO_PATH），已跳过真实 MPV 校验'],
      details: { rawConfig: config }
    };
  }

  const cdp = await attach(port);
  const details = { mpvPath: config.mpvPath, videoPath: config.videoPath };
  const failures = [];

  const setupScript = `
    document.getElementById('mpvPath').value = ${JSON.stringify(config.mpvPath)};
    document.getElementById('videoPath').value = ${JSON.stringify(config.videoPath)};
  `;

  details.launch = await cdp.evaluate(clickAndWaitForStatus('startPlay', 60000, setupScript));
  if (!details.launch || !/播放成功/.test(details.launch.status || '')) {
    failures.push(`启动播放未成功，状态栏: ${JSON.stringify(details.launch)}`);
  }

  // 等待一次播放状态轮询（3 秒间隔）把标题与进度刷到渲染层
  await sleep(8000);
  details.snapshot = await cdp.evaluate(snapshotExpression());

  if (/未连接 MPV/.test(details.snapshot.playbackTitle || '')) {
    failures.push(`播放标题未更新，说明未从 MPV 读到属性: ${JSON.stringify(details.snapshot.playbackTitle)}`);
  }

  if (/--:--/.test(details.snapshot.playbackProgress || '')) {
    failures.push(`播放进度未更新（未读到时长）: ${JSON.stringify(details.snapshot.playbackProgress)}`);
  }

  const errors = cdp.collectErrors();
  details.rendererErrors = errors;
  if (errors.consoleErrors.length > 0 || errors.exceptions.length > 0) {
    failures.push(`渲染层存在错误: ${JSON.stringify(errors)}`);
  }

  cdp.close();
  return { ok: failures.length === 0, failures, details };
}

module.exports = { run };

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
