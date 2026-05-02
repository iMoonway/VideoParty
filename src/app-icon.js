const path = require('path');

const APP_ICON_FILE_NAME = 'VideoParty.ico';

function getAppIconPath(baseDir = path.resolve(__dirname, '..')) {
  return path.join(baseDir, APP_ICON_FILE_NAME);
}

function buildBrowserWindowIconOptions(platform = process.platform, baseDir) {
  if (platform !== 'win32') {
    return {};
  }

  return {
    icon: getAppIconPath(baseDir)
  };
}

module.exports = {
  APP_ICON_FILE_NAME,
  getAppIconPath,
  buildBrowserWindowIconOptions
};
