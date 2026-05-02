const WINDOWS_TITLE_BAR_COLOR = '#111827';
const WINDOWS_TITLE_BAR_SYMBOL_COLOR = '#f8fafc';
const WINDOWS_TITLE_BAR_HEIGHT = 40;

function buildBrowserWindowChromeOptions(platform = process.platform) {
  const options = {
    autoHideMenuBar: true,
    backgroundColor: WINDOWS_TITLE_BAR_COLOR
  };

  if (platform === 'win32') {
    options.titleBarStyle = 'hidden';
    options.titleBarOverlay = {
      color: WINDOWS_TITLE_BAR_COLOR,
      symbolColor: WINDOWS_TITLE_BAR_SYMBOL_COLOR,
      height: WINDOWS_TITLE_BAR_HEIGHT
    };
  }

  return options;
}

function applyWindowChrome(browserWindow) {
  if (!browserWindow) {
    return;
  }

  if (typeof browserWindow.removeMenu === 'function') {
    browserWindow.removeMenu();
  }

  if (typeof browserWindow.setMenuBarVisibility === 'function') {
    browserWindow.setMenuBarVisibility(false);
  }
}

module.exports = {
  WINDOWS_TITLE_BAR_COLOR,
  WINDOWS_TITLE_BAR_SYMBOL_COLOR,
  WINDOWS_TITLE_BAR_HEIGHT,
  buildBrowserWindowChromeOptions,
  applyWindowChrome
};
