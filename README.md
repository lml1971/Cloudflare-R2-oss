# Cloudflare R2 在线网盘

基于 **Cloudflare Pages Functions + R2** 的网页文件管理器。无需独立服务器：前端页面和 API 由 Cloudflare Pages 承载，文件保存在 R2 存储桶中。

> 本仓库 fork 自 [ljxi/Cloudflare-R2-oss](https://github.com/ljxi/Cloudflare-R2-oss)，原项目基于 [longern/FlareDrive](https://github.com/longern/FlareDrive)。当前版本增加了中文界面、多账号管理和按目录授权。

## 功能

- 浏览目录、按名称搜索、新建文件夹
- 上传文件或整个目录，显示上传进度；大文件自动分片上传
- 下载、复制直链、重命名、复制、移动和删除
- 图片与 MP4 视频缩略图
- 文件预览和下载支持 HTTP Range，便于媒体播放与断点读取
- 通过 OnlyOffice 在线编辑 docx/xlsx/pptx 等常见办公文件，保存后自动回写 R2
- 多账号登录，管理员可在网页中新增、修改和删除账号
- 按目录前缀分配写入权限，也可设置匿名可写目录
- 可选的多存储桶绑定；未单独匹配域名时使用默认 `BUCKET`

## 部署到 Cloudflare Pages

### 1. 创建 R2 存储桶

在 Cloudflare 控制台创建一个 R2 存储桶。

当前代码通过 Pages Functions 访问 R2，**不需要开启存储桶公共访问，也不需要配置旧版教程中的 `PUBURL`**。文件读取由项目自带的 `/raw/*` 路由完成。

### 2. 创建 Pages 项目

1. 在 Cloudflare Pages 中选择“连接到 Git”。
2. 选择本仓库。
3. 框架预设选择 `None`；项目无需前端构建，静态文件直接使用仓库根目录。
4. 保存项目，先不要急于访问，继续完成下面的变量和绑定。

### 3. 配置环境变量

在 Pages 项目的 **Settings → Variables and Secrets** 中，为 Production 添加变量；需要预览环境时，也要为 Preview 单独配置。

| 变量名称 | 示例值 | 作用 |
| --- | --- | --- |
| `admin:请替换为强密码` | `*` | 创建初始管理员；变量名本身包含账号和密码 |
| `user1:请替换为强密码` | `user1/,shared/` | 可选：创建环境变量账号，并授权两个目录 |
| `GUEST` | `public/` | 可选：允许未登录访客在 `public/` 下执行写操作 |

权限规则：

- `*` 表示所有目录，拥有该权限的账号同时是账号管理管理员。
- 多个目录使用英文逗号分隔，例如 `user1/,shared/`。
- 目录按对象 key 的前缀匹配，建议以 `/` 结尾，避免误授权到名称相近的目录。
- 账号权限留空表示没有可写目录，但仍可登录。
- **不需要匿名写入时，不要设置 `GUEST`。** 它不是“允许游客只读”的开关，而会授予匹配目录的上传、修改和删除权限。

部署后仍可在网页的“账号管理”中维护普通账号。新账号保存在 R2 的内部数据中，密码经过 PBKDF2-SHA-256 哈希后存储；环境变量账号仍需回到 Pages 设置中修改。

### 4. 绑定 R2

在 Pages 项目的 **Settings → Functions → R2 bucket bindings** 中添加绑定：

| 设置项 | 值 |
| --- | --- |
| Variable name | `BUCKET` |
| R2 bucket | 第 1 步创建的存储桶 |

Production 和 Preview 的绑定需要分别配置。

### 5. 重新部署并登录

回到 Deployments，对最新部署执行 **Retry deployment**。部署完成后打开 Pages 域名，使用第 3 步设置的管理员账号登录。

### 6. 配置 OnlyOffice 在线编辑（可选）

在线编辑由独立的 OnlyOffice Document Server 提供，Cloudflare Pages 只负责生成编辑器配置，并在保存回调中把新文件写回 R2。

1. 部署 OnlyOffice Document Server（Docker 等方式均可），并在其配置中启用 JWT，记下 JWT Secret。
2. 在 Pages 项目的 **Settings → Variables and Secrets** 中添加变量：

| 变量名称 | 示例值 | 作用 |
| --- | --- | --- |
| `ONLYOFFICE_URL` | `https://doc.example.com` | 文档服务器地址（结尾不要带 `/`），前端从这里加载 `api.js` |
| `ONLYOFFICE_JWT_SECRET` | 与 Document Server 的 JWT Secret 保持一致 | 签发和校验编辑器配置、保存回调令牌 |

3. Document Server 必须能访问 Pages 站点：它会从 `/raw/<文件路径>` 拉取原文件，并向 `/api/onlyoffice/callback` 回传保存结果。
4. 如果站点启用了 Cloudflare Access 等访问保护，需要放行 `/raw/*` 和 `/api/onlyoffice/callback`，否则文档服务器会被拦截。

使用流程：在文件上右键选择“在线编辑”，浏览器打开 `/editor.html`，OnlyOffice 加载完成后即可编辑；保存时 OnlyOffice 把结果 POST 到 `/api/onlyoffice/callback`，Pages Function 校验签名令牌后下载新文件并覆盖 R2 中的原对象。

编辑权限跟随目录写权限：有写权限时以编辑模式打开，只读账号以只读模式打开。保存令牌 24 小时有效，且只对签发时的文件路径生效。仅支持 OnlyOffice 能处理的格式（doc/docx/odt/rtf/txt、xls/xlsx/ods/csv、ppt/pptx/odp 等），其余文件仍只提供预览和下载。

## 权限与隐私说明

这套权限系统主要限制**写入和删除**，并不是完整的私有文件访问控制：

- 未登录用户不能直接列出根目录，但已知路径的目录列表和文件直链仍可访问。
- `/raw/<文件路径>` 不校验登录状态，拿到链接的人即可读取文件。
- 账号没有某个目录的写权限，不代表该目录中的文件对其他人不可见。

因此，不要把当前版本直接用于敏感或私密文件。若需要私有下载、细粒度阅读权限或带有效期的分享链接，应先扩展服务端鉴权。

## 主要路由

| 路由 | 用途 |
| --- | --- |
| `/api/children/*` | 列出目录内容 |
| `/api/write/items/*` | 上传、分片上传、复制和删除 |
| `/api/onlyoffice/config/*` | 生成 OnlyOffice 编辑器配置 |
| `/api/onlyoffice/callback` | 接收 OnlyOffice 保存回调并写回 R2 |
| `/api/users` | 查询当前账号及管理其他账号 |
| `/raw/*` | 读取、预览和下载文件，支持 GET / HEAD 与 Range |

网页登录和写接口使用 HTTP Basic Auth；调用 API 时需要在 `Authorization` 请求头中携带对应凭据。

## 本地开发

项目使用 TypeScript 编写 Pages Functions，前端 Vue 组件在浏览器中加载，不需要单独执行前端构建。

```bash
npm install
npm run dev
```

`npm run dev` 实际执行 `wrangler pages dev . --r2 BUCKET`。本地调试前还需在 Wrangler 支持的环境变量文件中配置登录账号；生产环境的 R2 数据不会因本地启动而自动完成权限初始化。如需在本地测试在线编辑，还要配置 `ONLYOFFICE_URL` 和 `ONLYOFFICE_JWT_SECRET`，并保证 OnlyOffice 能访问到本机页面的公网地址。

## License

[MIT](LICENSE)。保留原项目及本仓库修改部分的版权说明。
