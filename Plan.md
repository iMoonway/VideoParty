# VideoParty Plan

## Current Status
**日期**: 2026-05-01  
**阶段**: 第三阶段 - WebRTC 远端同步信令服务（开发中）  
**测试**: 主项目 119 条测试（119 通过） + Worker 子项目 32 条测试（32 通过），总计 151 条测试全部通过；最新一次验证环境为 Windows / `wrangler dev`，真实 MPV、局域网联机与 Worker 黑盒信令验证已通过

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
- [x] 房间人数限制（`1 host + 8 audience`）

## 待完成功能

### 管理员/观众权限系统
- [ ] 房主默认管理员
- [ ] 密钥晋升管理员
- [ ] 多管理员进度冲突处理
- [ ] 观众禁止控制进度

### 远端同步（额外目标）
- [ ] Electron 主流程接入 Worker 房间创建 / 加入接口
- [ ] WebRTC 最小客户端与 Worker 信令联调接入
- [ ] `offer` / `answer` / `ice-candidate` 与 Electron 播放同步链路打通
- [ ] 房间关闭与显式销毁接口
- [ ] 更细粒度的 WebSocket 消息防滥用限制

## 当前已知问题

- 现有集成测试主要面向 Windows 环境；在 WSL 中使用 `.env` 内的 `D:\...` 路径时，`fs.existsSync` 无法识别这些路径，相关集成测试会自动跳过
- 根项目与 Worker 子项目使用两套测试运行器：根项目 `npm test` 使用 Jest，`worker/npm test` 使用 `node --test`

## 技术策略
- TDD 开发，测试位于 `/test`
- 接口文档位于 `/docs`
- Cloudflare 信令子项目位于 `/worker`，其测试位于 `/worker/test`
- 主分支保持整洁，功能通过分支开发后合并
