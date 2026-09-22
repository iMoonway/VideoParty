# 文件选择对话框模块接口文档

## 模块路径
`src/file-dialog.js`

## 导出函数

### `buildVideoFileDialogOptions(options?: object): object`
构建影视文件系统选择窗口参数，用于 `dialog.showOpenDialog`。

**参数:**
| 名称 | 类型 | 说明 |
|------|------|------|
| options.defaultPath | string? | 对话框初始目录 |

**返回:**
```javascript
{
  title: string,
  buttonLabel: string,
  properties: ['openFile'],
  filters: Array<{ name: string, extensions: string[] }>,
  defaultPath?: string
}
```

**说明:** `defaultPath` 为空字符串或非字符串时，返回对象不包含该字段。

---

### `buildMPVDirectoryDialogOptions(options?: object): object`
构建 MPV 路径系统选择窗口参数，用于 `dialog.showOpenDialog`。

**参数:** 同 `buildVideoFileDialogOptions`。

**返回:**
```javascript
{
  title: string,
  buttonLabel: string,
  properties: ['openDirectory', 'openFile'],
  filters: Array<{ name: string, extensions: string[] }>,
  defaultPath?: string
}
```

**说明:** `defaultPath` 为空字符串或非字符串时，返回对象不包含该字段。

---

### `extractSelectedPath(dialogResult: { canceled: boolean, filePaths: string[] }): string|null`
从系统文件选择窗口结果中提取首个路径。

**参数:**
| 名称 | 类型 | 说明 |
|------|------|------|
| dialogResult | object | Electron `showOpenDialog` 返回对象 |

**返回:**
- `string`：用户选中的首个路径
- `null`：取消选择、无路径或返回格式非法

---

### `resolveDialogDirectory(selectedPath: string, options?: object): string|null`
由用户选中的路径推导出所在目录，用于作为下次对话框的 `defaultPath`。

**参数:**
| 名称 | 类型 | 说明 |
|------|------|------|
| selectedPath | string | 用户选中的路径 |
| options.stat | Function? | `stat` 实现，默认 `fs.statSync` |

**返回:**
- `string`：目录路径
- `null`：输入非法，或无法推导出目录

**行为说明:**

| 输入 | 返回 |
|------|------|
| 目录（`stat().isDirectory()` 为 true） | 原样返回该目录 |
| 文件 | 该文件所在目录 |
| 路径不存在或无法访问 | 按文件处理，返回其所在目录 |
| 空字符串、非字符串、推导结果为 `.` | `null` |
