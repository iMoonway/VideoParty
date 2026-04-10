# MPV 启动器模块接口文档

## 模块路径
`src/mpv-launcher.js`

## 类: MPVLauncher

### 静态方法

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
  args: string[],     // 启动参数（包含 --pause=yes）
  pipeName: string    // 命名管道路径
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
- 默认附加 `--pause=yes`，播放器启动后保持暂停
- 通过本应用传入 `videoPath` 时，媒体加载后同样保持暂停

**异常:** 如果路径无效或启动失败，抛出 Error
