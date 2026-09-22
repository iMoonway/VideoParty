# 测试用例文档

## MPV 启动器模块测试

**文件:** `test/mpv-launcher.test.js`

### 测试组: validatePath

| 编号 | 测试名称 | 预期结果 | 状态 |
|------|----------|----------|------|
| 1 | 拒绝空路径 | 返回 false | ✅ PASS |
| 2 | 拒绝非字符串类型 | 返回 false | ✅ PASS |
| 3 | 拒绝不存在的路径 | 返回 false | ✅ PASS |
| 4 | 接受包含 mpvnet.exe 的目录 | 返回 true | ✅ PASS |
| 5 | 接受 mpvnet 可执行文件路径 | 返回 true | ✅ PASS |

### 测试组: buildMPVCommand

| 编号 | 测试名称 | 预期结果 | 状态 |
|------|----------|----------|------|
| 6 | 正确构建启动命令（有视频） | 包含 IPC 参数与视频路径 | ✅ PASS |
| 7 | 正确处理无视频文件 | 包含 IPC 参数 | ✅ PASS |
| 8 | 使用 --no-terminal 参数 | args 包含 --no-terminal | ✅ PASS |
| 9 | 使用 --pause=yes 参数 | args 包含 --pause=yes | ✅ PASS |
| 10a | 使用 --keep-open=yes 参数 | args 包含 --keep-open=yes | ✅ PASS |
| 10b | 使用 --keep-open-pause=yes 参数 | args 包含 --keep-open-pause=yes | ✅ PASS |
| 10c | 使用 --auto-load-folder=no 参数 | args 包含 --auto-load-folder=no | ✅ PASS |
| 10h | 使用 --autocreate-playlist=no 参数以真正禁用目录自动加载 | args 包含 --autocreate-playlist=no | ✅ PASS |
| 10i | 禁用目录自动加载时两个参数同时保留（新旧 mpv.net 兼容） | args 同时含两个参数 | ✅ PASS |
| 10g | 使用 --process-instance=multi 参数 | args 包含 --process-instance=multi | ✅ PASS |
| 10d | 目录同时存在 com/exe 时优先 exe | command 为 mpvnet.exe | ✅ PASS |
| 10e | 传入 com 路径且同目录有 exe 时优先 exe | command 为 mpvnet.exe | ✅ PASS |
| 10f | 管道名包含时间戳/pid/随机串 | pipeName 符合唯一命名格式 | ✅ PASS |
| 10 | 支持可执行文件路径 | command 为传入可执行文件 | ✅ PASS |

### 测试组: resolveExecutablePath

| 编号 | 测试名称 | 预期结果 | 状态 |
|------|----------|----------|------|
| 11 | 优先返回 mpvnet.com | com 优先于 exe | ✅ PASS |
| 12 | 无 com 时返回 mpvnet.exe | 返回 exe 路径 | ✅ PASS |
| 13 | 两个都不存在时返回 null | 返回 null | ✅ PASS |
| 14 | 直接返回已验证的可执行文件路径 | 返回原路径 | ✅ PASS |

### 测试组: terminate

| 编号 | 测试名称 | 预期结果 | 状态 |
|------|----------|----------|------|
| 14a | 进程退出后返回 true | kill 后收到 exit，返回 true | ✅ PASS |
| 14b | 进程已退出时直接返回 true | 不再调用 kill | ✅ PASS |
| 14c | 进程句柄无效时返回 false | 返回 false | ✅ PASS |

### 测试组: Integration: launch (需 .env 配置)

| 编号 | 测试名称 | 预期结果 | 状态 |
|------|----------|----------|------|
| 15 | 成功启动 MPV 进程并加载视频 | 进程启动, 管道可用 | ✅ PASS |
| 16 | 成功启动 MPV 进程（无视频） | 进程启动, 管道可用 | ✅ PASS |
| 16a | 连续启动两个实例时使用不同 mpv.net 进程 | pid 与 pipeName 均不同，两个管道都可连接 | ✅ PASS |
| 17 | MPV 路径无效时拒绝 | 抛出 "MPV 路径无效" | ✅ PASS |

---

## MPV 客户端通信模块测试

**文件:** `test/mpv-client.test.js`

### 测试组: connect

| 编号 | 测试名称 | 预期结果 | 状态 |
|------|----------|----------|------|
| 18 | 成功连接到指定端口 | Promise resolves | ✅ PASS |
| 19 | 使用命名管道连接 | 使用 path 参数连接 | ✅ PASS |
| 20 | 销毁旧连接再建立新连接 | 调用旧 socket.destroy() | ✅ PASS |

### 测试组: sendCommand

| 编号 | 测试名称 | 预期结果 | 状态 |
|------|----------|----------|------|
| 21 | 按 MPV JSON IPC 发送 loadfile | command 为数组且包含 request_id | ✅ PASS |
| 22 | 按 MPV JSON IPC 发送 get_property | command 为数组且响应可匹配 | ✅ PASS |
| 23 | 接受 error=success 响应 | 返回 MPV data 字段 | ✅ PASS |
| 24 | 处理分片 JSON 响应 | 分片拼接后正确解析 | ✅ PASS |
| 25 | 未连接时拒绝发送命令 | 抛出 "未连接" 错误 | ✅ PASS |
| 26 | socket 写入失败时拒绝 | 抛出 EPIPE 错误 | ✅ PASS |
| 27 | 处理非 success 错误响应 | 抛出 property unavailable 错误 | ✅ PASS |

### 测试组: disconnect

| 编号 | 测试名称 | 预期结果 | 状态 |
|------|----------|----------|------|
| 28 | 正确断开连接 | 调用 socket.end() | ✅ PASS |
| 29 | 清理 responseBuffer | responseBuffer 为空 | ✅ PASS |

### 测试组: getMediaTitle

| 编号 | 测试名称 | 预期结果 | 状态 |
|------|----------|----------|------|
| 30 | 返回媒体标题 | 返回 media-title 值 | ✅ PASS |
| 31 | 获取失败时返回 null | 返回 null | ✅ PASS |

### 测试组: socket close event

| 编号 | 测试名称 | 预期结果 | 状态 |
|------|----------|----------|------|
| 32 | socket 关闭时拒绝所有 pending 请求 | 抛出 "MPV 连接已关闭" | ✅ PASS |

---

## MPV 客户端集成测试（真实 MPV 调用）

**文件:** `test/mpv-client.integration.test.js`

### 测试组: MPVClient Integration (.env)

| 编号 | 测试名称 | 预期结果 | 状态 |
|------|----------|----------|------|
| 33 | 通过命名管道连接真实 MPV 实例并读取属性 | duration >= 0 | ✅ PASS |
| 34 | 通过 getMediaTitle 获取标题 | title 为非空字符串 | ✅ PASS |
| 35 | 通过 loadFile 加载新视频 | title 为非空字符串 | ✅ PASS |
| 35a | 播放完成后暂停而非自动播放下一个 | pause=true 且 playlist-count<=1 | ✅ PASS |

---

## 文件选择对话框模块测试

**文件:** `test/file-dialog.test.js`

### 测试组: buildVideoFileDialogOptions

| 编号 | 测试名称 | 预期结果 | 状态 |
|------|----------|----------|------|
| 36 | 返回视频文件选择对话框配置 | 包含 openFile 与视频扩展名过滤器 | ✅ PASS |

### 测试组: buildMPVDirectoryDialogOptions

| 编号 | 测试名称 | 预期结果 | 状态 |
|------|----------|----------|------|
| 37 | 返回 MPV 路径选择对话框配置 | 包含 openDirectory/openFile 与可执行文件过滤器 | ✅ PASS |

### 测试组: extractSelectedPath

| 编号 | 测试名称 | 预期结果 | 状态 |
|------|----------|----------|------|
| 38 | 返回首个选中路径 | 返回 filePaths[0] | ✅ PASS |
| 39 | 取消选择时返回 null | 返回 null | ✅ PASS |
| 40 | 空路径数组返回 null | 返回 null | ✅ PASS |
| 41 | 非法输入返回 null | 返回 null | ✅ PASS |

---

### 测试组: defaultPath 透传（视频文件对话框）

| 编号 | 用例 | 预期结果 | 结果 |
|---|---|---|---|
| 36a | 未提供 defaultPath 时不包含该字段 | 无 defaultPath 键 | ✅ PASS |
| 36b | 提供 defaultPath 时透传 | 返回传入值 | ✅ PASS |
| 36c | 空白或非字符串 defaultPath 被忽略 | 无 defaultPath 键 | ✅ PASS |

### 测试组: defaultPath 透传（MPV 路径对话框）

| 编号 | 用例 | 预期结果 | 结果 |
|---|---|---|---|
| 37a | 未提供 defaultPath 时不包含该字段 | 无 defaultPath 键 | ✅ PASS |
| 37b | 提供 defaultPath 时透传 | 返回传入值 | ✅ PASS |
| 37c | 空白或非字符串 defaultPath 被忽略 | 无 defaultPath 键 | ✅ PASS |

### 测试组: resolveDialogDirectory

| 编号 | 用例 | 预期结果 | 结果 |
|---|---|---|---|
| 38a | 选中文件时返回其所在目录 | 返回父目录 | ✅ PASS |
| 38b | 选中目录时返回目录本身而非上级 | 返回该目录 | ✅ PASS |
| 38c | 路径不存在时回退为按文件处理 | 返回父目录 | ✅ PASS |
| 38d | 输入非法时返回 null | 返回 null | ✅ PASS |
| 38e | 无法推导出目录时返回 null | 返回 null | ✅ PASS |

## 应用图标模块测试

**文件:** `test/app-icon.test.js`

| 编号 | 测试名称 | 预期结果 | 状态 |
|------|----------|----------|------|
| 41a | 返回仓库根目录下的 ico 路径 | 路径指向 `VideoParty.ico` 且文件存在 | ✅ PASS |
| 41b | Windows 下返回窗口图标配置 | 返回 `{ icon: <absolute-path> }` | ✅ PASS |
| 41c | 非 Windows 平台跳过窗口图标配置 | 返回空对象 | ✅ PASS |

---

## Electron Builder 图标配置测试

**文件:** `test/electron-builder-config.test.js`

| 编号 | 测试名称 | 预期结果 | 状态 |
|------|----------|----------|------|
| 41d | Windows 应用产物声明统一 ico 图标 | `build.win.icon=VideoParty.ico` | ✅ PASS |
| 41e | 不禁用 Windows 可执行文件资源编辑 | `build.win.signAndEditExecutable` 未被设为 `false` | ✅ PASS |
| 41f | 应用资源包含 ico 文件 | `build.files` 包含 `VideoParty.ico` | ✅ PASS |
| 41g | NSIS 安装器声明统一 ico 图标 | `installerIcon` / `uninstallerIcon` / `installerHeaderIcon` 均为 `VideoParty.ico` | ✅ PASS |

---

## 窗口外观模块测试

**文件:** `test/window-chrome.test.js`

| 编号 | 测试名称 | 预期结果 | 状态 |
|------|----------|----------|------|
| 41h | 默认隐藏窗口菜单栏 | `autoHideMenuBar=true` 且设置背景色 | ✅ PASS |
| 41i | Windows 下启用标题栏覆盖层 | 返回 `titleBarStyle=hidden` 与 overlay 配置 | ✅ PASS |
| 41j | 非 Windows 平台跳过标题栏覆盖层 | 不返回 `titleBarStyle` / `titleBarOverlay` | ✅ PASS |
| 41k | 窗口实例创建后移除默认菜单 | 调用 `removeMenu()` 与 `setMenuBarVisibility(false)` | ✅ PASS |
| 41l | 空窗口对象不会抛错 | `applyWindowChrome(null)` 不抛异常 | ✅ PASS |

---

## 播放状态模块测试

**文件:** `test/playback-status.test.js`

### 测试组: formatSeconds

| 编号 | 测试名称 | 预期结果 | 状态 |
|------|----------|----------|------|
| 42 | 秒数格式化为 MM:SS | 65 输出 01:05 | ✅ PASS |
| 43 | 超过一小时格式化为 HH:MM:SS | 3661 输出 01:01:01 | ✅ PASS |
| 44 | 非法输入返回占位符 | 返回 --:-- | ✅ PASS |

### 测试组: buildProgressText

| 编号 | 测试名称 | 预期结果 | 状态 |
|------|----------|----------|------|
| 45 | 有总时长时显示百分比 | 输出包含 (xx%) | ✅ PASS |
| 46 | 无总时长时隐藏百分比 | 输出 进度: xx / --:-- | ✅ PASS |

### 测试组: normalizePlaybackStatus

| 编号 | 测试名称 | 预期结果 | 状态 |
|------|----------|----------|------|
| 47 | 标准化标题和进度字段 | 标题去空白，进度格式正确 | ✅ PASS |
| 48 | 缺少标题时使用默认文案 | displayTitle 为 未知影片 | ✅ PASS |

### 测试组: fetchPlaybackStatus

| 编号 | 测试名称 | 预期结果 | 状态 |
|------|----------|----------|------|
| 49 | 客户端不可用时返回未连接状态 | connected 为 false | ✅ PASS |
| 50 | 从客户端读取标题和进度 | 查询媒体与进度属性 | ✅ PASS |
| 51 | media-title 缺失时回退到 filename | displayTitle 使用 filename | ✅ PASS |
| 52 | 属性读取失败时降级为空值 | 进度显示占位符 | ✅ PASS |

---

## 播放同步策略模块测试

**文件:** `test/playback-sync.test.js`

| 编号 | 测试名称 | 预期结果 | 状态 |
|------|----------|----------|------|
| 52a | 播放中按时间戳补偿传播延迟 | `seekTimePos = timePos + delay` | ✅ PASS |
| 52b | 暂停状态不叠加延迟补偿 | `seekTimePos = timePos` | ✅ PASS |
| 52c | 漂移小于默认阈值时忽略 seek | `seekTimePos` 缺失 | ✅ PASS |
| 52d | 漂移达到阈值时执行 seek | 返回补偿后的 `seekTimePos` | ✅ PASS |
| 52e | 本地进度未知时直接执行 seek | 返回补偿后的 `seekTimePos` | ✅ PASS |
| 52f | 负延迟补偿钳制为零 | 不回退到早于 `timePos` 的进度 | ✅ PASS |

---

## 同步服务端模块测试

**文件:** `test/sync-server.test.js`

| 编号 | 测试名称 | 预期结果 | 状态 |
|------|----------|----------|------|
| 53 | 指定端口启动监听 | port > 0, listening = true | ✅ PASS |
| 54 | 客户端连接时触发 client-joined | clientId 为 number | ✅ PASS |
| 55 | 客户端断开时触发 client-left | clientId 为 number | ✅ PASS |
| 56 | 广播消息给其他客户端 | ws2 收到 ws1 的消息 | ✅ PASS |
| 57 | ping 回复 pong | 返回 pong 消息 | ✅ PASS |
| 58 | ping 不广播给其他客户端 | 其他客户端不收到 ping | ✅ PASS |
| 59 | 追踪客户端数量 | 连接/断开后 count 正确 | ✅ PASS |
| 60 | destroy 关闭所有连接 | listening = false | ✅ PASS |
| 61 | 收到消息时触发 message 事件 | data 与发送内容一致 | ✅ PASS |
| 61a | 文件 hash 相同返回 matched=true | 返回 verify-file-hash-result 且 matched=true | ✅ PASS |
| 61b | 文件 hash 不同返回 matched=false | reason=hash_mismatch | ✅ PASS |
| 61c | hash 校验请求不广播给其他客户端 | 仅请求方收到结果 | ✅ PASS |

---

## 同步客户端模块测试

**文件:** `test/sync-client.test.js`

| 编号 | 测试名称 | 预期结果 | 状态 |
|------|----------|----------|------|
| 62 | 连接到同步服务端 | connected = true | ✅ PASS |
| 63 | 断开与服务端的连接 | connected = false | ✅ PASS |
| 64 | 服务端关闭时触发 disconnected | connected = false | ✅ PASS |
| 65 | 发送消息到服务端 | 服务端收到消息 | ✅ PASS |
| 66 | 接收服务端广播消息 | 收到其他客户端的消息 | ✅ PASS |
| 67 | ping/pong 测量延迟 | latency >= 0 | ✅ PASS |
| 68 | 已连接时拒绝重复连接 | 返回 false | ✅ PASS |
| 69 | 未连接时 send 返回 false | 返回 false | ✅ PASS |
| 69a | verifyFileHash 相同 hash 返回 matched=true | matched=true | ✅ PASS |
| 69b | verifyFileHash 不同 hash 返回 matched=false | reason=hash_mismatch | ✅ PASS |
| 69c | verifyFileHash 未连接时拒绝 | 抛出 未连接到同步服务端 | ✅ PASS |

---

## 文件 Hash 模块测试

**文件:** `test/file-hash.test.js`

| 编号 | 测试名称 | 预期结果 | 状态 |
|------|----------|----------|------|
| 69d | 计算文件 sha256 值 | 与预期 hash 一致 | ✅ PASS |
| 69e | 相同内容得到相同 hash | 两个文件 hash 相同 | ✅ PASS |
| 69f | 空路径拒绝计算 | 抛出 视频文件路径不能为空 | ✅ PASS |
| 69g | 不存在路径拒绝计算 | 抛出 视频文件不存在 | ✅ PASS |

---

## 局域网发现模块测试

**文件:** `test/lan-discovery.test.js`

| 编号 | 测试名称 | 预期结果 | 状态 |
|------|----------|----------|------|
| 70 | 在指定端口开始广播 | broadcasting = true | ✅ PASS |
| 71 | 收到广播时触发 peer-found | 包含 name/port/address | ✅ PASS |
| 72 | 停止广播 | broadcasting = false | ✅ PASS |
| 73 | 停止监听 | listening = false | ✅ PASS |
| 74 | 广播消息包含必要字段 | magic/name/port/ts | ✅ PASS |
| 75 | 忽略无效 magic 的消息 | 不触发 peer-found | ✅ PASS |

---

## 渲染层房间按钮逻辑测试

**文件:** `test/renderer-host-room.test.js`

| 编号 | 测试名称 | 预期结果 | 状态 |
|------|----------|----------|------|
| 76 | 房主第二次点击关闭按钮时不再重复开启 MPV | 调用 closeRoom，不再调用 hostRoom | ✅ PASS |
| 77 | MPV 关闭通知后按钮文案及时恢复 | host 按钮恢复为“开启房间并播放” | ✅ PASS |
| 78 | role=none 时不在同步状态区重复显示消息 | 同步状态区为空，状态栏显示消息 | ✅ PASS |
| 79 | 切换到 WebRTC 模式时显示房间号输入并保留信令服务器地址 | 房间号输入显示，信令服务器地址不被清空 | ✅ PASS |
| 79aa | 选择视频文件只更新输入框不触发播放 | 不调用 `startPlayback()`/建房/入房 | ✅ PASS |
| 79ab | 局域网模式地址留空时仅本地播放 | 调用 `startPlayback()`，不调用 `joinRoom()` | ✅ PASS |
| 79ac | 局域网观众断联时自动暂停本地播放器 | 调用 `applyPlaybackSync({ paused: true })` 并恢复按钮状态 | ✅ PASS |
| 79a | WebRTC 模式下连接按钮走远端 join 链路 | 调用 `joinWebRTCRoom()`，并透传房间密码与 API token | ✅ PASS |
| 79b | WebRTC 模式下房主按钮走远端 host 链路 | 调用 `hostWebRTCRoom()`，并透传房间密码与 API token | ✅ PASS |
| 79c | WebRTC 房间关闭时自动暂停本地播放器 | 调用 `applyPlaybackSync({ paused: true })` 并恢复按钮状态 | ✅ PASS |
| 79d | WebRTC 模式下开启房间时调用 startLanSync（开关默认开） | 调用 `startLanSync(fileHash)` | ✅ PASS |
| 79e | WebRTC 模式下开关关闭时不调用 startLanSync | 不调用 `startLanSync` | ✅ PASS |
| 79f | LAN 状态事件正确渲染到局域网状态行 | `lanStatusDiv` 包含端口号和在线数 | ✅ PASS |
| 79g | 关闭房间时清空局域网状态行 | `lanStatusDiv` 文本为空 | ✅ PASS |
| 79h | 切换到 LAN 模式时隐藏局域网同步开关 | `lanSyncToggleGroup.hidden = true` | ✅ PASS |
| 79i | 切换到 WebRTC 模式时显示局域网同步开关 | `lanSyncToggleGroup.hidden = false` | ✅ PASS |
| 79j | 开启房间后开关禁用，关闭房间后恢复 | `disabled` 状态正确切换 | ✅ PASS |

---

## 渲染层配置恢复测试

**文件:** `test/renderer-app-config.test.js`

### 测试组: 启动时恢复已保存配置

| 编号 | 用例 | 预期结果 | 结果 |
|---|---|---|---|
| 91h | 已保存的 mpvPath 被回填到输入框 | 输入框值为保存值 | ✅ PASS |
| 91i | 不覆盖用户在配置返回前已输入的内容 | 保留用户输入 | ✅ PASS |
| 91j | 保存的路径失效时回填并提示重新选择 | 状态栏含「无效」与路径 | ✅ PASS |
| 91k | 保存的路径有效时不提示 | 状态栏为空 | ✅ PASS |
| 91l | 配置中没有 mpvPath 时输入框保持为空 | 输入框与状态栏均为空 | ✅ PASS |
| 91m | getConfig 返回失败时不影响页面 | 输入框与状态栏均为空 | ✅ PASS |
| 91n | getConfig 抛异常时静默处理 | 不抛错且不提示 | ✅ PASS |
| 91o | preload 未提供 getConfig 时页面仍正常加载 | 不抛错且不提示 | ✅ PASS |

## WebRTC 本地测试模块

**文件:** `test/webrtc-ice-config.test.js`

| 编号 | 测试名称 | 预期结果 | 状态 |
|------|----------|----------|------|
| 80 | 默认返回 Cloudflare STUN 配置 | host=stun.cloudflare.com, port=3478 | ✅ PASS |
| 81 | 自定义 host/port 输入被正确规范化 | 返回传入的自定义 STUN 配置 | ✅ PASS |
| 82 | `stun:` URL 字符串可正确解析 | 返回 host 与 port | ✅ PASS |
| 83 | 不带端口的 `stun:` URL 使用默认端口 | port=3478 | ✅ PASS |
| 84 | 非法 host 被拒绝 | 抛出 STUN host 非法错误 | ✅ PASS |
| 85 | 非法 port 被拒绝 | 抛出 STUN port 非法错误 | ✅ PASS |
| 86 | `buildWebRTCIceServers()` 默认只返回 Cloudflare STUN | 不包含 TURN | ✅ PASS |
| 87 | `buildWebRTCIceServers()` 支持自定义 STUN | urls=stun:custom-host:port | ✅ PASS |
| 87a | 接受数组并为每台服务器生成一条 iceServers | urls 与输入一一对应 | ✅ PASS |
| 87b | 数组中的重复服务器只保留一条 | 按 URL 去重 | ✅ PASS |
| 87c | 数组中的非法条目被跳过且不影响其它条目 | 仅保留合法条目 | ✅ PASS |
| 87d | 数组为空或全部非法时回退到内置默认服务器 | 返回默认 STUN | ✅ PASS |
| 87e | 接受 `stun:` 字符串形式的条目 | urls 正确解析 | ✅ PASS |

**文件:** `test/webrtc-test-client.test.js`

| 编号 | 测试名称 | 预期结果 | 状态 |
|------|----------|----------|------|
| 88 | 默认使用 Cloudflare STUN 创建 PeerConnection | `iceServers` 为默认 STUN | ✅ PASS |
| 89 | 支持自定义 STUN 地址与端口 | `iceServers` 为自定义 STUN | ✅ PASS |
| 90 | 两个本地测试客户端可完成最小 offer/answer 握手 | `offer` / `answer` 均成功交换 | ✅ PASS |
| 91 | 握手后可通过同步通道收发 JSON 消息 | 对端收到解析后的同步对象 | ✅ PASS |

**文件:** `test/webrtc-sync-room.test.js`

| 编号 | 测试名称 | 预期结果 | 状态 |
|------|----------|----------|------|
| 91a | 规范化裸信令服务器地址 | `127.0.0.1:8787` 规范化为 `http://127.0.0.1:8787` | ✅ PASS |
| 91aa | 房主创建房间时透传自定义 roomId | `POST /api/rooms` 请求体包含 `roomId` | ✅ PASS |
| 91ab | WebRTC 创建/加入请求透传密码与 API token | 请求头带 `Authorization`，请求体带 `password` | ✅ PASS |
| 91b | 房主与观众通过信令完成握手、hash 校验并收发 sync | audience join 成功且收到 host 的 `sync` 消息 | ✅ PASS |
| 91c | hash 不一致时拒绝观众加入 | 抛出“影片文件不一致，无法加入房间” | ✅ PASS |
| 91d | 房主关闭房间时向 Worker 发送 `close-room` 并通知观众断开 | host 发出 `close-room`，audience 收到 `room-closed` | ✅ PASS |
| 91e | 观众信令断开后自动重连并复用原 `peerToken` | 不重新 `join`，重连后仍可收到 host 的 `sync` | ✅ PASS |
| 91f | 房主信令断开后自动重连并保留原房间 | host 重连后重新协商，audience 继续收到 `sync` | ✅ PASS |
| 91g | 观众重连窗口耗尽时发出 `reconnect-failed` | 不误报 `room-closed`，提示可重新加入房间 | ✅ PASS |
| 91h | Worker 下发的 STUN 服务器列表全部传给 RTCPeerConnection | `iceServers` 含全部下发条目 | ✅ PASS |

---

## 房主状态回传模块测试

**文件:** `test/host-sync-status.test.js`

| 编号 | 测试名称 | 预期结果 | 状态 |
|------|----------|----------|------|
| 92 | 活动房间客户端数量变化时发送 host 状态 | role/port/clients 正确回传 | ✅ PASS |
| 93 | 房间关闭后旧 client-left 事件不访问失效 syncServer | 不抛异常且不发送状态 | ✅ PASS |

---

## 应用配置持久化模块测试

**文件:** `test/app-config.test.js`

### 测试组: 配置项白名单

| 编号 | 用例 | 预期结果 | 结果 |
|---|---|---|---|
| 92 | 白名单包含 mpvPath 与上次目录 | 含 mpvPath/lastVideoDir/lastMpvDir | ✅ PASS |
| 93 | 默认配置文件名为 config.json | 返回 config.json | ✅ PASS |

### 测试组: filePath

| 编号 | 用例 | 预期结果 | 结果 |
|---|---|---|---|
| 94 | 默认指向 baseDir 下的 config.json | 路径拼接正确 | ✅ PASS |
| 95 | 支持自定义文件名 | 使用传入文件名 | ✅ PASS |

### 测试组: 读取

| 编号 | 用例 | 预期结果 | 结果 |
|---|---|---|---|
| 96 | 配置文件不存在时返回空配置 | 返回 {} | ✅ PASS |
| 97 | 配置文件不存在时 get 返回 undefined | 返回 undefined | ✅ PASS |
| 98 | 能读回已存在于文件中的值 | 返回文件中的值 | ✅ PASS |
| 99 | JSON 损坏时回退为空配置且不抛异常 | 返回 {} | ✅ PASS |
| 100 | JSON 顶层不是对象时回退为空配置 | 数组等均返回 {} | ✅ PASS |
| 101 | 顶层为 null 时回退为空配置 | 返回 {} | ✅ PASS |
| 102 | 容忍 UTF-8 BOM | 正常解析出值 | ✅ PASS |
| 103 | 过滤白名单之外的键 | 仅保留白名单键 | ✅ PASS |
| 104 | 过滤非字符串值 | 全部丢弃 | ✅ PASS |
| 105 | 过滤空白字符串值 | 全部丢弃 | ✅ PASS |
| 106 | 返回的配置是副本 | 外部修改不影响后续读取 | ✅ PASS |

### 测试组: 写入

| 编号 | 用例 | 预期结果 | 结果 |
|---|---|---|---|
| 107 | 写入后可立即读回 | get 返回新值 | ✅ PASS |
| 108 | set 返回净化后的完整配置 | 返回合并结果 | ✅ PASS |
| 109 | set 为合并语义，不丢失已有键 | 旧键保留 | ✅ PASS |
| 110 | set 会更新已存在的键 | 新值覆盖旧值 | ✅ PASS |
| 111 | 白名单之外的键不会被写入文件 | 文件中仅白名单键 | ✅ PASS |
| 112 | 非字符串值不会被写入文件 | 文件为 {} | ✅ PASS |
| 113 | 空白值等价于未设置 | 该键被清除 | ✅ PASS |
| 114 | baseDir 不存在时自动创建 | 目录与文件均生成 | ✅ PASS |
| 115 | 写入结束后不残留临时文件 | 目录内仅 config.json | ✅ PASS |
| 116 | 可从损坏的配置文件中恢复并写出合法 JSON | 写出合法 JSON | ✅ PASS |
| 117 | 写入失败时抛出错误 | 抛出异常 | ✅ PASS |

### 测试组: 重启持久化

| 编号 | 用例 | 预期结果 | 结果 |
|---|---|---|---|
| 118 | 新实例能读回上一次写入的值 | 三个键均一致 | ✅ PASS |

## 测试环境配置模块测试

**文件:** `test/test-env.test.js`

| 编号 | 测试名称 | 预期结果 | 状态 |
|------|----------|----------|------|
| 94 | 环境变量优先于 .env 文件 | 不读取 `.env` 即返回环境变量 | ✅ PASS |
| 95 | 从项目根目录 .env 读取配置 | 返回根目录 `.env` 中的测试路径 | ✅ PASS |
| 96 | .env 缺失时返回空配置 | mpvPath/videoPath 均为 null | ✅ PASS |
| 97 | 仅在路径都存在时运行集成测试 | shouldRunIntegration 正确判断 | ✅ PASS |

---

## 集成测试运行方式

集成测试默认通过读取项目根目录的 `.env` 文件获取真实 MPV 路径和视频路径，未配置或路径在当前运行环境中不可访问时自动跳过。

`.env` 文件格式（复制 `.env.example` 为 `.env` 后填写）：

```
TEST_MPV_PATH = "你的mpv.net路径"
TEST_VIDEO_PATH = "你的测试视频路径"
```

环境变量优先级高于 `.env` 文件。

当前仓库有一个需要注意的环境约束：

- 当前 `.env` 使用的是 Windows 路径；如果在 WSL 中运行测试，`D:\...` 路径不会通过 `fs.existsSync` 校验，因此集成测试会被整体跳过

```bash
# 仅运行单元测试（集成测试自动跳过）
npm test

# 运行集成测试
npm test -- --testPathPattern="integration"
```

## WebRTC 信令 Worker 测试

**文件:** `worker/test/stun-config.test.js`

| 编号 | 测试名称 | 预期结果 | 状态 |
|------|----------|----------|------|
| W1 | 默认使用 Cloudflare STUN 配置 | host=stun.cloudflare.com, port=3478 | ✅ PASS |
| W2 | 接受自定义 STUN host/port | 返回规范化后的自定义配置 | ✅ PASS |
| W3 | 拒绝非法 STUN host | 抛出 host 非法错误 | ✅ PASS |
| W4 | 拒绝非法 STUN port | 抛出 port 非法错误 | ✅ PASS |
| W4a | 未传列表时回退到默认列表 | 等于 DEFAULT_STUN_SERVERS | ✅ PASS |
| W4b | 列表保持顺序并规范化 port | port 字符串转为数字、缺省为 3478 | ✅ PASS |
| W4c | 单个对象被包装成数组 | 返回单元素数组 | ✅ PASS |
| W4d | 接受 `stun:` 字符串条目 | host / port 正确解析 | ✅ PASS |
| W4e | 非法条目被跳过而非抛错 | 仅保留合法条目 | ✅ PASS |

**文件:** `worker/test/room-service.test.js`

| 编号 | 测试名称 | 预期结果 | 状态 |
|------|----------|----------|------|
| W5 | 创建房间记录时保存 hash 与 STUN 列表 | password 以 hash 保存，STUN 列表正确 | ✅ PASS |
| W6 | 创建房间记录时默认使用内置 STUN 服务器列表 | 返回默认 STUN 列表 | ✅ PASS |
| W7 | 创建 audience 会话后可通过 token 找回 peer | token -> peerId 映射正确 | ✅ PASS |
| W8 | 默认第 17 个 audience 被拒绝 | 抛出 `Room audience capacity reached` | ✅ PASS |

**文件:** `worker/test/room-lifecycle.test.js`

| 编号 | 测试名称 | 预期结果 | 状态 |
|------|----------|----------|------|
| W9 | 新房间进入 pending 状态 | expiresAt = createdAt + pending TTL | ✅ PASS |
| W10 | host 连接后进入 active 状态 | hostConnectedAt/activatedAt 正确记录 | ✅ PASS |
| W11 | host 断开后进入 grace 状态 | expiresAt 切换到 host 重连宽限期 | ✅ PASS |
| W12 | 活动触发不会延长 active 最大寿命 | expiresAt 保持 max lifetime 上限 | ✅ PASS |
| W13 | 到达 expiresAt 时应过期 | `shouldExpireRoom()` 返回 true | ✅ PASS |
| W14 | closeRoom 立即关闭房间 | status=closed 且 expiresAt=now | ✅ PASS |

**文件:** `worker/test/room-signaling.test.js`

| 编号 | 测试名称 | 预期结果 | 状态 |
|------|----------|----------|------|
| W15 | audience 首次连接时 host 收到 peer-joined | host 收到 join 通知 | ✅ PASS |
| W16 | audience 重连时 host 收到 peer-online | host 收到 online 通知 | ✅ PASS |
| W17 | host 重连时收到当前在线 peer 列表 | welcome.resumed=true 且 peers 正确 | ✅ PASS |
| W18 | host 的 offer 转发到目标 audience | audience 收到 sourcePeerId=host 的 offer | ✅ PASS |
| W19 | audience 的 answer 转发回 host | host 收到 sourcePeerId=peerId 的 answer | ✅ PASS |
| W20 | 非法消息类型被拒绝 | 发送 `error` 消息 | ✅ PASS |
| W21 | audience 断线时 host 收到 peer-offline | host 收到 offline 通知 | ✅ PASS |
| W21a | host 可显式请求关闭房间 | `close-room` 触发关闭回调 | ✅ PASS |
| W21b | hibernation 恢复后可重建 peer 路由而不重放 welcome | `restore()` 不发送欢迎消息且后续 `offer` 仍可转发 | ✅ PASS |

**文件:** `worker/test/room-registry.test.js`

| 编号 | 测试名称 | 预期结果 | 状态 |
|------|----------|----------|------|
| W21c | 房间注册表使用固定 DO 名称 | `REGISTRY_ROOM_NAME=__room_registry__` | ✅ PASS |
| W21d | 房间注册表 key 带 `room:` 前缀 | `buildRoomRegistryStorageKey()` 返回带命名空间 key | ✅ PASS |
| W21e | 房间注册表快照不暴露敏感信息并统计在线人数 | 不含 token/hash，且 audience/online 计数正确 | ✅ PASS |

**文件:** `worker/test/worker-app.test.js`

| 编号 | 测试名称 | 预期结果 | 状态 |
|------|----------|----------|------|
| W22 | 创建房间路由转发到目标 DO | 返回 201 与 hostToken | ✅ PASS |
| W22a | 创建房间时优先使用调用方提供的 roomId | DO 名称与 createRoom payload 使用自定义值 | ✅ PASS |
| W23 | 启用 API token 时未携带 Bearer token 拒绝创建房间 | 返回 401 Unauthorized | ✅ PASS |
| W24 | 启用 API token 时可成功加入房间 | Bearer token 正确时返回 200 | ✅ PASS |
| W25 | 加入房间路由转发到目标 DO | 返回 audience 身份、peerId、peerToken | ✅ PASS |
| W25a | join 路由会解码 URL 编码后的 roomId | `my%20room` 被解码为 `my room` | ✅ PASS |
| W26 | 错误密码沿用 DO 返回的拒绝信息 | 返回 403 Invalid room password | ✅ PASS |
| W27 | 房间满员时返回 409 | 返回 `Room audience capacity reached` | ✅ PASS |
| W28 | 非法 JSON 创建请求被拒绝 | 返回 400 Invalid JSON body | ✅ PASS |
| W29 | join 路由拒绝非 POST 方法 | 返回 405 且 Allow=POST | ✅ PASS |
| W30 | WebSocket 路由转发到目标 DO | DO 收到原始 upgrade 请求 | ✅ PASS |
| W30a | WebSocket 路由会解码 URL 编码后的 roomId | `my%20room` 被解码为 `my room` | ✅ PASS |
| W31 | WebSocket 路由要求 room token | 缺少 token 返回 400 | ✅ PASS |
| W32 | WebSocket 路由要求 websocket upgrade | 非 upgrade 请求返回 426 | ✅ PASS |
| W33 | 列表接口转发到房间注册表 DO | 返回全部房间快照 | ✅ PASS |
| W34 | 列表接口在启用 API token 时要求 Bearer token | 未鉴权返回 401 | ✅ PASS |
| W35 | 删除接口转发到目标房间 DO | 删除成功返回 `deleted=true`，并解码 roomId | ✅ PASS |
| W36 | 删除接口在启用 API token 时要求 Bearer token | 未鉴权返回 401 | ✅ PASS |
| W37 | 房间管理路由拒绝非 DELETE 方法 | 返回 405 且 `Allow=DELETE` | ✅ PASS |

### Worker 子项目运行方式

```bash
cd worker
npm test
```

说明：

- 根项目 `npm test` 使用 Jest，仅运行桌面端测试
- `worker/` 子项目使用 `node --test`，单独运行 Cloudflare 信令测试

---

## 测试结果汇总

| 指标 | 数量 |
|------|------|
| 主项目测试数 | 208 |
| 主项目通过 | 208 |
| 主项目失败 | 0 |
| Worker 测试数 | 47 |
| Worker 通过 | 47 |
| 总测试数 | 255 |
| 总通过 | 255 |
| 失败 | 0 |
| 跳过 | 0 |

**最后运行时间**: 2026-09-22

**最后验证环境**: Windows 10.0.26200 / Node 24.13.1 / Electron 44.4.3 + electron-builder 26.15.3

### 结果口径说明

早先记录的「主项目 152 通过 / 8 跳过」是在 **WSL 环境**下产生的：`.env` 内的 `D:\...` 路径无法被 WSL 下的 `fs.existsSync` 识别，相关集成测试会被 `shouldRunIntegration` 自动跳过。在 Windows 环境执行时这些集成测试会真实运行。两个数字描述的是**同一套测试在两种环境下的表现**，测试集本身未变。

> 因此若只在 WSL 中运行 `npm test`，涉及真实 MPV 的集成测试不会被执行。

---

## 运行时验证工具（CDP）

Jest 跑在纯 Node 环境中，**从不加载 Electron**。因此下面这些问题不会被 `npm test` 发现：

| 盲区 | 具体风险 |
|---|---|
| Electron API 层 | `BrowserWindow` 选项失效、`titleBarOverlay`（WCO）不生效、`ipcMain` / `ipcRenderer` 通道名不匹配 |
| preload / contextBridge | `window.electronAPI` 未注入或方法缺失，导致按钮全部失效 |
| asar 打包 | `require('ws')`、`require('./src/webrtc-sync-room')` 在 `app.asar` 内解析失败 |
| **Chromium 原语** | `src/webrtc-sync-room.js` 依赖 `globalThis.WebSocket` / `fetch` / `RTCPeerConnection`，而单元测试通过 `webSocketFactory` / `peerConnectionFactory` **注入假对象绕过了它们** —— Chromium 版本升级对这三者的任何破坏都无法被 Jest 捕获 |
| 真实链路 | spawn `mpvnet.exe` + 命名管道 IPC、局域网房主/观众握手与 hash 校验 |

为此提供 `test/manual/` 下的运行时验证工具，通过 CDP 驱动**真实应用实例**（优先使用打包产物）完成验证。

### 运行方式

```bash
npm run verify:runtime                    # 运行全部 5 项
node test/manual/run-all.js api            # 只运行指定项
node test/manual/run-all.js api,playback   # 运行多项
```

运行器会自动：

1. 优先启动 `dist/win-unpacked/VideoParty.exe`（打包态），否则回退到开发态 Electron；
2. 为两个实例都使用独立 `--user-data-dir`：避免验证过程写脏用户真实配置，同时避免两个实例争抢同一个 Chromium 配置目录；
3. 依次执行验证项、汇总结果、终止所有实例与残留 `mpvnet` 进程。

### 验证项

| 名称 | 脚本 | 验证内容 | 依赖 |
|---|---|---|---|
| `api` | `check-api.js` | `window.electronAPI` 19 个方法是否全部注入、`getPlaybackStatus` / `applyPlaybackSync` IPC 往返、Windows 标题栏覆盖层（实测 `env(titlebar-area-height)` 应等于 `window-chrome.js` 中配置的 40px）、渲染层零错误 | 无 |
| `config` | `check-config.js` | `get-config` / `save-config` IPC 往返、配置是否落到 `<userData>/config.json` 且能被独立 `app-config` 实例读回、页面 reload 后 `#mpvPath` 是否回填、保存的路径失效时是否给出「请重新选择」提示 | 无（userData 由 run-all 隔离提供） |
| `chromium-net` | `check-chromium-net.js` | 真实 Chromium 实现下的 `WebSocket` 收发回环、`fetch` POST + JSON 解析、两个 `RTCPeerConnection` 在本地 loopback 完成 offer/answer 协商并使 `videoparty-sync` DataChannel 打开、真实收发一条 sync 消息 | 无（自建本地 WS / HTTP 探针服务） |
| `playback` | `check-playback.js` | 点击「连接并播放」→ spawn `mpvnet.exe` → 命名管道 IPC → 读到真实标题与时长并刷新到渲染层 | `.env` |
| `lan-sync` | `check-lan-sync.js` | 房主开房（动态端口）→ 观众按 `ip:port` 加入 → SHA-256 校验放行 → `在线: 1` 状态回传 | `.env` + 双实例 |

未配置 `.env` 时，`playback` 与 `lan-sync` 会返回 `SKIPPED` 而非失败。

### 独立运行单个验证项

需自行先启动应用实例并指定 CDP 端口：

```bash
# 启动应用（以打包产物为例）
dist/win-unpacked/VideoParty.exe --remote-debugging-port=9222

# 运行单项
node test/manual/check-api.js 9222
node test/manual/check-chromium-net.js 9222
node test/manual/check-playback.js 9222

# 局域网验证需两个实例
dist/win-unpacked/VideoParty.exe --remote-debugging-port=9222
dist/win-unpacked/VideoParty.exe --remote-debugging-port=9224 --user-data-dir=%TEMP%\vp-audience
node test/manual/check-lan-sync.js 9222 9224
```

### 与 Jest 的分工

| 层 | 工具 | 覆盖范围 |
|---|---|---|
| 业务逻辑 | `npm test`（Jest，纯 Node） | 模块级单元测试、接口契约、真实 MPV 集成测试 |
| 运行时与打包 | `npm run verify:runtime`（CDP，真实 Electron） | Electron API 面、preload、IPC、asar 解析、Chromium 原语、真实端到端链路 |

> 注意：`test/manual/**` 不会被 Jest 收集（`testMatch` 仅匹配 `**/test/**/*.test.js`），因此不影响 `npm test` 的用例数。
