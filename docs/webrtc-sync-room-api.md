# WebRTC 房间客户端 API

本文档描述桌面端 `WebRTC` 远端同步房间客户端接口，以及它与 `preload.js`、渲染层和 MPV IPC 的协作方式。

## 目标

- 通过本地运行的信令 Worker 创建 / 加入远端房间
- 在房主与观众之间建立 `videoparty-sync` DataChannel
- 在开始同步前通过视频文件 hash 校验双方是否播放同一文件
- 复用现有 MPV 启动与状态轮询能力，尽量少改 UI 结构

## 模块

### `src/webrtc-sync-room.js`

职责：

- 规范化信令服务器地址
- 调用 Worker `POST /api/rooms` 与 `POST /api/rooms/:roomId/join`
- 建立 `GET /ws/rooms/:roomId?token=...` WebSocket 信令连接
- 驱动 `offer` / `answer` / `ice-candidate` 协商
- 创建 `videoparty-sync` DataChannel
- 处理文件 hash 校验与 `sync` 消息收发
- 在 host / audience 信令短暂断开时复用原 `hostToken` / `peerToken` 自动重连，并重新协商 `PeerConnection`

导出：

- `normalizeSignalServerUrl(input)`
  - 输入：`127.0.0.1:8787`、`http://127.0.0.1:8787`、`https://example.com`
  - 输出：标准化后的 `http/https` 地址
  - 错误：空地址、非法 URL、非 `http/https` 协议
- `createWebRTCSyncRoom(options)`
  - `options.fetchImpl`
    - 可选，自定义 `fetch`，测试时用于注入 mock
  - `options.webSocketFactory`
    - 可选，自定义 WebSocket 工厂
  - `options.peerConnectionFactory`
    - 可选，自定义 `RTCPeerConnection` 工厂
  - `options.onEvent(event)`
    - 可选，接收房间状态、同步消息和错误事件

房间实例方法：

- `host({ serverUrl, localFileHash, password, apiToken, roomId })`
  - 可选 `roomId`：房主自定义房间号；未传时由信令服务生成默认值
  - 可选 `password`：房间密码；空字符串视为无密码
  - 可选 `apiToken`：信令服务 Bearer token；空字符串视为不携带
  - 创建房间并连接 host 信令
  - 成功返回：`{ roomId, role: "host", stunServers }`
- `join({ serverUrl, roomId, localFileHash, password, apiToken })`
  - 加入房间并等待 DataChannel 建立、hash 校验通过
  - 可选 `password`：房间密码；空字符串视为无密码
  - 可选 `apiToken`：信令服务 Bearer token；空字符串视为不携带
  - 成功返回：`{ roomId, role: "audience", peerId, stunServers }`
  - 失败时若 hash 不一致，抛出：`影片文件不一致，无法加入房间`
- `broadcastSync(message)`
  - 仅 host 可调用
  - 只广播给已通过 hash 校验且当前 `DataChannel` 为 `open` 的观众
- `close()`
  - 关闭当前房间连接并清理 `WebSocket` / `RTCPeerConnection`
  - 当当前角色为 host 且信令连接仍在线时，会先发送 `close-room`，显式通知 Worker 关闭房间，避免旧房间残留在 `grace` 状态

## 自动重连

- host 与 audience 在已完成建连后，如果只是信令 `WebSocket` 意外断开，不会立即触发 `room-closed`
- 客户端会在后台复用原 `hostToken` / `peerToken` 重连信令通道
- audience 重连后会继续使用原 `peerId`，因此不会额外占用房间 audience 配额
- host 重连成功后，会基于 Worker 返回的当前在线 peer 列表重新发起 `offer`
- audience 在收到新的 `offer` 时会丢弃旧的 `PeerConnection` 并重新协商，避免沿用失效连接
- 只有收到 Worker 的 `room-closing`，或 host 在重连窗口内始终无法恢复时，才会真正发出 `room-closed`
- audience 在重连窗口内始终无法恢复时，会发出 `reconnect-failed`，提示当前客户端可重新加入房间，但不表示房间一定已被关闭

## DataChannel 协议

通道名：`videoparty-sync`

### audience -> host

- `verify-file-hash-request`

```json
{
  "type": "verify-file-hash-request",
  "fileHash": "<sha256>"
}
```

### host -> audience

- `verify-file-hash-result`

```json
{
  "type": "verify-file-hash-result",
  "matched": true
}
```

### host -> audience

- `sync`

```json
{
  "type": "sync",
  "timePos": 123.4,
  "paused": false,
  "duration": 3600,
  "ts": 1714543200000
}
```

说明：

- `ts` 为房主发送该条同步消息时的毫秒时间戳
- 观众端收到消息后，会在主进程中使用 `ts` 对 `timePos` 做一次简单的传播延迟补偿
- 若补偿后的目标进度与本地进度差距小于默认阈值 `0.5s`，则跳过本次 `seek`，只同步暂停状态

## `preload.js` 暴露接口

`preload.js` 在隔离上下文中持有 `WebRTC` 房间实例，并向渲染层暴露：

- `electronAPI.hostWebRTCRoom(serverUrl, localFileHash, roomId, password, apiToken)`
- `electronAPI.joinWebRTCRoom(serverUrl, roomId, localFileHash, password, apiToken)`
- `electronAPI.sendWebRTCSync(syncState)`
- `electronAPI.closeWebRTCRoom()`
- `electronAPI.onWebRTCEvent(callback)`

事件类型：

- `status`
  - host：`{ role: "host", mode: "webrtc", roomId, clients }`
  - audience：`{ role: "client", mode: "webrtc", roomId }`
- `sync-message`
  - 观众收到来自 host 的 `sync` 数据
- `room-closed`
  - 重连窗口耗尽、host 显式关闭房间或 Worker 主动关闭房间
- `reconnect-failed`
  - audience 在重连窗口内始终无法恢复信令连接，需要用户重新加入房间
- `error`
  - 信令或协商过程中的错误

## 渲染层协作

- host 流程：
  1. 计算本地视频 hash
  2. 启动 MPV
  3. 调用 `hostWebRTCRoom()` 创建房间，并按需携带房间密码 / API token
  4. 轮询 `getPlaybackStatus()`，通过 `sendWebRTCSync()` 广播进度
- audience 流程：
  1. 计算本地视频 hash
  2. 调用 `joinWebRTCRoom()`，并按需携带房间密码 / API token，等待 hash 校验通过
  3. 启动 MPV
  4. 收到 `sync-message` 后通过 `applyPlaybackSync()` 应用进度与暂停状态；主进程会基于 `ts` 计算目标进度，并在漂移小于 `0.5s` 时跳过 `seek`
  5. 若收到 `room-closed` 或 `reconnect-failed`，渲染层会对本地 MPV 执行一次暂停，再恢复按钮状态；其中 `reconnect-failed` 仅表示当前观众需要重新加入，不等同于房间已关闭

## 当前约束

- 当前仍使用 `STUN-only` 策略，不下发 `TURN`
- `stunServers` 为 Worker 下发的服务器数组（默誤 4 台）；客户端只使用下发值，不在本地追加内置服务器
- 当前未实现 Worker 显式销毁房间接口，关闭 host 后由连接关闭与生命周期规则回收
- 当前 `WebRTC` 房间在 UI 中支持可选房间密码和可选 `API token`，留空即按无密码 / 无鉴权访问
