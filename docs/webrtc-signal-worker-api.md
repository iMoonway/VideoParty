# WebRTC 信令 Worker API

本文档描述 `worker/` 子项目中的 Cloudflare Worker + Durable Object 信令服务接口、状态规则与本地开发方式。

## 目标

- 为远端 `WebRTC` 模式提供房间创建、加入与信令转发能力
- 默认使用 `STUN-only` 策略，不下发 `TURN`
- 通过 `Worker` 做入口鉴权，通过 `Durable Object` 维护单房间状态

## 项目结构

- `worker/src/index.js`
  - Worker 入口、`RoomDurableObject` 与 `RoomRegistryDurableObject` 实现
- `worker/src/worker-app.js`
  - HTTP 路由、Bearer 鉴权、WebSocket 路由转发与房间管理 API
- `worker/src/room-service.js`
  - 房间记录、密码哈希、token 与 audience 配额管理
- `worker/src/room-registry.js`
  - 房间注册表快照格式与存储 key 规则
- `worker/src/room-signaling.js`
  - `offer` / `answer` / `ice-candidate` 消息转发规则，以及 hibernation 恢复后的内存态重建
- `worker/src/room-lifecycle.js`
  - 房间状态机、TTL 与过期判断
- `worker/src/stun-config.js`
  - 默认 `STUN` 服务器列表与配置规范化

## HTTP 接口

### `POST /api/rooms`

创建房间。

请求头：

- `Authorization: Bearer <VIDEO_PARTY_API_TOKEN>`
  - 仅当 Worker 环境变量配置了 `VIDEO_PARTY_API_TOKEN` 时必填
- `Content-Type: application/json`

请求体：

```json
{
  "roomId": "my-room",
  "password": "secret-pass",
  "stunServers": [
    { "host": "stun.miwifi.com", "port": 3478 }
  ]
}
```

返回体：

```json
{
  "success": true,
  "roomId": "be1a336bfda6",
  "hostToken": "6067e46d911d4388ab5f6636c84c95ff",
  "stunServers": [
    { "host": "stun.miwifi.com", "port": 3478 },
    { "host": "stun.chat.bilibili.com", "port": 3478 },
    { "host": "stun.cloudflare.com", "port": 3478 },
    { "host": "stun.l.google.com", "port": 19302 }
  ]
}
```

说明：

- `password` 用于房间加入校验，不会以明文形式持久化
- `password` 可留空；留空时代表无密码房间
- `roomId` 可选；传入非空字符串时优先使用该值作为房间号，否则由 Worker 生成 12 位默认房间号
- `roomId` 在 join / WebSocket URL 中会按 URL 编码传输，Worker 侧会先解码再定位目标房间
- `hostToken` 仅发给房主，用于后续 WebSocket 建连
- `stunServers` 为数组；未传或全部条目非法时使用内置默认列表，默认 4 台：`stun.miwifi.com:3478`、`stun.chat.bilibili.com:3478`、`stun.cloudflare.com:3478`、`stun.l.google.com:19302`

### `POST /api/rooms/:roomId/join`

加入房间。

请求头：

- `Authorization: Bearer <VIDEO_PARTY_API_TOKEN>`
  - 仅当 Worker 环境变量配置了 `VIDEO_PARTY_API_TOKEN` 时必填
- `Content-Type: application/json`

请求体：

```json
{
  "password": "secret-pass"
}
```

成功返回：

```json
{
  "success": true,
  "roomId": "be1a336bfda6",
  "role": "audience",
  "peerId": "a16b8bc9394a",
  "peerToken": "54ede52da42042e291fe128043d23301",
  "stunServers": [
    { "host": "stun.miwifi.com", "port": 3478 },
    { "host": "stun.chat.bilibili.com", "port": 3478 },
    { "host": "stun.cloudflare.com", "port": 3478 },
    { "host": "stun.l.google.com", "port": 19302 }
  ]
}
```

失败返回：

- `403`: `Invalid room password`
- `404`: `Room not found`
- `409`: `Room audience capacity reached`

说明：

- 每个房间固定限制为 `1 host + 16 audience`
- `peerToken` 用于 audience 后续 WebSocket 建连与断线重连
- 旧 token 的重连不受 audience 容量上限影响
- `password` 可留空；留空时代表按无密码房间访问

### `GET /api/rooms`

列出当前注册表中仍存在的房间快照。

请求头：

- `Authorization: Bearer <VIDEO_PARTY_API_TOKEN>`
  - 当 Worker 配置了 `VIDEO_PARTY_API_TOKEN` 时必填

成功返回：

```json
{
  "success": true,
  "rooms": [
    {
      "roomId": "be1a336bfda6",
      "createdAt": 1714543200000,
      "status": "active",
      "activatedAt": 1714543210000,
      "hostConnectedAt": 1714543210000,
      "hostDisconnectedAt": null,
      "lastActivityAt": 1714543260000,
      "expiresAt": 1714557600000,
      "closedAt": null,
      "stunServers": [
        { "host": "stun.miwifi.com", "port": 3478 },
        { "host": "stun.chat.bilibili.com", "port": 3478 },
        { "host": "stun.cloudflare.com", "port": 3478 },
        { "host": "stun.l.google.com", "port": 19302 }
      ],
      "maxAudience": 8,
      "audienceCount": 2,
      "connectedAudienceCount": 1,
      "hostOnline": true
    }
  ]
}
```

说明：

- 返回的是房间快照，不包含 `hostToken`、`peerToken`、`passwordHash` 等敏感字段
- `audienceCount` 为已签发 audience 会话总数
- `connectedAudienceCount` 为当前在线 audience 数量
- 该接口仅用于房间管理/运维视角，不参与客户端正常 join 流程

### `DELETE /api/rooms/:roomId`

显式删除指定房间。

请求头：

- `Authorization: Bearer <VIDEO_PARTY_API_TOKEN>`
  - 当 Worker 配置了 `VIDEO_PARTY_API_TOKEN` 时必填

成功返回：

```json
{
  "success": true,
  "roomId": "be1a336bfda6",
  "deleted": true
}
```

失败返回：

- `404`: `Room not found`

说明：

- 删除时会向在线连接广播 `room-closing`
- 删除后会同时清理单房间存储与全局房间注册表条目

### `GET /ws/rooms/:roomId?token=...`

建立房间级 WebSocket 信令连接。

要求：

- 请求必须是 `Upgrade: websocket`
- `token` 必填
- `token` 必须等于 `hostToken` 或某个已签发的 `peerToken`

说明：

- WebSocket 连接阶段不再要求全局 `API token`
- 全局入口鉴权只放在房间创建 / 加入接口上

## WebSocket Hibernation

- `RoomDurableObject` 现在通过 `ctx.acceptWebSocket(server)` 接入信令连接，而不是普通 `server.accept()`
- 连接附件中会保存 `role` 与 `peerId`，便于对象在被唤醒后重建路由表
- 当房间空闲时，Cloudflare 可以让该 DO 进入 hibernation，从而避免因常驻信令连接持续累计高额 duration
- hibernation 恢复后不会重放 `welcome` / `peer-joined`，仅重建内存中的 host/audience 映射，后续消息继续按原 token 和 peerId 路由

## 信令消息

### Worker -> 客户端

- `welcome`
  - host 首次连接：`{ type, role: "host", peerId: "host", peers: [] }`
  - host 重连：额外带 `resumed: true`
  - audience 连接：`{ type, role: "audience", peerId }`
- `peer-joined`
  - 新 audience 首次接入时发给 host
- `peer-offline`
  - audience 断开时发给 host
- `peer-online`
  - audience 使用原 token 重连时发给 host
- `offer`
  - host -> audience 转发后下发
- `answer`
  - audience -> host 转发后下发
- `ice-candidate`
  - 按 source/target 方向转发
- `error`
  - 消息类型非法、目标 peer 不存在等错误
- `room-closing`
  - 房间过期关闭前广播给在线连接

### 客户端 -> Worker

- host 可发送：
  - `offer`
  - `ice-candidate`
  - `close-room`
- audience 可发送：
  - `answer`
  - `ice-candidate`

说明：

- `close-room` 由 host 主动发起，用于在桌面端房主异常关闭 MPV 或手动结束房间时，立即广播 `room-closing` 并销毁房间，避免旧房间停留在 `grace` 状态导致观众重新加入时卡在后续校验等待

## 房间状态机

房间生命周期由 `worker/src/room-lifecycle.js` 管理。

- `pending`
  - 房间已创建，但 host 尚未完成 WebSocket 接入
  - TTL: `10 分钟`
- `active`
  - host 已连接，房间正常工作
  - 最大寿命: `4 小时`
- `grace`
  - host 掉线后的重连宽限期
  - TTL: `5 分钟`
- `closed`
  - 房间被显式关闭或超时回收

`Durable Object` 通过 `ctx.storage.setAlarm()` 注册下一次过期检查，超时后会：

- 向在线连接发送 `room-closing`
- 主动关闭 socket
- 清空房间存储
- 删除对应房间注册表条目

## 重连与唯一性规则

- 每个房间只有一个 host 身份，由 `hostToken` 唯一标识
- 同一 `hostToken` 的新连接会替换旧 host socket
- audience 使用原 `peerToken` 重连时，保留原 `peerId`
- 重连只恢复身份和房间上下文，不恢复旧的 `offer/answer` 协商状态
- 客户端重连后，应重新发起 `offer/answer/ice-candidate` 流程
- 若 DO 在无事件期间进入 hibernation，现有在线 socket 不会因此断开；有新消息到达时，DO 会被唤醒并根据附件恢复 peer 路由

## 本地开发

先复制配置模板：

- 将 `worker/wrangler.example.jsonc` 复制为 `worker/wrangler.jsonc`
- `worker/wrangler.jsonc` 仅用于本地开发 / 个人部署，不提交到仓库
- 如果你在 Cloudflare Dashboard 中管理自定义域名，就不要在 `worker/wrangler.jsonc` 里再写 `routes`

在 `worker/` 目录下：

```bash
npm run dev
```

本地测试：

```bash
npm test
```

如果需要启用入口鉴权：

```bash
npx wrangler secret put VIDEO_PARTY_API_TOKEN
```

本地默认地址：

- `http://127.0.0.1:8787`
- `ws://127.0.0.1:8787`
