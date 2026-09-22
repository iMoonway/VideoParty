/**
 * 运行时验证 - 一键运行器
 *
 * 启动真实应用实例（优先使用已打包产物，否则用开发态 Electron），
 * 依次运行 CDP 验证项，最后汇总结果并清理进程。
 *
 * 用法：
 *   node test/manual/run-all.js                 # 运行全部验证项
 *   node test/manual/run-all.js api,playback     # 只运行指定验证项
 *   npm run verify:runtime                       # 等价于无参数运行
 *
 * 验证项：api / config / chromium-net / playback / lan-sync
 * 详细说明见 docs/test-cases.md 的「运行时验证工具（CDP）」章节。
 */
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawn, execFileSync } = require('child_process');
const { waitForCdp, sleep } = require('./cdp');

const ROOT = path.resolve(__dirname, '..', '..');
const HOST_CDP_PORT = 9222;
const AUDIENCE_CDP_PORT = 9224;

const CHECKS = {
  api: { label: '基础 API 面 / preload / IPC', module: './check-api', needs: 'host' },
  config: { label: '配置持久化 / 启动回填', module: './check-config', needs: 'host' },
  'chromium-net': { label: 'Chromium WebSocket / fetch / WebRTC 原语', module: './check-chromium-net', needs: 'host' },
  playback: { label: '真实 MPV 播放链路', module: './check-playback', needs: 'host' },
  'lan-sync': { label: '局域网房主 / 观众联机', module: './check-lan-sync', needs: 'both' }
};

function resolveLaunchTarget() {
  const packaged = path.join(ROOT, 'dist', 'win-unpacked', 'VideoParty.exe');
  if (fs.existsSync(packaged)) {
    return { command: packaged, args: [], kind: 'packaged' };
  }

  const electronBin = process.platform === 'win32'
    ? path.join(ROOT, 'node_modules', 'electron', 'dist', 'electron.exe')
    : path.join(ROOT, 'node_modules', 'electron', 'dist', 'electron');

  if (!fs.existsSync(electronBin)) {
    throw new Error(
      '找不到可启动的 Electron 二进制。请先执行 `npx electron --version` 触发按需下载，' +
      '或先运行 `npm run pack` 生成打包产物。'
    );
  }

  return { command: electronBin, args: ['.'], kind: 'dev' };
}

function spawnApp({ port, userDataDir, logName }) {
  const target = resolveLaunchTarget();
  const args = [...target.args, `--remote-debugging-port=${port}`];
  if (userDataDir) {
    fs.mkdirSync(userDataDir, { recursive: true });
    args.push(`--user-data-dir=${userDataDir}`);
  }

  const logPath = path.join(os.tmpdir(), `videoparty-verify-${logName}.log`);
  const logStream = fs.createWriteStream(logPath);

  const child = spawn(target.command, args, {
    cwd: ROOT,
    stdio: ['ignore', 'pipe', 'pipe'],
    windowsHide: false
  });
  child.stdout.pipe(logStream);
  child.stderr.pipe(logStream);

  return { child, logPath, kind: target.kind };
}

function terminate(child) {
  if (!child || child.exitCode !== null) {
    return;
  }
  try {
    if (process.platform === 'win32') {
      execFileSync('taskkill', ['/PID', String(child.pid), '/T', '/F'], { stdio: 'ignore' });
    } else {
      child.kill('SIGKILL');
    }
  } catch {
    try { child.kill(); } catch {}
  }
}

function killStrayProcesses() {
  // 验证过程中可能留下 mpv.net 进程
  const names = ['mpvnet.exe', 'mpvnet.com'];
  for (const name of names) {
    try {
      execFileSync('taskkill', ['/IM', name, '/F'], { stdio: 'ignore' });
    } catch {}
  }
}

async function main() {
  const selected = process.argv[2]
    ? process.argv[2].split(',').map((name) => name.trim()).filter(Boolean)
    : Object.keys(CHECKS);

  const unknown = selected.filter((name) => !CHECKS[name]);
  if (unknown.length > 0) {
    console.error(`未知的验证项: ${unknown.join(', ')}；可选: ${Object.keys(CHECKS).join(', ')}`);
    process.exit(2);
  }

  const needsAudience = selected.some((name) => CHECKS[name].needs === 'both');

  // 两个实例都使用独立的 userData 目录：避免验证过程写脏用户真实配置，
  // 同时避免两个实例争抢同一个 Chromium 配置目录。
  const stamp = Date.now();
  const hostUserDataDir = path.join(os.tmpdir(), `videoparty-verify-host-${stamp}`);
  const audienceUserDataDir = path.join(os.tmpdir(), `videoparty-verify-audience-${stamp}`);

  console.log(`启动应用实例（${resolveLaunchTarget().kind}）...`);
  const host = spawnApp({ port: HOST_CDP_PORT, userDataDir: hostUserDataDir, logName: 'host' });
  let audience = null;

  const results = [];

  try {
    await waitForCdp(HOST_CDP_PORT, 60000);
    console.log(`  房主/主实例已就绪 (CDP ${HOST_CDP_PORT})，日志: ${host.logPath}`);

    if (needsAudience) {
      audience = spawnApp({ port: AUDIENCE_CDP_PORT, userDataDir: audienceUserDataDir, logName: 'audience' });
      await waitForCdp(AUDIENCE_CDP_PORT, 60000);
      console.log(`  观众实例已就绪 (CDP ${AUDIENCE_CDP_PORT})，日志: ${audience.logPath}`);
    }

    for (const name of selected) {
      const check = CHECKS[name];
      process.stdout.write(`\n[${name}] ${check.label} ... `);
      let outcome;
      try {
        const { run } = require(check.module);
        outcome = await run({
          port: HOST_CDP_PORT,
          hostPort: HOST_CDP_PORT,
          audiencePort: AUDIENCE_CDP_PORT,
          userDataDir: hostUserDataDir
        });
      } catch (error) {
        outcome = { ok: false, failures: [error.message], details: {} };
      }
      results.push({ name, outcome });
      console.log(outcome.skipped ? 'SKIPPED' : outcome.ok ? 'PASS' : 'FAIL');
      if (!outcome.ok) {
        for (const failure of outcome.failures) {
          console.log(`    - ${failure}`);
        }
      }
    }
  } finally {
    terminate(audience && audience.child);
    terminate(host.child);
    await sleep(1500);
    killStrayProcesses();
    try { fs.rmSync(hostUserDataDir, { recursive: true, force: true }); } catch {}
    try { fs.rmSync(audienceUserDataDir, { recursive: true, force: true }); } catch {}
  }

  const failed = results.filter((entry) => !entry.outcome.ok && !entry.outcome.skipped);
  const skipped = results.filter((entry) => entry.outcome.skipped);

  console.log('\n================ 汇总 ================');
  for (const { name, outcome } of results) {
    console.log(`${outcome.skipped ? 'SKIP' : outcome.ok ? 'PASS' : 'FAIL'}  ${name}  (${CHECKS[name].label})`);
  }
  console.log(`通过 ${results.length - failed.length - skipped.length} / 运行 ${results.length - skipped.length}（跳过 ${skipped.length}）`);

  if (failed.length > 0) {
    console.log('\n详细结果:');
    for (const { name, outcome } of failed) {
      console.log(`\n--- ${name} ---`);
      console.log(JSON.stringify(outcome.details, null, 2));
    }
  }

  process.exit(failed.length > 0 ? 1 : 0);
}

main().catch((error) => {
  console.error(`运行器失败: ${error.message}`);
  killStrayProcesses();
  process.exit(1);
});
