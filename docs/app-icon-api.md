# 应用图标模块接口文档

## 模块路径
`src/app-icon.js`

## 作用

- 统一维护 Windows 运行时窗口图标路径
- 让测试能够校验仓库中的 `VideoParty.ico` 是否被正确接入

## 导出函数

### `getAppIconPath(baseDir?: string): string`
返回应用 `ico` 图标的绝对路径。

**参数:**
| 名称 | 类型 | 说明 |
|------|------|------|
| baseDir | string | 可选，项目根目录，默认使用仓库根目录 |

**返回:**
- `string`：`VideoParty.ico` 的绝对路径

---

### `buildBrowserWindowIconOptions(platform?: string, baseDir?: string): object`
根据平台构建 `BrowserWindow` 图标配置。

**参数:**
| 名称 | 类型 | 说明 |
|------|------|------|
| platform | string | 可选，平台名，默认使用 `process.platform` |
| baseDir | string | 可选，项目根目录，默认使用仓库根目录 |

**返回:**
- Windows: `{ icon: string }`
- 其他平台: `{}`

## 使用位置

- `main.js`
  - 创建主窗口时注入 Windows 图标配置
- `test/app-icon.test.js`
  - 校验图标路径与平台分支行为
- `test/electron-builder-config.test.js`
  - 校验打包配置是否指向同一个 `VideoParty.ico`

## 打包约束

- `package.json -> build.win` 不能把 `signAndEditExecutable` 设为 `false`
- 否则 `electron-builder` 不会修改 Windows `.exe` 资源，`Portable` 与主程序可执行文件会退回 Electron 默认图标
