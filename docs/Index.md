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
- `docs/file-dialog-api.md`
  - 负责文件和 MPV 路径选择框配置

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

### 测试与追踪文档

- `docs/test-cases.md`
  - 全量测试分组、用例编号与结果
- `Plan.md`
  - 阶段目标、完成情况与后续计划

## 模块说明（简版）

- `main.js`
  - 应用编排中心，管理 MPV 生命周期、同步模式和 IPC
- `preload.js`
  - 暴露 `electronAPI`，隔离渲染层与 Node 能力
- `renderer.js`
  - 管理按钮交互、状态展示、轮询播放信息
- `src/mpv-launcher.js`
  - 处理 MPV 可执行文件选择、启动参数、进程关闭
- `src/mpv-client.js`
  - 对 MPV JSON IPC 的连接、请求响应匹配、异常兜底
- `src/playback-status.js`
  - 统一播放状态格式，减少 UI 层判断分支
- `src/sync-server.js` / `src/sync-client.js`
  - 局域网同步通信核心
- `src/lan-discovery.js`
  - 设备发现能力，供后续“自动发现房间”接入
- `src/file-hash.js`
  - 本地文件 hash 计算，供局域网连接握手校验
- `src/host-sync-status.js`
  - 将房主状态回传逻辑与“过期 SyncServer 事件忽略”规则封装为独立模块

## 模块关系

### 分层关系

- 渲染层：`renderer.js`
- 桥接层：`preload.js`
- 主进程编排层：`main.js`
- 领域模块层：`src/*.js`

### 调用关系

- `renderer.js` 仅调用 `window.electronAPI.*`
- `preload.js` 将渲染层请求转成 IPC (`ipcRenderer.invoke`)
- `main.js` 接收 IPC 后调用各业务模块：
  - 播放链路：`mpv-launcher` -> `mpv-client` -> `playback-status`
  - 房主链路：`sync-server` + `host-sync-status` + `mpv-client`（广播 timePos/paused/duration）
  - 观众链路：`sync-client` -> `mpv-client`（应用 seek/pause）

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
