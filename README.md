# @npora/create-admin

创建 Vue 或 React 的 TypeScript 纯净后台项目，内置登录、动态菜单、权限、系统管理和操作审计。支持搜索可访问的菜单，并在本机设置主题色、菜单布局和页签风格。

[![操作演示 GIF，展示登录、首页、用户管理和操作审计](https://raw.githubusercontent.com/npora/admin-template/main/docs/showcase/overview.gif)](https://vue.npora.live)

[Npora 官网](https://www.npora.live/) · [Vue 在线演示](https://vue.npora.live/) · [React 在线演示](https://react.npora.live/) · [Request 控制台](https://request.npora.live/zh-cn/playground/)

两套在线演示共用 API 和 D1 数据库，请勿写入真实信息。公开账号为 `admin`，密码为 `123456`。生成的项目连接你自己的后端，登录时请使用该后端创建的账号。

## 快速开始

推荐使用 Node.js 24（24.11 及以上）。生成器与 Vue、React 模板支持相同的 Node.js 版本范围 `^22.18.0 || >=24.11.0`。如果当前使用 Node.js 23，请先切换版本。

```sh
npx @npora/create-admin@latest my-admin
cd my-admin
```

在终端选择 `1`（Vue，默认）或 `2`（React）。省略 `my-admin` 时，终端会先询问项目名称。生成器只创建纯净版项目，依赖安装和后端配置由你控制。

| 框架 | 选择参数 | 技术栈 | 默认开发地址 |
| --- | --- | --- | --- |
| Vue | `--framework vue` | Vue 3、Element Plus、Pinia | http://localhost:8000 |
| React | `--framework react` | React、Ant Design | http://localhost:9000 |

### 请求层

1.3.0 版的 Vue 和 React 模板都声明 `@npora/request` 为 `^2.1.2`，随附的 `package-lock.json` 锁定 2.1.2。使用 `npm ci` 会安装锁定版本。生成器保留所选模板的依赖声明和锁文件。使用 `--ref` 或 `--template-dir` 时，依赖版本跟随指定的模板。

新增业务接口时，把请求函数放在 `src/api/modules/`，复用 `src/api/client.ts` 的请求客户端。查询参数和 JSON 请求体分别使用 `query` 与 `json`。具体参数见 [Request API 文档](https://request.npora.live/zh-cn/api/)。

### 接入后端并启动

1. 按生成项目的 `database/mysql/README.md` 初始化或升级数据库。参考[共享接口契约](https://github.com/npora/admin-template/blob/v1.3.0/docs/api.md)和[后端接入指南](https://www.npora.live/api-guide/)准备登录、菜单和权限接口。模板包含前端和 MySQL 脚本，后端服务需单独运行。
2. 检查 `.env.development` 中的 `VITE_API_URL`，默认指向 `http://localhost:8080`。1.3.0 的两套模板默认保留 `/api`，登录请求转发到 `http://localhost:8080/api/auth/login`。如果后端使用 `/auth/login`，在 `.env.development.local` 中设置 `VITE_API_STRIP_PREFIX=true` 并重启开发服务器。
3. 在项目目录中使用自己的包管理器安装依赖并启动。以下示例使用 npm。

```sh
npm ci
npm run dev
```

上线前运行 `npm run check:all` 和 `npm run build`，将 `dist/` 部署到静态服务器，并配置同源 `/api` 转发和前端路由回退。

## 页面缓存和版本更新

Vue 和 React 都按需加载页面。在项目的 `.env` 中调整以下设置后重新构建。

| 配置项 | 默认值 | 作用 |
| --- | --- | --- |
| `VITE_PAGE_CACHE_LIMIT` | `10` | 最多保留 10 个启用 `keepAlive` 的非活动页面实例。超出时先释放最久未使用的实例，保留页签。设为 `0` 可关闭非活动页面缓存。 |
| `VITE_PWA_ENABLED` | `true` | 生产环境检测新版，用户确认后才刷新。设为 `false` 即可关闭版本检查。 |

版本检查不会预下载所有页面或缓存业务接口。主要编辑表单离开前会提示确认，草稿不会持久化。部署时建议至少保留上一版带哈希的 JS 和 CSS，让暂缓更新的标签页继续加载资源。

## 项目诊断

从 1.2.0 起，安装依赖并启动后端后，可在可信的项目根目录运行以下命令。

```sh
npx @npora/create-admin@1.3.0 doctor
```

命令检查 Node.js、直接依赖和开发代理配置，默认向 `http://localhost:8080/api/auth/session` 发送一次无凭据 GET 请求。请求不跟随重定向，4 秒超时。检查失败时命令返回非零退出码。

| 诊断结果 | 下一步 |
| --- | --- |
| HTTP 401 或 403 | 匿名会话检查通过。再用自己的后端账号测试登录、刷新和动态菜单。 |
| HTTP 404 | 核对代理目标与路径前缀。Vue 和 React 均在设置 `VITE_API_STRIP_PREFIX=true` 时检查 `/auth/session`，默认检查 `/api/auth/session`。 |
| 连接失败或超时 | 确认后端已运行，检查 `VITE_API_URL` 和端口。 |

若项目名称就是 `doctor`，使用 `npx @npora/create-admin@1.3.0 doctor --yes` 创建。

## 模板来源与校验

同版本默认远程模板会在写入项目前比对随生成器分发的 SHA-256 内容摘要。网络临时失败最多重试两次，校验失败立即退出。其他标签、分支和本地模板仅检查目录结构和必要文件，请仅使用可信来源。

## 命令行参数

默认下载与生成器版本相同的模板标签。需要固定版本并跳过交互时，按框架任选一条命令。

```sh
npx @npora/create-admin@1.3.0 my-vue-admin --yes
npx @npora/create-admin@1.3.0 my-react-admin --framework react --yes
```

| 参数 | 用途 |
| --- | --- |
| `[project-name]` | 新项目目录名，例如 `my-admin`。使用小写字母或数字开头，不传路径或已有目录。 |
| `--framework vue` 或 `--framework react` | 直接选择框架。 |
| `-y`、`--yes` | 跳过交互。未提供项目名时使用 `nova-admin-app`，未指定框架时使用 Vue。 |
| `--ref <ref>` | 指定远程模板标签或分支，例如 `--ref v1.3.0`。 |
| `--template-dir <directory>` | 从本地目录读取模板，跳过远程下载。请指定与本地源码一致的框架。 |
| `--preset starter` | 兼容旧命令，仅支持纯净版。 |
| `-h`、`--help` | 查看命令帮助和在线资源。 |
| `-V`、`--version` | 查看生成器版本。 |

生成器不再接收 `--api-url`，也不提供 `--demo`。请在生成后设置开发代理，体验公开演示可使用页首链接。

## 账号与权限

- 在个人中心查看活跃会话，撤销单个其他会话或退出全部其他会话。
- 在用户管理预览指定用户生效的菜单与按钮权限，查看角色或继承来源。
- 获得授权的管理员可查询和撤销指定用户的会话，撤销结果可在操作审计日志中查询。
- 登录后访问未获授权的内置系统管理页会显示 403，并提供返回首页的入口。

Vue 与 React 纯净版均需自有后端提供相应接口。按生成项目 `database/mysql/README.md` 初始化或增量升级。Google Authenticator 默认关闭。

## 使用文档

- [应用设置、菜单搜索与缓存](https://github.com/npora/admin-template/blob/main/docs/development.md#本地偏好与缓存)
- [登录、首页和系统管理截图](https://github.com/npora/admin-template/tree/main/docs/showcase) · [会话管理与权限预览](https://github.com/npora/admin-template/blob/main/docs/account-management.md)
- [接口契约](https://github.com/npora/admin-template/blob/main/docs/api.md) · [接入自有后端](https://github.com/npora/admin-template/blob/main/docs/backend-replacement.md)
- [Vue 与 React 共用的数据库指南](https://www.npora.live/database/) · [Go 和 Node.js 示例 API 接入指南](https://www.npora.live/api-guide/)
- [MySQL 初始化与迁移](https://github.com/npora/admin-template/tree/main/database/mysql) · [登录与验证器设置](https://github.com/npora/admin-template/blob/main/docs/authentication.md)
- [Vue 模板源码](https://github.com/npora/admin-template) · [React 模板源码](https://github.com/npora/admin-template-react) · [变更记录](CHANGELOG.md) · [许可证](LICENSE)
