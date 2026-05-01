# 同步客户端模块接口文档

## 模块路径
`src/sync-client.js`

## 类: SyncClient (extends EventEmitter)

### 构造函数

#### `new SyncClient()`
创建同步客户端实例。

---

### 实例方法

#### `connect(host: string, port: number, callback?: Function): boolean`
连接到同步服务端。

**返回:** `true` 表示开始连接，`false` 表示已连接。

**callback:** 连接成功后调用。

---

#### `send(data: object|string): boolean`
发送消息到服务端。

**返回:** `true` 表示发送成功，`false` 表示未连接。

---

#### `ping(): void`
发送 ping 消息，用于测量延迟。

---

#### `verifyFileHash(fileHash: string, timeoutMs?: number): Promise<object>`
向房主发起文件 hash 校验。

**参数:**
| 名称 | 类型 | 默认值 | 说明 |
|------|------|--------|------|
| fileHash | string | - | 本地视频 `SHA-256` 值 |
| timeoutMs | number | 3000 | 等待校验响应超时时间 |

**返回示例:**
```json
{ "type": "verify-file-hash-result", "matched": true, "reason": null }
```

**拒绝场景:**
- 未连接：`未连接到同步服务端`
- 参数无效：`文件 hash 无效`
- 超时：`文件 hash 校验超时`

---

#### `disconnect(): void`
断开与服务端的连接。

---

### 属性

| 名称 | 类型 | 说明 |
|------|------|------|
| connected | boolean | 是否已连接 |

---

### 事件

| 事件名 | 参数 | 说明 |
|--------|------|------|
| `message` | (data: object) | 收到服务端消息 |
| `pong` | (latency: number) | 收到 pong 回复，参数为往返延迟（ms） |
| `disconnected` | 无 | 连接断开 |
