# 播放同步策略 API

本文档描述观众端在收到房主 `sync` 消息后，如何基于时间戳补偿与漂移阈值决定是否执行本地 `seek`。

## 目标

- 减少观众端每秒收到一次 `sync` 后立即绝对 `seek` 造成的周期性卡顿
- 在个人使用和小范围联机场景下，直接利用消息时间戳估算传输延迟
- 当本地进度与目标进度差距较小时，跳过同步以提升播放平滑度

## 模块

### `src/playback-sync.js`

导出：

- `DEFAULT_SYNC_DRIFT_THRESHOLD_SECONDS`
  - 默认值：`0.5`
- `buildPlaybackSyncPlan(syncState, options)`
  - 输入：
    - `syncState`
      - 房主广播的同步消息，常见字段：`timePos`、`paused`、`ts`
    - `options.localTimePos`
      - 观众本地当前播放进度（秒）
    - `options.nowMs`
      - 可选，当前时间戳（毫秒），测试时用于注入稳定时间
    - `options.thresholdSeconds`
      - 可选，自定义漂移阈值；未传时使用默认值 `0.5`
  - 输出：
    - `seekTimePos`
      - 需要执行绝对跳转时返回目标秒数
    - `paused`
      - 需要同步的暂停状态

## 规则

### 播放中延迟补偿

- 当 `paused !== true` 且 `ts` 为有效毫秒时间戳时，目标进度按以下公式计算：

```text
targetTimePos = timePos + max(0, (nowMs - ts) / 1000)
```

- 使用 `max(0, ...)` 避免本地时钟略早于房主时产生负延迟补偿

### 暂停状态

- 当 `paused === true` 时，不叠加时间戳延迟补偿
- 暂停消息仍会继续同步 `paused` 状态

### 漂移阈值

- 当 `abs(targetTimePos - localTimePos) < thresholdSeconds` 时，不执行 `seek`
- 当本地进度未知时，直接对目标进度执行 `seek`

## 主进程接入

- `main.js` 的 `applySyncFromHost()` 在执行同步前会先读取一次本地 `time-pos`
- 再调用 `buildPlaybackSyncPlan()` 决定是否发送：
  - `seek absolute`
  - `set_property pause`

## 当前约束

- 当前仍是“阈值内忽略、阈值外绝对跳转”的简化策略
- 当前未实现基于 RTT 的单向延迟估算
- 当前未实现变速纠偏；若漂移超过阈值，仍会直接 `seek`
