# 测试用例文档

## MPV 启动器模块测试

**文件:** `test/mpv-launcher.test.js`

### 测试组: validatePath

| 编号 | 测试名称 | 预期结果 | 状态 |
|------|----------|----------|------|
| 1 | 拒绝空路径 | 返回 false | ✅ PASS |
| 2 | 拒绝非字符串类型 | 返回 false | ✅ PASS |
| 3 | 拒绝不存在的路径 | 返回 false | ✅ PASS |
| 4 | 拒绝不包含 mpvnet.exe 的路径 | 返回 false | ✅ PASS |

### 测试组: buildMPVCommand

| 编号 | 测试名称 | 预期结果 | 状态 |
|------|----------|----------|------|
| 5 | 正确构建启动命令（有视频） | 包含 mpvnet.exe、命名管道 IPC 参数、视频路径和 pipeName | ✅ PASS |
| 6 | 正确处理无视频文件 | 包含 mpvnet.exe 和命名管道 IPC 参数，pipeName 格式正确 | ✅ PASS |
| 7 | 使用 --no-terminal 参数 | args 包含 --no-terminal | ✅ PASS |

---

## MPV 客户端通信模块测试

**文件:** `test/mpv-client.test.js`

### 测试组: connect

| 编号 | 测试名称 | 预期结果 | 状态 |
|------|----------|----------|------|
| 8 | 成功连接到指定端口 | Promise resolves | ✅ PASS |

### 测试组: sendCommand

| 编号 | 测试名称 | 预期结果 | 状态 |
|------|----------|----------|------|
| 9 | 正确发送 loadfile 命令 | 包含正确的 JSON 格式 | ✅ PASS |
| 10 | 正确发送 get_property 命令 | 包含正确的 JSON 格式 | ✅ PASS |
| 11 | 未连接时拒绝发送命令 | 抛出 "未连接" 错误 | ✅ PASS |

### 测试组: disconnect

| 编号 | 测试名称 | 预期结果 | 状态 |
|------|----------|----------|------|
| 12 | 正确断开连接 | 调用 socket.end() | ✅ PASS |

---

## 文件选择对话框模块测试

**文件:** `test/file-dialog.test.js`

### 测试组: buildVideoFileDialogOptions

| 编号 | 测试名称 | 预期结果 | 状态 |
|------|----------|----------|------|
| 13 | 返回视频文件选择对话框配置 | 包含 openFile 与视频扩展名过滤器 | ✅ PASS |

### 测试组: buildMPVDirectoryDialogOptions

| 编号 | 测试名称 | 预期结果 | 状态 |
|------|----------|----------|------|
| 14 | 返回 MPV 目录选择对话框配置 | 包含 openDirectory | ✅ PASS |

### 测试组: extractSelectedPath

| 编号 | 测试名称 | 预期结果 | 状态 |
|------|----------|----------|------|
| 15 | 返回首个选中路径 | 返回 filePaths[0] | ✅ PASS |
| 16 | 取消选择时返回 null | 返回 null | ✅ PASS |
| 17 | 空路径数组返回 null | 返回 null | ✅ PASS |
| 18 | 非法输入返回 null | 返回 null | ✅ PASS |

---

## 测试结果汇总

| 指标 | 数量 |
|------|------|
| 总测试数 | 18 |
| 通过 | 18 |
| 失败 | 0 |
| 跳过 | 0 |

**最后运行时间**: 2026-04-09
