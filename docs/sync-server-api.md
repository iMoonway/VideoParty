# 同步服务端模块接口文档

## 模块路径
`src/sync-server.js`

## 类: SyncServer (extends EventEmitter)

### 构造函数

#### `new SyncServer(options?)`
创建同步服务端实例。

**参数:**
| 名称 | 类型 | 默认值 | 说明 |
|------|------|--------|------|
| options.port | number | 0 | 监听端口，0 表示随机分配 |
| options.hostFileHash | string\|null | null | 房主视频文件 hash（用于连接校验） |

---

### 实例方法

#### `start(callback?: Function): void`
启动 HTTP + WebSocket 服务。

**callback 参数:** 无参，在服务开始监听后调用。调用后 `this.port` 为实际监听端口。

---

#### `broadcast(data: object|string): void`
向所有已连接客户端广播消息。

---

#### `setHostFileHash(fileHash: string|null): void`
更新当前房间的房主文件 hash。传入空值将清空校验基准。

---

#### `destroy(callback?: Function): void`
关闭所有客户端连接和服务端。`this.listening` 设为 `false`。

---

### 属性

| 名称 | 类型 | 说明 |
|------|------|------|
| port | number | 实际监听端口（start 后可用） |
| hostFileHash | string\|null | 当前房主文件 hash |
| listening | boolean | 是否正在监听 |
| clientCount | number | 当前在线客户端数 |

---

### 事件

| 事件名 | 参数 | 说明 |
|--------|------|------|
| `client-joined` | (clientId: number) | 新客户端连接 |
| `client-left` | (clientId: number) | 客户端断开 |
| `message` | (clientId: number, data: object) | 收到客户端消息（非 ping） |

---

## 消息协议

### Ping/Pong

客户端发送:
```json
{ "type": "ping", "ts": 1700000000000 }
```

服务端回复（仅发送者）:
```json
{ "type": "pong", "ts": 1700000000000, "serverTs": 1700000000001 }
```

Ping 消息**不会被广播**给其他客户端。

### 文件 hash 校验

客户端发送:
```json
{ "type": "verify-file-hash", "hash": "<sha256>" }
```

服务端回复（仅发送者）:
```json
{ "type": "verify-file-hash-result", "matched": true, "reason": null }
```

不匹配时:
```json
{ "type": "verify-file-hash-result", "matched": false, "reason": "hash_mismatch" }
```

异常场景可能返回:
- `host_hash_missing`
- `invalid_client_hash`

`verify-file-hash` 请求和结果消息**不会广播**给其他客户端。

### 广播消息

非 ping 消息会自动广播给除发送者外的所有客户端，原样转发。

### 同步消息格式（由 main.js 使用）

```json
{ "type": "sync", "timePos": 42.5, "paused": false, "duration": 3600, "ts": 1700000000000 }
```
