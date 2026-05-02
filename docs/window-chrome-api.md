# 窗口外观模块接口文档

## 模块路径
`src/window-chrome.js`

## 作用

- 统一管理 Electron 窗口菜单栏隐藏策略
- 为 Windows 提供与应用视觉一致的标题栏覆盖层配置

## 导出常量

- `WINDOWS_TITLE_BAR_COLOR`
  - Windows 标题栏背景色
- `WINDOWS_TITLE_BAR_SYMBOL_COLOR`
  - Windows 标题栏按钮符号色
- `WINDOWS_TITLE_BAR_HEIGHT`
  - Windows 标题栏覆盖层高度

## 导出函数

### `buildBrowserWindowChromeOptions(platform?: string): object`
返回 `BrowserWindow` 的窗口外观配置。

**参数:**
| 名称 | 类型 | 说明 |
|------|------|------|
| platform | string | 可选，平台名，默认使用 `process.platform` |

**返回:**
- 所有平台：`autoHideMenuBar`、`backgroundColor`
- Windows 额外返回：`titleBarStyle='hidden'` 与 `titleBarOverlay`

---

### `applyWindowChrome(browserWindow: BrowserWindow): void`
对已创建的窗口实例移除默认菜单，并隐藏菜单栏。

**参数:**
| 名称 | 类型 | 说明 |
|------|------|------|
| browserWindow | BrowserWindow | Electron 窗口实例 |

## 使用位置

- `main.js`
  - 创建主窗口时注入窗口外观配置，并在实例创建后移除默认菜单栏
- `test/window-chrome.test.js`
  - 校验 Windows 标题栏配置与菜单栏移除行为
