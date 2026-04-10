# MPV 客户端通信模块接口文档

## 模块路径
`src/mpv-client.js`

## 类: MPVClient

### 构造函数

#### `new MPVClient()`
创建 MPV 客户端实例

---

### 实例方法

#### `connect(host: string, port: number|string): Promise<void>`
连接到 MPV 播放器（通过命名管道）

**参数:**
| 名称 | 类型 | 说明 |
|------|------|------|
| host | string | 主机地址（命名管道模式下忽略） |
| port | string | 命名管道路径（格式：`\\.\pipe\mpvsocket-xxx`） |

**返回:** `Promise<void>`

**异常:** 连接失败时抛出 Error

---

#### `sendCommand(command: string, args?: Array): Promise<any>`
发送 JSON IPC 命令到 MPV

**请求格式:**
```json
{
  "command": ["get_property", "media-title"],
  "request_id": 1
}
```

**响应匹配:**
- 优先使用 `request_id` 关联请求与响应
- 向后兼容 `rid`
- `error: "success"` 视为成功

**参数:**
| 名称 | 类型 | 说明 |
|------|------|------|
| command | string | MPV 命令名（如 loadfile, get_property） |
| args | Array? | 命令参数 |

**返回:** `Promise<any>` - MPV 响应数据

---

#### `loadFile(filePath: string): Promise<any>`
加载并播放指定文件

**参数:**
| 名称 | 类型 | 说明 |
|------|------|------|
| filePath | string | 媒体文件路径 |

**返回:** `Promise<any>`

---

#### `getProperty(propertyName: string): Promise<any>`
获取 MPV 属性值

**常用属性:**
- `media-title` - 当前播放的媒体标题
- `path` - 当前播放的文件路径
- `time-pos` - 当前播放位置（秒）
- `duration` - 媒体总时长（秒）
- `pause` - 是否暂停

**参数:**
| 名称 | 类型 | 说明 |
|------|------|------|
| propertyName | string | 属性名 |

**返回:** `Promise<any>` - 属性值

---

#### `getMediaTitle(): Promise<string|null>`
获取当前播放的媒体标题（便捷方法）

**返回:** `Promise<string|null>` - 媒体标题，如果获取失败返回 null

---

#### `disconnect(): void`
断开与 MPV 的连接
