const path = require('path');
const fs = require('fs');
const MPVClient = require('../src/mpv-client');
const MPVLauncher = require('../src/mpv-launcher');

function loadEnvConfig() {
  if (process.env.TEST_MPV_PATH && process.env.TEST_VIDEO_PATH) {
    return { mpvPath: process.env.TEST_MPV_PATH, videoPath: process.env.TEST_VIDEO_PATH };
  }

  const envPath = path.join(__dirname, '..', '.env');
  if (!fs.existsSync(envPath)) {
    return { mpvPath: null, videoPath: null };
  }

  const envContent = fs.readFileSync(envPath, 'utf-8');
  const config = {};
  envContent.split('\n').forEach(line => {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) return;
    const match = trimmed.match(/^(\w+)\s*=\s*"?([^"]*)"?/);
    if (match) {
      config[match[1]] = match[2];
    }
  });

  return {
    mpvPath: config.TEST_MPV_PATH || null,
    videoPath: config.TEST_VIDEO_PATH || null
  };
}

const { mpvPath: TEST_MPV_PATH, videoPath: TEST_VIDEO_PATH } = loadEnvConfig();
const shouldRun = shouldRunIntegration();

function shouldRunIntegration() {
  return !!(TEST_MPV_PATH && TEST_VIDEO_PATH &&
    fs.existsSync(TEST_MPV_PATH) && fs.existsSync(TEST_VIDEO_PATH));
}

const describeIf = shouldRun ? describe : describe.skip;

describeIf('MPVClient Integration (.env)', () => {
  let client;
  let launchedProcess;

  async function cleanupAllMpvProcesses() {
    const { execSync } = require('child_process');
    try {
      execSync('taskkill /IM mpvnet.exe /F 2>nul');
    } catch {}
    try {
      execSync('taskkill /IM mpvnet.com /F 2>nul');
    } catch {}
    await new Promise(r => setTimeout(r, 2000));
  }

  beforeEach(async () => {
    await cleanupAllMpvProcesses();
  });

  afterEach(async () => {
    if (client) {
      client.disconnect();
      client = null;
    }
    await cleanupAllMpvProcesses();
  });

  function connectWithRetry(pipeName, maxRetries = 15, delayMs = 1000) {
    return new Promise(async (resolve, reject) => {
      for (let i = 0; i < maxRetries; i++) {
        try {
          client = new MPVClient();
          await client.connect(null, pipeName);
          return resolve();
        } catch (err) {
          if (i === maxRetries - 1) {
            return reject(err);
          }
          await new Promise(r => setTimeout(r, delayMs));
        }
      }
    });
  }

  async function launchWithPipeVerification(mpvPath, videoPath = null) {
    const launchResult = await MPVLauncher.launch(mpvPath, videoPath);
    launchedProcess = launchResult.process;

    for (let i = 0; i < 20; i++) {
      const pipePath = launchResult.pipeName.replace('\\\\.\\pipe\\', '\\\\.\\pipe\\');
      try {
        fs.accessSync(pipePath);
        return launchResult;
      } catch {
        await new Promise(r => setTimeout(r, 1000));
      }
    }

    return launchResult;
  }

  test('应该通过命名管道连接真实 MPV 实例并读取属性', async () => {
    const launchResult = await launchWithPipeVerification(TEST_MPV_PATH, TEST_VIDEO_PATH);

    await connectWithRetry(launchResult.pipeName);

    const duration = await client.getProperty('duration');

    expect(typeof duration).toBe('number');
    expect(duration).toBeGreaterThanOrEqual(0);
  }, 60000);

  test('应该通过 getMediaTitle 获取标题', async () => {
    const launchResult = await launchWithPipeVerification(TEST_MPV_PATH, TEST_VIDEO_PATH);

    await connectWithRetry(launchResult.pipeName);

    const title = await client.getMediaTitle();

    expect(typeof title).toBe('string');
  }, 60000);

  test('应该通过 loadFile 加载新视频', async () => {
    const launchResult = await launchWithPipeVerification(TEST_MPV_PATH);

    await connectWithRetry(launchResult.pipeName);

    await client.loadFile(TEST_VIDEO_PATH);

    const title = await client.getMediaTitle();
    expect(typeof title).toBe('string');
  }, 60000);

  test('应该在播放完成后暂停而不是自动播放下一个', async () => {
    const launchResult = await launchWithPipeVerification(TEST_MPV_PATH, TEST_VIDEO_PATH);

    await connectWithRetry(launchResult.pipeName);

    await client.sendCommand('set_property', ['keep-open', 'yes']);
    const keepOpen = await client.getProperty('keep-open');
    expect(keepOpen === 'yes' || keepOpen === true).toBe(true);

    const duration = await client.getProperty('duration');
    if (typeof duration !== 'number' || duration <= 0) {
      return;
    }

    const seekPosition = Math.max(0, duration - 2);
    await client.sendCommand('seek', [seekPosition, 'absolute']);

    await client.sendCommand('set_property', ['pause', false]);

    await new Promise(r => setTimeout(r, Math.min(10000, (duration + 3) * 1000)));

    const paused = await client.getProperty('pause');
    const playlistCount = await client.getProperty('playlist-count').catch(() => 1);
    const timePos = await client.getProperty('time-pos');

    expect(paused).toBe(true);
    expect(playlistCount).toBeLessThanOrEqual(1);
    expect(typeof timePos).toBe('number');
    expect(timePos).toBeGreaterThanOrEqual(seekPosition - 1);
  }, 120000);
});
