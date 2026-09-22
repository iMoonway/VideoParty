/**
 * 运行时验证 - 配置持久化与启动回填（不需要 MPV / .env）
 *
 * 验证内容：
 *   - get-config / save-config 两个 IPC 通道是否可用
 *   - 保存后是否真的落到 <userData>/config.json
 *   - 用一个独立的 app-config 实例能否读回该文件（交叉校验）
 *   - 页面 reload 后 #mpvPath 是否被回填
 *   - 保存的路径失效时是否给出「请重新选择」提示
 *
 * 单独运行：node test/manual/check-config.js [CDP端口] [userData目录]
 * 注意：必须让应用使用独立 userData 目录运行，否则会写脏真实配置。
 */
const fs = require('fs');
const path = require('path');
const { attach, sleep } = require('./cdp');
const { createAppConfig, DEFAULT_FILE_NAME } = require('../../src/app-config');

const EXPECTED_CONFIG = {
  mpvPath: 'D:\\videoparty-verify\\mpv.net',
  lastVideoDir: 'D:\\videoparty-verify\\movies',
  lastMpvDir: 'D:\\videoparty-verify\\tools'
};

async function waitForPrefilledMpvPath(cdp, timeoutMs = 25000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    await sleep(500);
    const value = await cdp.evaluate("(document.getElementById('mpvPath') || {}).value || ''");
    if (typeof value === 'string' && value.length > 0) {
      return value;
    }
  }
  return '';
}

async function run({ port, userDataDir }) {
  const cdp = await attach(port);
  const details = {};
  const failures = [];

  // ---- 1) 初始读取 ----
  details.initial = await cdp.evaluate('window.electronAPI.getConfig()');
  if (!details.initial || details.initial.success !== true || typeof details.initial.config !== 'object') {
    failures.push(`getConfig IPC 失败: ${JSON.stringify(details.initial)}`);
  }

  // ---- 2) 保存配置 ----
  details.saved = await cdp.evaluate(`window.electronAPI.saveConfig(${JSON.stringify(EXPECTED_CONFIG)})`);
  if (!details.saved || details.saved.success !== true) {
    failures.push(`saveConfig IPC 失败: ${JSON.stringify(details.saved)}`);
  }

  // ---- 3) 校验落盘内容（用独立 app-config 实例交叉读取）----
  if (userDataDir) {
    const configFilePath = path.join(userDataDir, DEFAULT_FILE_NAME);
    details.configFilePath = configFilePath;

    if (!fs.existsSync(configFilePath)) {
      failures.push(`配置文件未生成: ${configFilePath}`);
    } else {
      let raw = '';
      try {
        raw = fs.readFileSync(configFilePath, 'utf-8');
        details.configFileRaw = raw;
      } catch (error) {
        failures.push(`读取配置文件失败: ${error.message}`);
      }

      const reloaded = createAppConfig({ baseDir: userDataDir });
      details.configFileParsed = reloaded.getAll();

      for (const [key, value] of Object.entries(EXPECTED_CONFIG)) {
        if (details.configFileParsed[key] !== value) {
          failures.push(`配置文件中的 ${key} 不匹配: ${JSON.stringify(details.configFileParsed[key])} !== ${JSON.stringify(value)}`);
        }
      }
    }
  } else {
    failures.push('未提供 userDataDir，无法校验配置文件落盘位置');
  }

  // ---- 4) reload 页面，验证启动回填 ----
  await cdp.evaluate('(location.reload(), true)');
  details.prefilledMpvPath = await waitForPrefilledMpvPath(cdp);

  if (details.prefilledMpvPath !== EXPECTED_CONFIG.mpvPath) {
    failures.push(`reload 后 #mpvPath 未按预期回填: ${JSON.stringify(details.prefilledMpvPath)}`);
  }

  // ---- 5) 失效路径提示 ----
  details.statusAfterReload = await cdp.evaluate("(document.getElementById('status') || {}).textContent || ''");
  if (!details.statusAfterReload.includes('无效')) {
    failures.push(`保存的路径失效时未给出提示: ${JSON.stringify(details.statusAfterReload)}`);
  }

  const errors = cdp.collectErrors();
  details.rendererErrors = errors;
  if (errors.exceptions.length > 0) {
    failures.push(`渲染层存在异常: ${JSON.stringify(errors.exceptions)}`);
  }

  cdp.close();
  return { ok: failures.length === 0, failures, details };
}

module.exports = { run };

if (require.main === module) {
  const port = Number(process.argv[2] || 9222);
  const userDataDir = process.argv[3] || null;
  run({ port, userDataDir })
    .then((result) => {
      console.log(JSON.stringify(result, null, 2));
      process.exit(result.ok ? 0 : 1);
    })
    .catch((error) => {
      console.error(`验证失败: ${error.message}`);
      process.exit(1);
    });
}
