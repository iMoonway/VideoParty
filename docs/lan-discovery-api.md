# 局域网发现模块接口文档

## 模块路径
`src/lan-discovery.js`

## 类: LANDiscovery (extends EventEmitter)

### 构造函数

#### `new LANDiscovery(options?)`

**参数:**
| 名称 | 类型 | 默认值 | 说明 |
|------|------|--------|------|
| options.port | number | 19876 | 广播端口 |
| options.name | string | os.hostname() | 本设备名称 |
| options.serverPort | number | 0 | 附加的同步服务端端口 |
| options.interval | number | 3000 | 广播间隔（ms） |

---

### 实例方法

#### `startBroadcasting(callback?: Function): void`
开始周期性 UDP 广播。广播消息包含设备名称、IP 和附加端口。

---

#### `stopBroadcasting(): void`
停止广播并关闭广播 socket。

---

#### `startListening(callback?: Function): void`
开始监听 UDP 广播，发现其他 VideoParty 设备。

---

#### `stopListening(): void`
停止监听并关闭 listener socket。

---

#### `stop(callback?: Function): void`
同时停止广播和监听。

---

### 属性

| 名称 | 类型 | 说明 |
|------|------|------|
| broadcasting | boolean | 是否正在广播 |
| listening | boolean | 是否正在监听 |

---

### 事件

| 事件名 | 参数 | 说明 |
|--------|------|------|
| `peer-found` | (peer) | 发现新设备 |

**peer 对象:**
| 字段 | 类型 | 说明 |
|------|------|------|
| name | string | 设备名称 |
| port | number | 附加端口（同步服务端端口） |
| address | string | 来源 IP |
| ts | number | 广播时间戳 |
| addr | string[] | 设备所有 IP 地址 |

---

## 广播消息格式

```json
{
  "magic": "VPARTY01",
  "ts": 1700000000000,
  "name": "MyDevice",
  "port": 9876,
  "addr": ["192.168.1.100", "192.168.48.1"]
}
```

**magic 校验:** 只有 `magic` 为 `VPARTY01` 的消息才会触发 `peer-found` 事件。
