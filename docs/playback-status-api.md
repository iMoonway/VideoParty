# 播放状态模块接口文档

## 模块路径
`src/playback-status.js`

## 导出函数

### `formatSeconds(seconds: number|string|null): string`
将播放秒数格式化为可展示文本。

**规则:**
- 小于 1 小时：`MM:SS`
- 大于等于 1 小时：`HH:MM:SS`
- 非法输入：`--:--`

---

### `buildProgressText(timePos: number|string|null, duration: number|string|null): string`
构建播放进度展示文案。

**返回示例:**
- `进度: 00:30 / 02:00 (25%)`
- `进度: 00:30 / --:--`
- `进度: --:-- / --:--`

---

### `normalizePlaybackStatus(input?: object): object`
标准化播放状态数据，供通知区域直接渲染。

**输入字段:**
| 名称 | 类型 | 说明 |
|------|------|------|
| connected | boolean? | 是否已连接 MPV，默认 `true` |
| title | string? | 媒体标题 |
| timePos | number/string? | 当前播放秒数 |
| duration | number/string? | 总时长秒数 |

**返回字段:**
| 名称 | 类型 | 说明 |
|------|------|------|
| connected | boolean | 连接状态 |
| title | string\|null | 标准化后的标题 |
| displayTitle | string | 通知区标题文案 |
| timePos | number\|null | 当前播放秒数 |
| duration | number\|null | 总时长秒数 |
| progressText | string | 通知区进度文案 |

---

### `fetchPlaybackStatus(mpvClient: { getProperty: Function }|null): Promise<object>`
从 MPV 客户端读取 `media-title`、`filename`、`path`、`time-pos`、`duration` 并返回标准化结果。

**行为:**
- 客户端不可用时返回 `connected=false`
- 任一属性读取失败时自动降级为 `null`
- 标题优先级：`media-title` > `filename` > `path` 最后一级
- 返回结构与 `normalizePlaybackStatus` 一致

---

## 渲染层使用约定

- 主进程通过 `get-playback-status` IPC 返回该模块结果
- 渲染进程按固定间隔轮询（当前为 3000ms）
- 建议在播放启动成功后立即拉取一次，再进入定时轮询
