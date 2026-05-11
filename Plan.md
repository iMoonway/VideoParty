# VideoParty Plan

## Current Status
**日期**: 2026-05-11
**阶段**: 第三阶段 - WebRTC 远端同步接入（已完成局域网监听集成）
**测试**: 主项目 160 条测试（152 通过，8 跳过） + Worker 子项目 47 条测试（47 通过），总计 207 条测试（199 通过，8 跳过）；最新一次验证环境为 Windows / 本地 Electron + 本地信令 Worker，真实 MPV 集成、局域网联机与主项目 WebRTC 单元链路验证已通过

## 已完成功能

### MPV 播放器集成
- [x] MPV 启动器（支持目录/可执行文件输入，启动默认暂停）
- [x] TCP/命名管道通信（兼容 mpvnet IPC）
- [x] 多实例独立启动（不同终端 `npm start` 使用不同 `mpv.net` 进程）
- [x] 播放状态轮询（媒体标题/进度/时长，3秒间隔）
- [x] 播放通知区域 UI

### 文件选择
- [x] 影视文件选择窗口
- [x] MPV 目录选择窗口
- [x] 文件对话框配置模块

### 发布与部署
- [x] Cloudflare Worker 部署与 Dashboard 配置文档
- [x] Windows 打包脚本（`NSIS` / `Portable`）
- [x] 本地 `electron-builder --dir` 打包校验
- [x] Windows 应用/安装器统一 `VideoParty.ico` 图标接入

### 局域网同步
- [x] UDP 广播设备发现模块（已实现，待接入 UI 自动发现流程）
- [x] WebSocket 实时同步通信
- [x] 房主模式（启动服务端 + 广播进度）
- [x] 观众模式（连接服务端 + 接收同步）
- [x] 连接前文件 hash 校验（SHA-256，一致后允许加入房间）
- [x] 连接模式切换 UI（局域网/WebRTC）
- [x] 房间关闭流程（关闭 MPVNet + 断开连接 + 按钮状态及时恢复）
- [x] 房主状态事件竞态防护（忽略已关闭房间的迟到 `client-left` / `client-joined` 事件）
- [x] 局域网联机实机验证（房主/观众链路正常）

### WebRTC 远端同步信令
- [x] 主项目内 `STUN-only` 配置模块与本地 WebRTC 最小测试客户端
- [x] Cloudflare Worker + Durable Object 子项目初始化
- [x] 房间创建 / 加入 HTTP API
- [x] 默认 Cloudflare STUN 与自定义 STUN 配置
- [x] 房间密码 hash 校验
- [x] 房主 `hostToken` / 观众 `peerToken` 签发
- [x] WebSocket 信令路由与 `offer` / `answer` / `ice-candidate` 转发
- [x] 入口 Bearer token 鉴权（`VIDEO_PARTY_API_TOKEN`）
- [x] 房间生命周期状态机（`pending` / `active` / `grace` / `closed`）
- [x] Durable Object alarm 驱动 TTL / 超时销毁
- [x] host / audience 重连恢复事件（`peer-offline` / `peer-online`）
- [x] host 唯一性与同 token 替换策略
- [x] 房间人数限制（`1 host + 16 audience`）
- [x] 桌面端 WebRTC 模式 UI 接入（信令服务器地址 + 房间号）
- [x] WebRTC 模式可选 API token 与房间密码输入
- [x] `preload.js` 接入 Worker 创建 / 加入房间与 WebSocket 信令
- [x] host / audience `offer` / `answer` / `ice-candidate` 协商与 `videoparty-sync` DataChannel 打通
- [x] WebRTC 模式文件 hash 校验与同步消息收发
- [x] 房主自定义房间号创建与 URL 编码 roomId 兼容
- [x] WebRTC 房主显式关房信令（`close-room`）与观众断联自动暂停
- [x] Durable Object WebSocket hibernation 接入，降低空闲信令房间的持续计费
- [x] Worker 房间管理 API：列出现存房间、按 roomId 删除房间（`VIDEO_PARTY_API_TOKEN` 鉴权）
- [x] WebRTC host / audience 信令断开后自动复用原 token 重连，避免重新占用 audience 配额
- [x] WebRTC 模式下房主可同时开启局域网 SyncServer 监听，局域网观众通过 WebSocket 直连同步（不占用 Worker audience 配额）
- [x] WebRTC 模式局域网同步开关（默认开，房主按钮旁，建房后禁用）
- [x] 双行状态显示：WebRTC 房间信息 + 局域网监听端口/在线数
- [x] audience 重连窗口耗尽时仅提示重新加入，不误报房间已关闭

## 待完成功能

### 管理员/观众权限系统
- [ ] 房主默认管理员
- [ ] 密钥晋升管理员
- [ ] 多管理员进度冲突处理
- [ ] 观众禁止控制进度

### 远端同步（额外目标）
- [x] Electron 桌面端接入 Worker 房间创建 / 加入接口
- [x] WebRTC 最小客户端与 Worker 信令联调接入
- [x] `offer` / `answer` / `ice-candidate` 与桌面端播放同步链路打通
- [x] 房间关闭与显式销毁接口（通过 `close-room` WebSocket 信令）
- [ ] 更细粒度的 WebSocket 消息防滥用限制

## 当前已知问题

- 现有集成测试主要面向 Windows 环境；在 WSL 中使用 `.env` 内的 `D:\...` 路径时，`fs.existsSync` 无法识别这些路径，相关集成测试会自动跳过
- 根项目与 Worker 子项目使用两套测试运行器：根项目 `npm test` 使用 Jest，`worker/npm test` 使用 `node --test`

## 最新修复

- 修复房主意外退出 MPV 后 WebRTC 旧房间仍停留在 `grace`，导致后续重连卡在“等待房主完成校验超时”的问题；现在 host 关闭房间时会主动发送 `close-room` 销毁旧房间
- 当局域网 / WebRTC 观众侧检测到断联或房间关闭时，渲染层会先触发一次本地暂停，避免在失去同步源后继续播放
- 修复观众侧每秒收到一次 `sync` 时反复绝对 `seek` 导致的周期性卡顿；现在会基于消息 `ts` 补偿传播延迟，并在本地漂移小于 `0.5s` 时跳过本次 `seek`
- Windows 桌面端现在默认移除 Electron 菜单栏，并使用与应用视觉一致的深色标题栏覆盖层，避免默认工具栏与应用样式割裂
- Worker 信令房间改用 Cloudflare WebSocket hibernation API，并增加全局房间注册表，便于管理端列出现存房间与主动删除指定房间
- 修复 WebRTC 断联后立即把房间判死的问题；现在 host / audience 会优先复用原 `hostToken` / `peerToken` 自动重连，观众不会因反复重新 `join` 继续消耗 audience 配额

## 技术策略
- TDD 开发，测试位于 `/test`
- 接口文档位于 `/docs`
- Cloudflare 信令子项目位于 `/worker`，其测试位于 `/worker/test`
- 主分支保持整洁，功能通过分支开发后合并
