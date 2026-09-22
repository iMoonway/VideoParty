# 发布与部署指南

本文档说明如何：

- 将桌面端 Electron 应用打包为 Windows `NSIS` 安装包和 `Portable` 单文件包
- 将 Cloudflare Worker 信令服务部署到线上
- 在 Cloudflare Dashboard 中配置 `VIDEO_PARTY_API_TOKEN`
- 为 Worker 绑定自定义域名

## 1. 打包桌面端

### 前提

- 使用 Windows 环境打包 Windows 产物
- 已安装根项目依赖：

```bash
npm install
```

### 产物类型

- `NSIS` 安装包
  - 适合普通用户安装
  - 产物示例：`VideoParty-Setup-0.2.0.exe`
- `Portable` 单文件包
  - 适合免安装直接分发
  - 产物示例：`VideoParty-Portable-0.2.0.exe`

### 打包命令

```bash
npm run dist:win
```

如果需要分开打包：

```bash
npm run dist:portable
npm run dist:nsis
```

### 当前验证结果

- `npm run pack` 已通过，可生成 `dist/win-unpacked`
- `npm run dist:win` / `npm run dist:portable` / `npm run dist:nsis` 依赖 `electron-builder` 首次从 GitHub 下载 `nsis` 工具链
- 若当前网络无法访问 GitHub 对应 release，打包会卡在下载 `nsis-3.0.4.1.7z`

这种情况下可选：

1. 换到能访问 GitHub 的网络环境后重新执行
2. 预热 `electron-builder` 缓存后再打包
3. 在 CI 或其他联网 Windows 机器上打包

输出目录：

```text
dist/
```

### 说明

- 仓库根目录的 `VideoParty.ico` 会同时用于 Windows 应用可执行文件、桌面/开始菜单快捷方式以及 `NSIS` 安装器图标
- 不要把 `build.win.signAndEditExecutable` 设为 `false`，否则 `Portable` 与应用主 `.exe` 无法写入自定义图标资源
- 当前打包不会内置 `MPV/mpvnet`
- 收件人第一次使用时，仍需自行安装 `mpvnet` 或提供可用的 MPV 目录
- 应用内通过 `MPV 路径` 输入框或“浏览...”按钮指定本地 MPV 路径

## 2. 部署 Worker

在 `worker/` 目录下执行。

### 准备本地配置

- 仓库公开部分只保留模板文件：`worker/wrangler.example.jsonc`
- 首次部署前，将 `worker/wrangler.example.jsonc` 复制为 `worker/wrangler.jsonc`
- `worker/wrangler.jsonc` 是你的本地私有配置，不提交到仓库
- 如果你已经在 Cloudflare Dashboard 中绑定了自定义域名，建议不要在 `worker/wrangler.jsonc` 里再配置 `routes`

建议按下面的边界管理：

需要同步到 Git 的文件：

- `worker/src/**`
- `worker/test/**`
- `worker/package.json`
- `worker/package-lock.json`
- `worker/wrangler.example.jsonc`
- 相关文档

不要同步到 Git 的文件：

- `worker/wrangler.jsonc`
- `worker/.dev.vars*`
- `worker/.wrangler/`
- `worker/node_modules/`
- 真实的 `VIDEO_PARTY_API_TOKEN`
- 你个人账号下的自定义域名、路由、测试环境地址

### 安装依赖

```bash
cd worker
npm install
```

### 登录 Cloudflare

```bash
npx wrangler login
```

### 部署

```bash
npm run deploy
```

如果 `npm run deploy` 提示本地配置和远端配置冲突，通常表示同一类配置同时存在于：

- 本地 `worker/wrangler.jsonc`
- Cloudflare Dashboard 远端配置

最常见的冲突项就是 `routes` / `custom domain`。

推荐只选一个配置源：

1. 自定义域名由 Dashboard 管理：本地 `worker/wrangler.jsonc` 不写 `routes`
2. 自定义域名由 Git 管理：把 `routes` 写进 `worker/wrangler.jsonc`，同时避免在 Dashboard 中再手工维护同一条绑定

对于公开仓库，通常更推荐第 1 种：

- 仓库保留通用 Worker 结构
- 每个部署者在自己本地填自己的 `name`、域名和路由
- Secret 继续通过 `wrangler secret put` 或 Dashboard 配置

部署完成后会得到一个默认地址，通常类似：

```text
https://videoparty-signal.<your-subdomain>.workers.dev
```

## 3. 设置鉴权 Token

可以，支持先部署，再在 Cloudflare Dashboard 里配置 `VIDEO_PARTY_API_TOKEN`。

### 方式 A：Wrangler CLI

```bash
cd worker
npx wrangler secret put VIDEO_PARTY_API_TOKEN
```

输入你要发给客户端使用的 token。

### 方式 B：Cloudflare Dashboard

1. 打开 Cloudflare Dashboard
2. 进入 `Workers & Pages`
3. 选择 `videoparty-signal`
4. 打开 `Settings`
5. 打开 `Variables and Secrets`
6. 新增 Secret：`VIDEO_PARTY_API_TOKEN`
7. 保存并重新部署或等待配置生效

### 客户端如何填写

- `信令服务器地址`
  - 填你的 `workers.dev` 地址或自定义域名地址
- `鉴权 Token`
  - 填 `VIDEO_PARTY_API_TOKEN` 的值
- `房间密码`
  - 可选，留空代表无密码房间

## 4. 绑定自定义域名

可以，支持部署后再绑定自己的域名。

### 在 Cloudflare Dashboard 中绑定

1. 打开 Cloudflare Dashboard
2. 进入 `Workers & Pages`
3. 选择 `videoparty-signal`
4. 打开 `Triggers` 或 `Domains & Routes`
5. 添加 `Custom Domain`
6. 例如绑定：

```text
https://videoparty-api.example.com
```

7. 等待证书和路由生效

如果你采用这种 Dashboard 绑定方式，后续本地 `worker/wrangler.jsonc` 里应继续不写 `routes`，避免下一次 `npm run deploy` 时再次发生冲突。

绑定完成后，桌面端的 `信令服务器地址` 可以直接填写：

```text
https://videoparty-api.example.com
```

## 5. 推荐发布方式

当前阶段建议同时分发两种 Windows 包：

1. `NSIS` 安装包，给普通用户
2. `Portable` 单文件包，给不想安装的用户

并同时附上以下使用说明：

1. 安装或准备本地 `mpvnet`
2. 启动 `VideoParty`
3. 填写 `信令服务器地址`
4. 若启用了鉴权，填写 `鉴权 Token`
5. 若房间启用了密码，填写 `房间密码`
6. 选择本地 `MPV 路径`

## 6. 常见问题

### 可以只发单个 exe 吗？

可以。`Portable` 产物就是单文件 `.exe`，适合直接分发。

### 可以只发安装包吗？

可以。`NSIS` 安装包更适合普通用户。

### 能不能把 MPV 一起打进去？

可以，但当前仓库还没有做这部分集成。现在的打包方案默认不内置 MPV。

### `npm run deploy` 提示和远端配置冲突怎么办？

先检查冲突的是不是 `routes`、`custom domain` 或其他 Dashboard 已托管的绑定。

处理原则：

1. 通用项目配置保留在仓库中，比如 `main`、`durable_objects`、`migrations`、`compatibility_date`
2. 个人或环境相关配置只保留在本地或 Dashboard 中，比如 `worker name`、域名、路由、secret
3. 同一项配置不要同时在 `worker/wrangler.jsonc` 和 Dashboard 中维护
