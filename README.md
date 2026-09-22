# VideoParty

<p align="center">
  <img src="VideoParty.ico" alt="VideoParty Logo" width="128">
</p>

<p align="center">
  <strong>多人同步观影控制台</strong><br>
  基于 Electron + MPV，支持局域网与 WebRTC 远端同步播放
</p>

---

> [!CAUTION]
> 本项目为 **Vibe Coding** 作品，代码可能存在不严谨之处，请见谅。

> [!WARNING]
> 当前仅适配 **Windows** 平台。

## 安装

### 1. 下载 VideoParty

前往 [GitHub Releases](https://github.com/iMoonway/VideoParty/releases) 下载最新版本：

| 安装包 | 说明 |
|--------|------|
| `VideoParty-Setup-*.exe` | NSIS 安装程序，带开始菜单快捷方式 |
| `VideoParty-Portable-*.exe` | 绿色免安装版，解压即用 |

### 2. 安装 mpv.net

VideoParty **不内置** mpv.net，需自行下载安装：

1. 前往 [mpv.net GitHub Releases](https://github.com/mpvnet-player/mpv.net/releases) 下载最新稳定版
2. 解压到本地目录（如 `C:\Program Files\mpv.net`）
3. 确保目录下包含 `mpvnet.exe` 或 `mpvnet.com`

## 使用指南

### 基础播放

1. 点击 **浏览...** 选择 MPV 目录（需包含 `mpvnet.exe` 或 `mpvnet.com`）
2. （可选）选择影视文件路径
3. 点击 **连接并播放** 启动 MPV

### 局域网同步观影

<p align="center">
  <img src="./img/lan.png" alt="LAN Mode" width="640">
</p>

**房主：**

1. 切换到 **局域网连接** 模式
2. 选择影视文件（必须，用于 hash 校验）
3. 点击 **开启房间并播放**
4. 将显示的 IP:端口告知观众

**观众：**

1. 切换到 **局域网连接** 模式
2. 选择与房主相同的影视文件
3. 在连接 IP 地址栏输入房主地址（如 `192.168.1.100:9876`）
4. 点击 **连接并播放**

### 关于影片文件

VideoParty 要求**房主和观众持有同一份影片文件**，不支持在线链接播放。

> 如果你需要使用网页链接同步观看，推荐浏览器插件 [VideoTogether](https://videotogether.github.io/)：
> 1. Chrome / Edge 用户访问 [Chrome 应用商店](https://chromewebstore.google.com/) 搜索安装 VideoTogether
> 2. 任意一方打开视频页面，点击插件图标创建房间
> 3. 其他人在同一视频页面输入房间号即可加入同步

### WebRTC 远端同步观影

<p align="center">
  <img src="./img/WebRTC.png" alt="WebRTC Mode" width="640">
</p>

**房主：**

1. 切换到 **WebRTC 连接** 模式
2. 填写信令服务器地址（必填）、房间号、鉴权 Token、房间密码（可选）
3. 开启 **启用局域网同步监听** 开关可同时向局域网广播
4. 点击 **开启房间并播放**
5. 将房间号告知观众

**观众：**

1. 切换到 **WebRTC 连接** 模式
2. 填写与房主相同的信令服务器地址和房间号
3. 如有密码或 Token 一并填写
4. 点击 **连接并播放**

## WebRTC 信令服务部署

WebRTC 远端同步需要部署 Cloudflare Worker 作为信令服务。

### 方式一：通过 Release 部署包

1. 在 [GitHub Releases](https://github.com/iMoonway/VideoParty/releases) 下载 `worker.zip`
2. 解压，并把示例配置改成 wrangler 实际读取的文件名：

```bash
cp wrangler.example.jsonc wrangler.jsonc
```

3. 然后在目录内执行：

```bash
npm install
npx wrangler deploy
```

### 方式二：通过源码部署

```bash
cd worker
npm install
cp wrangler.example.jsonc wrangler.jsonc
npx wrangler deploy
```

部署完成后，在 [Cloudflare Dashboard](https://dash.cloudflare.com/) 设置环境变量 `VIDEO_PARTY_API_TOKEN` 作为鉴权密钥。

## WebRTC 局域网兼容说明

WebRTC 模式下，房主默认开启**局域网同步监听**（可在 UI 中关闭）。当 WebRTC 的 P2P 直接打洞失败时，同一局域网内的观众可通过 WebSocket 直连房主继续同步，不依赖远端信令。

> VideoParty **仅使用 STUN 协议**建立 P2P 连接，**不支持 TURN 中转转发**。如果房主与观众不在同一局域网且无法直接打洞，推荐使用以下异地组网工具将双方纳入同一虚拟局域网：
>
> | 工具 | 特点 | 官网 |
> |------|------|------|
> | **Radmin LAN** | 免费、低延迟、即装即用 | [radmin-lan.cn](https://www.radmin-lan.cn/) |
> | **Tailscale** | 基于 WireGuard、免费版 3 用户 | [tailscale.com](https://tailscale.com/) |
> | **ZeroTier** | 开源、免费版 25 节点 | [zerotier.com](https://www.zerotier.com/) |
>
> 简单教程：
> 1. 所有参与者安装同一款组网工具并创建/加入同一网络
> 2. 组网成功后每人获得一个虚拟局域网 IP（如 `10.x.x.x`）
> 3. 在 VideoParty 中切换到**局域网连接**模式，使用虚拟 IP 连接即可

## 开发

### 环境要求

| 依赖 | 版本 |
|------|------|
| [Node.js](https://nodejs.org/) | ≥ 18 |
| [mpv.net](https://github.com/mpvnet-player/mpv.net) | 最新稳定版 |

### 安装与运行

```bash
git clone https://github.com/iMoonway/VideoParty.git
cd videoparty
npm install
npm start
```

### 测试

```bash
# 主项目测试（Jest，160 条）
npm test

# Worker 子项目测试（node --test，47 条）
cd worker && npm test
```

集成测试需要配置 `.env` 文件：

```env
TEST_MPV_PATH="C:/Program Files/mpv.net"
TEST_VIDEO_PATH="C:/Videos/example.mkv"
```

或通过环境变量：

```bash
$env:TEST_MPV_PATH="C:/Program Files/mpv.net"; $env:TEST_VIDEO_PATH="C:/Videos/example.mkv"; npm test
```

> 集成测试会启动真实 MPV 进程，预计耗时 2-3 分钟。

### 打包

```bash
# Windows NSIS 安装包
npm run dist:nsis

# Windows Portable 免安装版
npm run dist:portable
```

输出文件位于 `dist/` 目录。

### Worker 信令 API 参考

Worker 仅提供了**房间信令的最小实现**。如果你有定制需求（自定义鉴权、持久化、房间管理等），可参考以下 API 自行开发信令服务器。

#### 鉴权

所有 API 请求需携带 Bearer Token（与 Worker 环境变量 `VIDEO_PARTY_API_TOKEN` 一致）：

```
Authorization: Bearer <token>
```

不设置 `VIDEO_PARTY_API_TOKEN` 时鉴权关闭，所有请求均可匿名访问。

#### HTTP API

##### 创建房间

```
POST /api/rooms
Content-Type: application/json

{
  "roomId": "my-room",        // 可选，留空则自动生成 12 位 hex
  "password": "secret",       // 可选，设置后观众需提供相同密码
  "stunServer": {             // 可选，自定义 STUN 服务器
    "urls": ["stun:stun.example.com:3478"]
  }
}
```

响应 `201`：
```json
{
  "success": true,
  "roomId": "my-room",
  "hostToken": "d4e5f6...",
  "stunServer": { "urls": ["stun:stun.cloudflare.com:3478"] }
}
```

##### 加入房间

```
POST /api/rooms/:roomId/join
Content-Type: application/json

{
  "password": "secret"        // 与创建时一致
}
```

响应 `200`：
```json
{
  "success": true,
  "roomId": "my-room",
  "role": "audience",
  "peerId": "a1b2c3...",
  "peerToken": "e7f8g9...",
  "stunServer": { "urls": ["stun:stun.cloudflare.com:3478"] }
}
```

#### WebSocket 信令

```
ws://<worker>/ws/rooms/:roomId?token=<hostToken|peerToken>
```

连接成功后服务端下发 `welcome` 消息：

```json
// 房主收到
{ "type": "welcome", "role": "host", "peerId": "host", "peers": ["a1b2c3..."], "resumed": true }

// 观众收到
{ "type": "welcome", "role": "audience", "peerId": "a1b2c3..." }
```

WebSocket 消息类型：

| 方向 | type | 说明 |
|------|------|------|
| 房主 → 观众 | `offer` | SDP Offer，需携带 `targetPeerId` |
| 观众 → 房主 | `answer` | SDP Answer，自动转发至 host |
| 双方 ↔ | `ice-candidate` | ICE 候选交换 |
| 服务端 → 房主 | `peer-joined` | 有观众加入 |
| 服务端 → 房主 | `peer-offline` | 观众断线 |
| 服务端 → 房主 | `peer-online` | 观众重连恢复 |
| 房主 → 服务端 | `close-room` | 房主主动关闭房间 |
| 服务端 → 所有 | `room-closing` | 房间即将关闭通知 |
| 服务端 → 任一 | `error` | 信令错误（含 `error` 字段描述） |

信令仅负责建立连接，播放同步数据通过建立后的 **WebRTC DataChannel**（channel 名 `videoparty-sync`）传输。

#### 约束

- 房间人数上限：**1 房主 + 16 观众**
- 房间 TTL：观众全部离线后进入 `grace` 期（约 60 秒），超时自动销毁
- 观众重连：断线后可在 `grace` 期内用原 `peerToken` 重连，不占用额外名额
- 不提供 TURN 中转

## 同步策略

| 角色 | 权限 |
|------|------|
| **房主** | 控制播放进度、暂停/播放 |
| **观众** | 仅接收同步，无法控制进度 |

## 项目架构

```
VideoParty/
├── main.js                  # Electron 主进程 — 应用编排中心
├── preload.js               # 上下文桥接 — 渲染层与主进程通信
├── renderer.js              # 渲染层 — UI 交互与状态管理
├── index.html               # 页面结构
├── styles.css               # 基础样式
├── styles-synchro.css       # 同步状态样式
├── src/
│   ├── mpv-launcher.js      # MPV 进程启动与生命周期管理
│   ├── mpv-client.js        # MPV JSON IPC 通信客户端
│   ├── playback-status.js   # 播放状态格式化
│   ├── playback-sync.js     # 观众端同步计划（延迟补偿 + 漂移阈值）
│   ├── sync-server.js       # 局域网同步服务端（WebSocket）
│   ├── sync-client.js       # 局域网同步客户端
│   ├── lan-discovery.js     # UDP 广播设备发现
│   ├── file-hash.js         # SHA-256 文件 hash 计算
│   ├── host-sync-status.js  # 房主状态回传与过期事件防护
│   ├── webrtc-sync-room.js  # WebRTC 房间客户端（信令 + DataChannel）
│   ├── webrtc-ice-config.js # STUN 配置模块
│   ├── webrtc-test-client.js# 本地 WebRTC 最小测试客户端
│   ├── file-dialog.js       # 文件选择对话框配置
│   ├── app-icon.js          # Windows 窗口图标
│   └── window-chrome.js     # 窗口标题栏覆盖层
├── worker/                  # Cloudflare Worker 子项目
│   ├── src/
│   │   ├── index.js         # 入口 — 全局房间注册表
│   │   ├── worker-app.js    # 信令房间 Durable Object
│   │   └── room-registry.js # 房间注册表（列出现存房间 / 删除）
│   └── test/                # Worker 测试（node --test）
├── test/                    # 主项目测试（Jest）
└── docs/                    # 模块 API 文档
```

### 分层关系

```
┌─────────────────────────────────────────┐
│              渲染层 (renderer.js)         │
├─────────────────────────────────────────┤
│             桥接层 (preload.js)           │
├─────────────────────────────────────────┤
│           主进程编排层 (main.js)           │
├─────────────────────────────────────────┤
│     领域模块层 (src/mpv-*, src/sync-*)    │
└─────────────────────────────────────────┘
```

### 同步时序

<p align="center">
  <img src="./img/sync.png" alt="Sync Sequence Diagram" width="640">
</p>


**房主开启房间：**

1. `renderer.js` → `preload.js` → `main.js` 触发 `host-room`
2. `main.js` 计算文件 hash → 启动 MPV 并连接 IPC
3. 启动 `SyncServer`（局域网）或通过 Worker 创建 WebRTC 房间
4. 每秒轮询 MPV 状态并通过 `sync` 消息广播

**观众加入房间：**

1. 观众填写房主地址/房间号 → 发起加入请求
2. 计算本地文件 hash → 向房主发起 hash 校验
3. 校验通过后启动本地 MPV → 接收 `sync` 消息应用播放进度

## 技术栈

| 层 | 技术 |
|----|------|
| 桌面框架 | Electron 28 |
| 播放器 | mpv.net (JSON IPC) |
| 局域网通信 | WebSocket (ws) + UDP 广播 |
| 远端信令 | Cloudflare Worker + Durable Object + WebSocket Hibernation |
| 点对点传输 | WebRTC (STUN) |
| 测试框架 | Jest (主项目) + Node Test Runner (Worker) |
| 打包 | electron-builder |

## 文档

- [模块 API 文档](docs/Index.md) — 各模块接口与调用关系
- [测试用例文档](docs/test-cases.md) — 全量测试分组与结果
- [发布与部署](docs/release-and-deploy.md) — 打包、Worker 部署说明
- [项目计划](Plan.md) — 阶段目标与完成情况

## 鸣谢

感谢以下项目与伙伴对本项目的支持：

- GPT Codex
- DeepSeek
- Mimo V2.5
- Kimi K2.6
- [Linux DO](https://linux.do/)
- 和我一起做(看)测(电)试(影)的小伙伴们 🎉

## License

[MIT](LICENSE)
