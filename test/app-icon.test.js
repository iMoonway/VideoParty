const fs = require('fs');
const path = require('path');
const {
  APP_ICON_FILE_NAME,
  getAppIconPath,
  buildBrowserWindowIconOptions
} = require('../src/app-icon');

describe('AppIcon', () => {
  describe('getAppIconPath', () => {
    test('应该返回工作区根目录下的 ico 路径', () => {
      const iconPath = getAppIconPath();

      expect(iconPath).toBe(path.join(path.resolve(__dirname, '..'), APP_ICON_FILE_NAME));
      expect(fs.existsSync(iconPath)).toBe(true);
    });
  });

  describe('buildBrowserWindowIconOptions', () => {
    test('应该在 Windows 下返回窗口图标配置', () => {
      const iconOptions = buildBrowserWindowIconOptions('win32');

      expect(iconOptions).toEqual({
        icon: path.join(path.resolve(__dirname, '..'), APP_ICON_FILE_NAME)
      });
    });

    test('应该在非 Windows 平台下跳过窗口图标配置', () => {
      expect(buildBrowserWindowIconOptions('linux')).toEqual({});
    });
  });
});
