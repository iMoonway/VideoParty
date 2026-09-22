# 应用配置持久化模块接口文档

## 模块路径
`src/app-config.js`

## 导出常量

### `ALLOWED_KEYS: string[]`
允许持久化的配置键：`['mpvPath', 'lastVideoDir', 'lastMpvDir']`

| 键 | 含义 |
|------|------|
| `mpvPath` | MPV 路径（目录路径，或 `mpvnet.exe` / `mpvnet.com` 文件路径） |
| `lastVideoDir` | 上次选择影视文件时所在目录 |
| `lastMpvDir` | 上次选择 MPV 路径时所在目录 |

### `DEFAULT_FILE_NAME: string`
默认配置文件名：`'config.json'`

---

## 导出函数

### `createAppConfig(options: object): object`
创建配置读写实例。

**参数:**
| 名称 | 类型 | 说明 |
|------|------|------|
| options.baseDir | string | 配置目录（必填） |
| options.fileName | string? | 配置文件名，默认 `config.json` |

**返回:** `{ filePath, getAll, get, set }`

#### `filePath: string`
配置文件绝对路径。

#### `getAll(): object`
返回全部配置。每次调用重新读盘，返回新对象。文件不存在或内容非法时返回 `{}`。

#### `get(key: string): string | undefined`
返回单个配置项。非 `ALLOWED_KEYS` 中的键直接返回 `undefined`。

#### `set(patch: object): object`
合并写入，返回写入后的完整配置。

**参数:**
| 名称 | 类型 | 说明 |
|------|------|------|
| patch | object | 要写入的键值对；仅 `ALLOWED_KEYS` 中的键生效 |

**合并规则:**
- `patch` 中出现的合法键覆盖同名旧值，未出现的键保持原值
- `patch` 中显式出现、但值不合法（非字符串或空白）的键会被清除

**取值规则:** 仅接受非空字符串；`number` / `boolean` / `null` / 数组 / 对象均视为不合法。

---

## 错误行为

| 场景 | 行为 |
|------|------|
| `baseDir` 缺失、非字符串或空白 | 抛出 `createAppConfig 需要有效的 baseDir` |
| 配置目录创建或写盘失败 | 抛出原始 fs 错误 |
| 配置文件不存在 | `getAll()` 返回 `{}` |
| 配置文件 JSON 损坏，或顶层不是对象 | `getAll()` 返回 `{}`，不抛异常 |
| 配置文件带 UTF-8 BOM | 正常解析 |
| 配置文件含 `ALLOWED_KEYS` 之外的键，或值不是非空字符串 | 该键被忽略 |

---

## 配置文件格式

UTF-8 JSON，仅含 `ALLOWED_KEYS` 中的键，值均为字符串：

```json
{
  "mpvPath": "D:\\mpv.net",
  "lastVideoDir": "D:\\movies",
  "lastMpvDir": "D:\\tools"
}
```

---

## 使用约定

- `main.js` 传入 `app.getPath('userData')` 作为 `baseDir`，配置文件位于 `<userData>/config.json`。
- 写入由主进程统一负责：选中 MPV 路径后写 `mpvPath` 与 `lastMpvDir`，选中影视文件后写 `lastVideoDir`，`launchMPV` 成功后写 `mpvPath`。
- 渲染层不写配置，仅通过 `get-config` / `save-config` 两个 IPC 通道读取。
