# VideoParty 局域网同步 PoC

验证局域网同步的三个核心技术点：UDP 广播发现、WebSocket 通信、端到端延迟。

## 文件说明

| 文件 | 用途 |
|------|------|
| `udp-broadcaster.js` | UDP 广播发送端（模拟设备广播自身） |
| `udp-listener.js` | UDP 广播监听端（模拟发现其他设备） |
| `ws-server.js` | WebSocket 同步服务端（模拟房主） |
| `ws-client.js` | WebSocket 客户端（模拟观众，含延迟测试） |

## 前置条件

- Node.js >= 18（无需额外依赖，使用原生模块）
- Windows 防火墙可能弹出授权提示，需要允许 Node.js 访问网络

## 验证 1：UDP 广播发现

**目标：** 验证两台设备能否通过 UDP 广播互相发现。

**终端 A（设备 A）：**
```bash
node test/poc/udp-broadcaster.js MyDevice 9876
```

**终端 B（设备 B）：**
```bash
node test/poc/udp-listener.js
```

**预期结果：** 终端 B 每隔 2 秒输出设备 A 的信息（名称、IP、延迟）。

> 注意：同一台机器上也可以测试，开两个终端窗口即可。

## 验证 2：WebSocket 通信 + 延迟测试

**目标：** 验证客户端能连接服务端，并测量往返延迟。

**终端 A（房主/服务端）：**
```bash
node test/poc/ws-server.js 9876
```

**终端 B（观众/客户端）：**
```bash
node test/poc/ws-client.js 127.0.0.1 9876 Client-A
```

> 如在不同机器上测试，将 `127.0.0.1` 替换为房主的局域网 IP。

**预期结果：**
- 客户端每秒发送一次 ping
- 服务端回复 pong
- 客户端打印每次往返延迟
- Ctrl+C 退出时输出延迟统计（P50/P95/P99）

**多客户端测试：** 再开一个终端：
```bash
node test/poc/ws-client.js 127.0.0.1 9876 Client-B
```
客户端 A 的 ping 消息会被服务端广播给客户端 B（验证广播能力）。

## 验证 3：跨机器测试

1. 确保两台机器在同一局域网
2. 在设备 A 上同时运行 broadcaster 和 ws-server
3. 在设备 B 上运行 listener 发现设备 A
4. 在设备 B 上运行 ws-client 连接设备 A 的 IP

```bash
# 设备 A
node test/poc/udp-broadcaster.js Alice-PC 9876
node test/poc/ws-server.js 9876

# 设备 B
node test/poc/udp-listener.js
node test/poc/ws-client.js <设备A的IP> 9876 Bob-PC
```

## 成功标准

| 指标 | 通过标准 |
|------|---------|
| UDP 广播 | 能发现对方 IP |
| WebSocket 连接 | 连接成功、能双向通信 |
| 局域网延迟 | P95 < 50ms |
| 同机器延迟 | P95 < 10ms |

## 端口说明

| 端口 | 协议 | 用途 |
|------|------|------|
| 19876 | UDP | 广播发现 |
| 9876 | TCP/WS | 同步通信 |

## 已知风险

1. **Windows 防火墙** 可能拦截 UDP 广播和 TCP 监听，需要授权
2. **多网卡环境** 广播可能走错网卡，需要选择正确的网络接口
3. 某些路由器可能**禁用 UDP 广播**，此场景下需退化为手动输入 IP
