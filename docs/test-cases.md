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

---

## 房主状态回传模块测试

**文件:** `test/host-sync-status.test.js`

| 编号 | 测试名称 | 预期结果 | 状态 |
|------|----------|----------|------|
| 79 | 活动房间客户端数量变化时发送 host 状态 | role/port/clients 正确回传 | ✅ PASS |
| 80 | 房间关闭后旧 client-left 事件不访问失效 syncServer | 不抛异常且不发送状态 | ✅ PASS |

---

## 测试环境配置模块测试

**文件:** `test/test-env.test.js`

| 编号 | 测试名称 | 预期结果 | 状态 |
|------|----------|----------|------|
| 81 | 环境变量优先于 .env 文件 | 不读取 `.env` 即返回环境变量 | ✅ PASS |
| 82 | 从项目根目录 .env 读取配置 | 返回根目录 `.env` 中的测试路径 | ✅ PASS |
| 83 | .env 缺失时返回空配置 | mpvPath/videoPath 均为 null | ✅ PASS |
| 84 | 仅在路径都存在时运行集成测试 | shouldRunIntegration 正确判断 | ✅ PASS |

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

---

## 测试结果汇总

| 指标 | 数量 |
|------|------|
| 总测试数 | 106 |
| 通过 | 106 |
| 失败 | 0 |
| 跳过 | 0 |

**最后运行时间**: 2026-04-30

**最后验证环境**: Windows / Electron 开发环境（真实 MPV 集成测试与局域网联机验证通过）
