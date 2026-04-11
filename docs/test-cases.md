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
| 10 | 支持可执行文件路径 | command 为传入可执行文件 | ✅ PASS |

---

## MPV 客户端通信模块测试

**文件:** `test/mpv-client.test.js`

### 测试组: connect

| 编号 | 测试名称 | 预期结果 | 状态 |
|------|----------|----------|------|
| 11 | 成功连接到指定端口 | Promise resolves | ✅ PASS |

### 测试组: sendCommand

| 编号 | 测试名称 | 预期结果 | 状态 |
|------|----------|----------|------|
| 12 | 按 MPV JSON IPC 发送 loadfile | `command` 为数组且包含 request_id | ✅ PASS |
| 13 | 按 MPV JSON IPC 发送 get_property | `command` 为数组且响应可匹配 | ✅ PASS |
| 14 | 接受 error=success 响应 | 返回 MPV data 字段 | ✅ PASS |
| 15 | 处理分片 JSON 响应 | 分片拼接后正确解析 | ✅ PASS |
| 16 | 未连接时拒绝发送命令 | 抛出 "未连接" 错误 | ✅ PASS |

### 测试组: disconnect

| 编号 | 测试名称 | 预期结果 | 状态 |
|------|----------|----------|------|
| 17 | 正确断开连接 | 调用 socket.end() | ✅ PASS |

---

## 文件选择对话框模块测试

**文件:** `test/file-dialog.test.js`

### 测试组: buildVideoFileDialogOptions

| 编号 | 测试名称 | 预期结果 | 状态 |
|------|----------|----------|------|
| 18 | 返回视频文件选择对话框配置 | 包含 openFile 与视频扩展名过滤器 | ✅ PASS |

### 测试组: buildMPVDirectoryDialogOptions

| 编号 | 测试名称 | 预期结果 | 状态 |
|------|----------|----------|------|
| 19 | 返回 MPV 路径选择对话框配置 | 包含 openDirectory/openFile 与可执行文件过滤器 | ✅ PASS |

### 测试组: extractSelectedPath

| 编号 | 测试名称 | 预期结果 | 状态 |
|------|----------|----------|------|
| 20 | 返回首个选中路径 | 返回 filePaths[0] | ✅ PASS |
| 21 | 取消选择时返回 null | 返回 null | ✅ PASS |
| 22 | 空路径数组返回 null | 返回 null | ✅ PASS |
| 23 | 非法输入返回 null | 返回 null | ✅ PASS |

---

## 播放状态模块测试

**文件:** `test/playback-status.test.js`

### 测试组: formatSeconds

| 编号 | 测试名称 | 预期结果 | 状态 |
|------|----------|----------|------|
| 24 | 秒数格式化为 MM:SS | `65` 输出 `01:05` | ✅ PASS |
| 25 | 超过一小时格式化为 HH:MM:SS | `3661` 输出 `01:01:01` | ✅ PASS |
| 26 | 非法输入返回占位符 | 返回 `--:--` | ✅ PASS |

### 测试组: buildProgressText

| 编号 | 测试名称 | 预期结果 | 状态 |
|------|----------|----------|------|
| 27 | 有总时长时显示百分比 | 输出包含 `(xx%)` | ✅ PASS |
| 28 | 无总时长时隐藏百分比 | 输出 `进度: xx / --:--` | ✅ PASS |

### 测试组: normalizePlaybackStatus

| 编号 | 测试名称 | 预期结果 | 状态 |
|------|----------|----------|------|
| 29 | 标准化标题和进度字段 | 标题去空白，进度格式正确 | ✅ PASS |
| 30 | 缺少标题时使用默认文案 | displayTitle 为 `未知影片` | ✅ PASS |

### 测试组: fetchPlaybackStatus

| 编号 | 测试名称 | 预期结果 | 状态 |
|------|----------|----------|------|
| 31 | 客户端不可用时返回未连接状态 | connected 为 false | ✅ PASS |
| 32 | 从客户端读取标题和进度 | 查询媒体与进度属性 | ✅ PASS |
| 33 | media-title 缺失时回退到 filename | displayTitle 使用 filename | ✅ PASS |
| 34 | 属性读取失败时降级为空值 | 进度显示占位符 | ✅ PASS |

---

## 同步服务端模块测试

**文件:** `test/sync-server.test.js`

| 编号 | 测试名称 | 预期结果 | 状态 |
|------|----------|----------|------|
| 35 | 指定端口启动监听 | port > 0, listening = true | ✅ PASS |
| 36 | 客户端连接时触发 client-joined | clientId 为 number | ✅ PASS |
| 37 | 客户端断开时触发 client-left | clientId 为 number | ✅ PASS |
| 38 | 广播消息给其他客户端 | ws2 收到 ws1 的消息 | ✅ PASS |
| 39 | ping 回复 pong | 返回 pong 消息 | ✅ PASS |
| 40 | ping 不广播给其他客户端 | 其他客户端不收到 ping | ✅ PASS |
| 41 | 追踪客户端数量 | 连接/断开后 count 正确 | ✅ PASS |
| 42 | destroy 关闭所有连接 | listening = false | ✅ PASS |
| 43 | 收到消息时触发 message 事件 | data 与发送内容一致 | ✅ PASS |

---

## 同步客户端模块测试

**文件:** `test/sync-client.test.js`

| 编号 | 测试名称 | 预期结果 | 状态 |
|------|----------|----------|------|
| 44 | 连接到同步服务端 | connected = true | ✅ PASS |
| 45 | 断开与服务端的连接 | connected = false | ✅ PASS |
| 46 | 服务端关闭时触发 disconnected | connected = false | ✅ PASS |
| 47 | 发送消息到服务端 | 服务端收到消息 | ✅ PASS |
| 48 | 接收服务端广播消息 | 收到其他客户端的消息 | ✅ PASS |
| 49 | ping/pong 测量延迟 | latency >= 0 | ✅ PASS |
| 50 | 已连接时拒绝重复连接 | 返回 false | ✅ PASS |
| 51 | 未连接时 send 返回 false | 返回 false | ✅ PASS |

---

## 局域网发现模块测试

**文件:** `test/lan-discovery.test.js`

| 编号 | 测试名称 | 预期结果 | 状态 |
|------|----------|----------|------|
| 52 | 在指定端口开始广播 | broadcasting = true | ✅ PASS |
| 53 | 收到广播时触发 peer-found | 包含 name/port/address | ✅ PASS |
| 54 | 停止广播 | broadcasting = false | ✅ PASS |
| 55 | 停止监听 | listening = false | ✅ PASS |
| 56 | 广播消息包含必要字段 | magic/name/port/ts | ✅ PASS |
| 57 | 忽略无效 magic 的消息 | 不触发 peer-found | ✅ PASS |

---

## 测试结果汇总

| 指标 | 数量 |
|------|------|
| 总测试数 | 57 |
| 通过 | 57 |
| 失败 | 0 |
| 跳过 | 0 |

**最后运行时间**: 2026-04-11
