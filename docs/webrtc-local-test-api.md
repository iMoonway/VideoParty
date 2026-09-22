# WebRTC 本地测试客户端 API

本文档描述主项目内用于远端同步前置开发的本地 `WebRTC` 测试模块。

## 目标

- 在不接入 Electron 主流程前，先用纯模块方式验证 `STUN-only` 配置与最小 `offer/answer` 握手
- 为后续接入 Cloudflare Worker 信令服务提供稳定的客户端抽象

## 模块列表

### `src/webrtc-ice-config.js`

职责：

- 提供默认 `Cloudflare STUN` 配置
- 规范化用户输入的 `STUN` 地址与端口
- 生成只包含 `STUN` 的 `iceServers`

导出：

- `DEFAULT_STUN_HOST`
  - 默认值：`stun.cloudflare.com`
- `DEFAULT_STUN_PORT`
  - 默认值：`3478`
- `normalizeStunServerInput(input)`
  - 输入：`undefined`、`{ host, port }` 或 `stun:` 字符串
  - 输出：`{ host, port }`
  - 错误：非法 host / port 会抛出异常
- `buildWebRTCIceServers(stunServers)`
  - 输入：`undefined`、单个 `{ host, port }` / `stun:` 字符串，或它们的数组
  - 输出：`[{ urls: ['stun:host:port'] }]`，按 URL 去重，非法条目跳过
  - 不追加内置服务器：`STUN` 配置唯一来源是 Worker 下发值

约束：

- 当前不生成 `TURN` 配置
- 默认仅支持 `STUN-only` 路径

### `src/webrtc-test-client.js`

职责：

- 创建最小本地 `RTCPeerConnection` 测试客户端
- 建立 `videoparty-sync` DataChannel
- 在不依赖真实信令服务的前提下完成最小 `offer/answer` 与 candidate 交换

导出：

- `createWebRTCTestClient(options)`
  - `options.peerConnectionFactory`
    - 必填，负责创建测试用 `RTCPeerConnection`
  - `options.stunServer`
    - 可选，自定义 `STUN` 配置
  - `options.onMessage`
    - 可选，接收对端发送的 JSON 消息
- `connectWebRTCTestClients(offererClient, answererClient)`
  - 负责执行最小 `offer/answer` 与 ICE candidate 交换
  - 返回 `{ offer, answer }`

客户端实例能力：

- `peerConnection`
- `channel`
- `sendSyncMessage(message)`
  - 发送 JSON 序列化后的同步消息
- `close()`
  - 关闭底层 `peerConnection`

## 当前覆盖范围

- 默认 Cloudflare STUN
- 自定义 STUN host / port
- `videoparty-sync` DataChannel 建立
- 本地双端 `offer/answer` 握手
- 本地 JSON 同步消息收发

## 当前未覆盖范围

- 真实浏览器 / Electron `RTCPeerConnection` 接入
- 与 Cloudflare Worker 信令服务的正式联调
- candidate 类型统计与 `relay` 拒绝策略的运行时校验
