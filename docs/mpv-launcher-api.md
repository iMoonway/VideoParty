# MPV 启动器模块接口文档

## 模块路径
`src/mpv-launcher.js`

## 类: MPVLauncher

### 静态方法

#### `terminate(processHandle: ChildProcess, timeoutMs?: number): Promise<boolean>`
终止 MPV 子进程（用于房间关闭或重连前清理）

**参数:**
| 名称 | 类型 | 说明 |
|------|------|------|
| processHandle | ChildProcess | MPV 子进程句柄 |
| timeoutMs | number? | 等待退出超时（毫秒），默认 2000 |

**返回:** `Promise<boolean>` - 终止是否成功（进程已退出也视为成功）

**说明:** 在 Windows 下会尝试 `taskkill /T /F` 终止进程树，避免残留子进程

---

#### `validatePath(mpvPath: string): boolean`
验证 MPV 路径是否合法（支持目录路径或 mpvnet.com/mpvnet.exe 文件路径）

**参数:**
| 名称 | 类型 | 说明 |
|------|------|------|
| mpvPath | string | MPV 播放器目录路径，或 mpvnet.com/mpvnet.exe 文件路径 |

**返回:** `boolean` - 路径是否有效

---

#### `buildMPVCommand(mpvPath: string, videoPath?: string): object`
构建 MPV 启动命令

**参数:**
| 名称 | 类型 | 说明 |
|------|------|------|
| mpvPath | string | MPV 目录路径，或 mpvnet.com/mpvnet.exe 文件路径 |
| videoPath | string? | 视频文件路径（可选） |

**返回:**
```javascript
{
  command: string,    // MPV 可执行文件路径
  args: string[],     // 启动参数（包含 --pause/--keep-open 等控制项）
  pipeName: string    // 命名管道路径（格式: \\.\pipe\mpvsocket-<timestamp>-<pid>-<randomHex>）
}
```

---

#### `launch(mpvPath: string, videoPath?: string): Promise<{ process: ChildProcess, pipeName: string }>`
启动 MPV 播放器

**参数:**
| 名称 | 类型 | 说明 |
|------|------|------|
| mpvPath | string | MPV 目录路径，或 mpvnet.com/mpvnet.exe 文件路径 |
| videoPath | string? | 视频文件路径（可选） |

**返回:** `Promise<{ process: ChildProcess, pipeName: string }>` - 包含 MPV 子进程对象和命名管道路径

**启动策略:**
- 默认附加 `--process-instance=multi`，强制每次启动创建独立的 `mpv.net` 进程，避免多个 VideoParty 实例复用同一播放器窗口
- 默认附加 `--pause=yes`，播放器启动后保持暂停
- 通过本应用传入 `videoPath` 时，媒体加载后同样保持暂停
- 默认附加 `--keep-open=yes` 与 `--keep-open-pause=yes`，播放结束后保持暂停状态
- 默认同时附加 `--auto-load-folder=no` 与 `--autocreate-playlist=no`，避免自动加载同目录其他视频形成隐式播放列表
- 启动程序优先选择 `mpvnet.exe`（即使目录内也存在 `mpvnet.com`），以便后续可可靠关闭进程

**异常:** 如果路径无效或启动失败，抛出 Error
