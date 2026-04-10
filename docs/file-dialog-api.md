# 文件选择对话框模块接口文档

## 模块路径
`src/file-dialog.js`

## 导出函数

### `buildVideoFileDialogOptions(): object`
构建影视文件系统选择窗口参数，用于 `dialog.showOpenDialog`。

**返回:**
```javascript
{
  title: string,
  buttonLabel: string,
  properties: ['openFile'],
  filters: Array<{ name: string, extensions: string[] }>
}
```

---

### `buildMPVDirectoryDialogOptions(): object`
构建 MPV 路径系统选择窗口参数，用于 `dialog.showOpenDialog`。

**返回:**
```javascript
{
  title: string,
  buttonLabel: string,
  properties: ['openDirectory', 'openFile'],
  filters: Array<{ name: string, extensions: string[] }>
}
```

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
