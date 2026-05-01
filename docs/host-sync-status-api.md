# 房主同步状态模块接口文档

## 模块路径
`src/host-sync-status.js`

## 方法

### `createHostStatusReporter(syncServer, sendSyncStatus, getActiveSyncServer?): Function`
创建一个用于房主模式的状态回传函数。

**参数:**
| 名称 | 类型 | 说明 |
|------|------|------|
| syncServer | object | 当前房间绑定的 `SyncServer` 实例 |
| sendSyncStatus | Function | 主进程向渲染层发送同步状态的函数 |
| getActiveSyncServer | Function? | 返回当前仍然有效的 `SyncServer` 实例；默认返回传入的 `syncServer` |

**返回:** `Function` - 可直接挂到 `client-joined` / `client-left` 事件上的回调函数

---

## 行为说明

- 当 `syncServer` 仍然是当前活动房间时，向渲染层发送：

```json
{ "role": "host", "port": 9876, "clients": 2 }
```

- 当房间已关闭、切换或全局 `syncServer` 已失效时，旧事件会被忽略，不再回写过期状态
- 该模块用于避免房间关闭后异步 `client-left` 事件晚到，导致访问空引用或错误恢复到 `host` 状态

---

## 调用位置

- `main.js`
  - 在 `host-room` IPC 处理中创建 reporter
  - 绑定到 `SyncServer` 的 `client-joined` 和 `client-left` 事件
