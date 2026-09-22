/**
 * 运行时验证 - 局域网房主 / 观众联机（需要 .env，且需要两个应用实例）
 *
 * 验证内容：
 *   - 房主开启房间（SyncServer 动态端口分配）
 *   - ws 模块在 asar 内能否正常加载（SyncServer / SyncClient）
 *   - SHA-256 文件 hash 校验放行
 *   - WebSocket 双向同步与 client-joined 状态回传
 *   - 两个实例可并发运行
 *
 * 单独运行前需先启动两个实例（见 run-all.js 的做法）：
 *   实例 A（房主）   --remote-debugging-port=9222
 *   实例 B（观众）   --remote-debugging-port=9224 --user-data-dir=<独立目录>
 * 然后：node test/manual/check-lan-sync.js 9222 9224
 */
const { attach, sleep, snapshotExpression, clickAndWaitForStatus } = require('./cdp');
const { loadEnvConfig, shouldRunIntegration } = require('../test-env');

async function run({ hostPort, audiencePort }) {
  const config = loadEnvConfig();
  if (!shouldRunIntegration(config)) {
    return {
      ok: false,
      skipped: true,
      failures: ['未配置 .env（TEST_MPV_PATH / TEST_VIDEO_PATH），已跳过局域网联机校验'],
      details: { rawConfig: config }
    };
  }

  const host = await attach(hostPort);
  const audience = await attach(audiencePort);

  const details = {};
  const failures = [];

  // ---- 房主：开启房间并播放 ----
  const hostSetup = `
    document.getElementById('mpvPath').value = ${JSON.stringify(config.mpvPath)};
    document.getElementById('videoPath').value = ${JSON.stringify(config.videoPath)};
  `;
  details.hostLaunch = await host.evaluate(clickAndWaitForStatus('hostPlay', 90000, hostSetup));

  const portMatch = /端口[:：]\s*(\d+)/.exec((details.hostLaunch && details.hostLaunch.status) || '');
  const roomPort = portMatch ? portMatch[1] : null;
  details.roomPort = roomPort;

  if (!roomPort) {
    failures.push(`未能从房主状态解析出房间端口: ${JSON.stringify(details.hostLaunch)}`);
  } else {
    // ---- 观众：按 ip:port 加入 ----
    const audienceSetup = `
      document.getElementById('mpvPath').value = ${JSON.stringify(config.mpvPath)};
      document.getElementById('videoPath').value = ${JSON.stringify(config.videoPath)};
      document.getElementById('syncAddress').value = '127.0.0.1:${roomPort}';
    `;
    details.audienceLaunch = await audience.evaluate(clickAndWaitForStatus('startPlay', 90000, audienceSetup));

    if (!/已连接到/.test((details.audienceLaunch && details.audienceLaunch.status) || '')) {
      failures.push(`观众加入房间未成功: ${JSON.stringify(details.audienceLaunch)}`);
    }

    await sleep(5000);
    details.hostSnapshot = await host.evaluate(snapshotExpression());
    details.audienceSnapshot = await audience.evaluate(snapshotExpression());

    if (!/在线:\s*1/.test(details.hostSnapshot.syncStatus || '')) {
      failures.push(`房主未回传「在线: 1」，client-joined 状态链路可能异常: ${JSON.stringify(details.hostSnapshot.syncStatus)}`);
    }

    if (!/观众模式/.test(details.audienceSnapshot.syncStatus || '')) {
      failures.push(`观众侧未进入观众模式: ${JSON.stringify(details.audienceSnapshot.syncStatus)}`);
    }
  }

  const hostErrors = host.collectErrors();
  const audienceErrors = audience.collectErrors();
  details.rendererErrors = { host: hostErrors, audience: audienceErrors };
  if (hostErrors.consoleErrors.length + hostErrors.exceptions.length > 0) {
    failures.push(`房主实例渲染层存在错误: ${JSON.stringify(hostErrors)}`);
  }
  if (audienceErrors.consoleErrors.length + audienceErrors.exceptions.length > 0) {
    failures.push(`观众实例渲染层存在错误: ${JSON.stringify(audienceErrors)}`);
  }

  host.close();
  audience.close();
  return { ok: failures.length === 0, failures, details };
}

module.exports = { run };

if (require.main === module) {
  const hostPort = Number(process.argv[2] || 9222);
  const audiencePort = Number(process.argv[3] || 9224);
  run({ hostPort, audiencePort })
    .then((result) => {
      console.log(JSON.stringify(result, null, 2));
      process.exit(result.ok ? 0 : 1);
    })
    .catch((error) => {
      console.error(`验证失败: ${error.message}`);
      process.exit(1);
    });
}
