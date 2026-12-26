# Cloudflare R2 在线网盘

基于 **Cloudflare Pages Functions + R2** 的网页文件管理器。无需独立服务器：前端页面和 API 由 Cloudflare Pages 承载，文件保存在 R2 存储桶中。

> 本仓库 fork 自 [ljxi/Cloudflare-R2-oss](https://github.com/ljxi/Cloudflare-R2-oss)，原项目基于 [longern/FlareDrive](https://github.com/longern/FlareDrive)。当前版本增加了中文界面、多账号管理和按目录授权。

## 功能

- 浏览目录、按名称搜索、新建文件夹
- 上传文件或整个目录，显示上传进度；大文件自动分片上传
- 下载、复制直链、重命名、复制、移动和删除
- 图片与 MP4 视频缩略图
- 文件预览和下载支持 HTTP Range，便于媒体播放与断点读取
- 文本类文件（txt/md/csv/json/代码等）与 xlsx/xls 表格在线编辑，保存后自动回写 R2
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

### 6. 在线编辑说明（可选）

在线编辑完全在浏览器中完成，不需要额外部署服务：

- 文本类文件：`txt`、`md`、`csv`、`json`、`xml`、`html`、`css`、`js`/`ts`、`yml`、`ini`、日志、常见代码文件等，直接在编辑器中修改并保存；Markdown 支持预览。
- 表格文件：`xlsx`、`xls`、`xlsm` 以网格方式编辑，支持多工作表切换、单元格修改和保存。
- 保存写回原文件，使用 `/api/write/items/*` 接口，因此需要登录并拥有该文件所在目录的写权限。
- 表格编辑使用浏览器端 SheetJS，数据、公式和合并单元格会尽量保留，但部分样式/格式在另存时可能丢失；带宏的 `xlsm` 保存后宏会丢失。
- `docx`、`pptx` 等二进制 Office 文件暂不支持在线编辑，仍只能下载后用本地软件编辑。

在线编辑入口在文件右侧三点菜单或右键菜单的“在线编辑”；保存成功后文件列表会自动刷新。

## 权限与隐私说明

这套权限系统主要限制**写入和删除**，并不是完整的私有文件访问控制：

- 未登录用户不能直接列出根目录，但已知路径的目录列表和文件直链仍可访问。
- `/raw/<文件路径>` 不校验登录状态，拿到链接的人即可读取文件。
- 账号没有某个目录的写权限，不代表该目录中的文件对其他人不可见。

因此，不要把当前版本直接用于敏感或私密文件。若需要私有下载、细粒度阅读权限或带有效期的分享链接，应先扩展服务端鉴权。

### 选择性放行直链（链接保持不变）

`/raw/*` 默认公开。若只想让特定调用方读取某些路径，可在 Pages 环境变量中配置，直链地址本身无需改动：

| 变量名称 | 示例值 | 作用 |
| --- | --- | --- |
| `RAW_PROTECTED` | `数据库/,private/` | 需要限制的路径前缀或完整路径，多个用英文逗号分隔，`*` 表示全部；不配置则完全保持公开 |
| `RAW_TOKEN` | 随机长字符串 | 请求头 `X-Raw-Token` 与之一致时放行，适合能自定义请求头的客户端 |
| `RAW_ALLOW_UA` | `MyApp/1.0,okhttp` | User-Agent 包含任一关键字时放行，不区分大小写 |
| `RAW_ALLOW_REFERER` | `wj.lmlcyp.ccwu.cc,https://example.com` | Referer 主机匹配（含子域），或以 `http(s)://` 开头的完整前缀匹配 |
| `RAW_ALLOW_IPS` | `1.2.3.4,10.0.0.0/8` | 来源 IP 白名单，支持单个 IPv4 或 CIDR |

规则按“令牌 → IP → UA → Referer → 登录账号”依次匹配，命中任意一条即放行；全部未命中返回 401，并带 `WWW-Authenticate`，浏览器可凭网页账号登录后继续访问。命中 `RAW_PROTECTED` 的响应不会被 CDN 缓存。

例如只保护 `数据库/builtin.txt`，并只放行自家应用：设置 `RAW_PROTECTED=数据库/`、`RAW_ALLOW_UA=MyApp`，应用请求 `https://<域名>/raw/数据库/builtin.txt` 时带上对应 UA 即可，其他客户端和浏览器直链会被拒绝。

注意：`RAW_ALLOW_UA`、`RAW_ALLOW_REFERER`、`RAW_ALLOW_IPS` 都可能被伪造或随网络变化，适合挡爬虫和热链，不等同于强鉴权；需要可靠校验时使用 `RAW_TOKEN` 请求头。

## 主要路由

| 路由 | 用途 |
| --- | --- |
| `/api/children/*` | 列出目录内容 |
| `/api/write/items/*` | 上传、分片上传、复制和删除 |
| `/api/users` | 查询当前账号及管理其他账号 |
| `/raw/*` | 读取、预览和下载文件，支持 GET / HEAD 与 Range |

网页登录和写接口使用 HTTP Basic Auth；调用 API 时需要在 `Authorization` 请求头中携带对应凭据。

## 本地开发

项目使用 TypeScript 编写 Pages Functions，前端 Vue 组件在浏览器中加载，不需要单独执行前端构建。

```bash
npm install
npm run dev
```

`npm run dev` 实际执行 `wrangler pages dev . --r2 BUCKET`。本地调试前还需在 Wrangler 支持的环境变量文件中配置登录账号；生产环境的 R2 数据不会因本地启动而自动完成权限初始化。

## License

[MIT](LICENSE)。保留原项目及本仓库修改部分的版权说明。
