# VideoParty 文档索引

本文档用于快速定位各模块接口文档，并说明模块职责与模块间关系。

## 文档目录

### 核心模块 API

- `docs/mpv-launcher-api.md`
  - 负责启动 MPV、构建启动参数、终止进程
- `docs/mpv-client-api.md`
  - 负责通过 MPV JSON IPC 下发命令并读取属性
- `docs/playback-status-api.md`
  - 负责将播放器属性整理为可直接展示的状态
- `docs/playback-sync-api.md`
  - 负责观众端收到同步消息后的时间戳补偿与漂移阈值判定
- `docs/file-dialog-api.md`
  - 负责文件和 MPV 路径选择框配置，含 `defaultPath` 透传与「上次目录」推导
- `docs/app-config-api.md`
  - 负责应用配置（MPV 路径、上次目录）在 `userData/config.json` 下的持久化与读写接口
- `docs/app-icon-api.md`
  - 负责 Windows 运行时窗口图标与图标路径测试约束
- `docs/window-chrome-api.md`
  - 负责窗口菜单栏隐藏与 Windows 标题栏覆盖层配置

### 局域网同步 API

- `docs/sync-server-api.md`
  - 房主侧同步服务（WebSocket 广播）
- `docs/sync-client-api.md`
  - 观众侧同步客户端（接收并上报事件）
- `docs/lan-discovery-api.md`
  - 局域网设备发现（UDP 广播/监听，当前为独立模块，尚未接入 UI 自动发现房间流程）
- `docs/file-hash-api.md`
  - 视频文件 SHA-256 计算与连接前一致性校验
- `docs/host-sync-status-api.md`
  - 房主状态回传与过期房间事件防护

### WebRTC 远端同步 API

- `docs/webrtc-local-test-api.md`
  - 主项目内的 `STUN-only` 配置与本地 WebRTC 测试客户端接口
- `docs/webrtc-sync-room-api.md`
  - 桌面端 WebRTC 房间客户端，负责 Worker 房间创建/加入、信令、hash 校验与 DataChannel 同步
- `docs/webrtc-signal-worker-api.md`
  - Cloudflare Worker + Durable Object 信令服务，负责房间创建、加入、鉴权、房间列表/删除、TTL、WebSocket hibernation 与人数限制

### 测试与追踪文档

- `docs/test-cases.md`
  - 全量测试分组、用例编号与结果
- `docs/release-and-deploy.md`
  - Windows 打包、Worker 部署、Dashboard token 配置与自定义域名绑定说明
- `Plan.md`
  - 阶段目标、完成情况与后续计划

## 模块说明（简版）

- `main.js`
  - 应用编排中心，管理 MPV 生命周期、同步模式和 IPC
- `preload.js`
  - 暴露 `electronAPI`，隔离渲染层与 Node 能力
- `renderer.js`
  - 管理按钮交互、状态展示、轮询播放信息，以及 WebRTC 的信令地址 / token / 房间号 / 密码输入
- `src/mpv-launcher.js`
  - 处理 MPV 可执行文件选择、启动参数、进程关闭
- `src/mpv-client.js`
  - 对 MPV JSON IPC 的连接、请求响应匹配、异常兜底
- `src/playback-status.js`
  - 统一播放状态格式，减少 UI 层判断分支
- `src/playback-sync.js`
  - 统一观众端 `sync` 消息的目标进度计算与漂移阈值判定
- `src/sync-server.js` / `src/sync-client.js`
  - 局域网同步通信核心
- `src/lan-discovery.js`
  - 设备发现能力，供后续“自动发现房间”接入
- `src/file-hash.js`
  - 本地文件 hash 计算，供局域网连接握手校验
- `src/host-sync-status.js`
  - 将房主状态回传逻辑与“过期 SyncServer 事件忽略”规则封装为独立模块
- `src/app-config.js`
  - 应用配置持久化（键白名单、原子写、损坏回退），由 `main.js` 注入 `app.getPath('userData')`，不依赖 Electron
- `worker/src/index.js` / `worker/src/*.js`
  - 远端 `WebRTC` 信令子项目，使用 Cloudflare Worker + Durable Object 提供房间、token、WebSocket hibernation、房间注册表与生命周期管理
- `src/webrtc-ice-config.js` / `src/webrtc-test-client.js`
  - 主项目内的 `STUN-only` WebRTC 最小测试基础设施，供后续 Electron 接入前先验证握手与消息收发
- `src/webrtc-sync-room.js`
  - 桌面端 WebRTC 房间客户端，管理 Worker HTTP/WS 信令、PeerConnection、DataChannel 与文件 hash 校验

## 模块关系

### 分层关系

- 渲染层：`renderer.js`
- 桥接层：`preload.js`
- 主进程编排层：`main.js`
- 领域模块层：`src/*.js`

### 调用关系

- `renderer.js` 仅调用 `window.electronAPI.*`
- `preload.js` 将渲染层请求转成 IPC (`ipcRenderer.invoke`)，并持有 WebRTC 房间实例
- `main.js` 接收 IPC 后调用各业务模块：
  - 播放链路：`mpv-launcher` -> `mpv-client` -> `playback-status`
  - 房主链路：`sync-server` + `host-sync-status` + `mpv-client`（广播 timePos/paused/duration）
  - 观众链路：`sync-client` -> `mpv-client`（应用 seek/pause）
  - WebRTC 链路：`renderer.js` -> `preload.js` -> `webrtc-sync-room` + `main.js`（播放状态轮询 / 应用同步）
  - WebRTC+LAN 链路：`renderer.js` -> `preload.js` -> `main.js`（`start-lan-sync` 启动局域网 SyncServer，复用 `startSyncBroadcast` 广播）

### 时序概览

### 房主开启房间

1. `renderer.js` 触发 `host-room`
2. `main.js` 启动 MPV 并连接 IPC
3. `main.js` 启动 `SyncServer`
4. 周期读取 MPV 状态并广播 `sync` 消息

### 观众加入房间

1. `renderer.js` 触发 `join-room`
2. `main.js` 启动本地 MPV
3. `SyncClient` 连接房主服务
4. 收到 `sync` 消息后通过 `mpv-client` 应用进度/暂停状态

### 房间关闭

1. `renderer.js` 触发 `close-room`
2. `main.js` 停止同步连接并关闭 MPV
3. 状态回传渲染层，按钮与通知区恢复初始态

### WebRTC 远端房间

1. `renderer.js` 在 WebRTC 模式下采集信令服务器地址、API token、房间号和房间密码，并调用 `window.electronAPI.*`
2. `preload.js` 使用 `src/webrtc-sync-room.js` 调用 Worker `POST /api/rooms` 或 `POST /api/rooms/:roomId/join`
3. Worker 校验入口 Bearer token 后路由到对应 `RoomDurableObject`
4. DO 签发 `hostToken` / `peerToken`，并返回 STUN 配置
5. 客户端通过 `GET /ws/rooms/:roomId?token=...` 建立 WebSocket 信令连接，转发 `offer` / `answer` / `ice-candidate`
6. host 与 audience 建立 `videoparty-sync` DataChannel，先完成文件 hash 校验，再同步播放进度
