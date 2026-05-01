const fs = require('fs');
const path = require('path');

function parseEnvConfig(envContent) {
  const config = {};

  envContent.split('\n').forEach((line) => {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) {
      return;
    }

    const match = trimmed.match(/^(\w+)\s*=\s*"?([^"]*)"?/);
    if (match) {
      config[match[1]] = match[2];
    }
  });

  return config;
}

function loadEnvConfig() {
  if (process.env.TEST_MPV_PATH && process.env.TEST_VIDEO_PATH) {
    return {
      mpvPath: process.env.TEST_MPV_PATH,
      videoPath: process.env.TEST_VIDEO_PATH
    };
  }

  const envPath = path.join(__dirname, '..', '.env');
  if (!fs.existsSync(envPath)) {
    return { mpvPath: null, videoPath: null };
  }

  const config = parseEnvConfig(fs.readFileSync(envPath, 'utf-8'));
  return {
    mpvPath: config.TEST_MPV_PATH || null,
    videoPath: config.TEST_VIDEO_PATH || null
  };
}

function shouldRunIntegration(config = loadEnvConfig()) {
  return Boolean(
    config.mpvPath &&
    config.videoPath &&
    fs.existsSync(config.mpvPath) &&
    fs.existsSync(config.videoPath)
  );
}

module.exports = {
  loadEnvConfig,
  shouldRunIntegration
};
