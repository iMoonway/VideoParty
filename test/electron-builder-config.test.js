const packageJson = require('../package.json');
const { APP_ICON_FILE_NAME } = require('../src/app-icon');

describe('electron-builder config', () => {
  test('应该为 Windows 应用产物声明统一 ico 图标', () => {
    expect(packageJson.build.win.icon).toBe(APP_ICON_FILE_NAME);
  });

  test('不应该禁用 Windows 可执行文件资源编辑', () => {
    expect(packageJson.build.win.signAndEditExecutable).toBeUndefined();
  });

  test('应该将 ico 文件打入桌面端应用资源', () => {
    expect(packageJson.build.files).toContain(APP_ICON_FILE_NAME);
  });

  test('应该为 NSIS 安装器声明统一 ico 图标', () => {
    expect(packageJson.build.nsis.installerIcon).toBe(APP_ICON_FILE_NAME);
    expect(packageJson.build.nsis.uninstallerIcon).toBe(APP_ICON_FILE_NAME);
    expect(packageJson.build.nsis.installerHeaderIcon).toBe(APP_ICON_FILE_NAME);
  });
});
