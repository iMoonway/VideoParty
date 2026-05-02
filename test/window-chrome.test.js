const {
  WINDOWS_TITLE_BAR_COLOR,
  WINDOWS_TITLE_BAR_SYMBOL_COLOR,
  WINDOWS_TITLE_BAR_HEIGHT,
  buildBrowserWindowChromeOptions,
  applyWindowChrome
} = require('../src/window-chrome');

describe('WindowChrome', () => {
  describe('buildBrowserWindowChromeOptions', () => {
    test('应该默认隐藏窗口菜单栏', () => {
      const options = buildBrowserWindowChromeOptions('linux');

      expect(options.autoHideMenuBar).toBe(true);
      expect(options.backgroundColor).toBe(WINDOWS_TITLE_BAR_COLOR);
    });

    test('应该在 Windows 下启用标题栏覆盖层样式', () => {
      const options = buildBrowserWindowChromeOptions('win32');

      expect(options.titleBarStyle).toBe('hidden');
      expect(options.titleBarOverlay).toEqual({
        color: WINDOWS_TITLE_BAR_COLOR,
        symbolColor: WINDOWS_TITLE_BAR_SYMBOL_COLOR,
        height: WINDOWS_TITLE_BAR_HEIGHT
      });
    });

    test('应该在非 Windows 平台下跳过标题栏覆盖层', () => {
      const options = buildBrowserWindowChromeOptions('darwin');

      expect(options.titleBarStyle).toBeUndefined();
      expect(options.titleBarOverlay).toBeUndefined();
    });
  });

  describe('applyWindowChrome', () => {
    test('应该移除菜单并隐藏菜单栏', () => {
      const browserWindow = {
        removeMenu: jest.fn(),
        setMenuBarVisibility: jest.fn()
      };

      applyWindowChrome(browserWindow);

      expect(browserWindow.removeMenu).toHaveBeenCalledTimes(1);
      expect(browserWindow.setMenuBarVisibility).toHaveBeenCalledWith(false);
    });

    test('应该允许传入空窗口对象', () => {
      expect(() => applyWindowChrome(null)).not.toThrow();
    });
  });
});
