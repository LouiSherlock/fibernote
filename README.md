# 云笺 · Fibernote

> 记录灵感，让想法有迹可循。

云笺是一个面向个人使用的云端 Markdown 笔记应用。它提供文件夹与标签整理、全文搜索、回收站、只读分享链接，以及基于 Astryx 设计系统的响应式界面。

## 功能

- **Markdown 笔记**：CodeMirror 编辑器、编辑/预览切换、格式工具栏、KaTeX 数学公式、Mermaid 流程图。
- **AI 助手**：顶栏入口、右侧对话面板、当前笔记作为上下文、模型可切换；AI 会话独立于笔记，按账号保存历史会话列表（消息、附件与图片记录），支持新建会话、切换历史和删除会话；支持上传 Markdown / TXT / Word（.docx）与 PNG / JPEG / WebP 图片，Word 在服务端转换为 Markdown（图片会被忽略），图片存 Neon Object Storage 并以 7 天签名链接提供给视觉模型（SigV4 预签名上限），历史会话加载时按存储 key 重新签名。
- **整理与检索**：文件夹、标签、标题/正文搜索、回收站恢复与永久删除。
- **只读分享**：公开链接或密码保护、自定义链接后缀、有效期设置、解锁会话、分享接口限流。
- **导出**：导出 Markdown 或 PDF，支持复制 Markdown 内容。
- **多端体验**：桌面三栏布局、移动端单栏布局、自适应弹层、可调整侧边栏、笔记列表与 AI 面板宽度、编辑器放大模式。
- **主题与外观**：云笺 / 宣纸 / 夜航 / 桃夭四套 Astryx 主题，每套都支持浅色 / 深色 / 跟随系统；颜色、圆角、字体、动效与控件形状随主题变化。
- **账号与安全**：Better Auth 邮箱密码登录，分享密码使用 scrypt 哈希，解锁凭证带签名与有效期。

## 技术栈

| 领域 | 技术 |
| --- | --- |
| 框架 | Next.js 16（App Router、Cache Components、React Compiler） |
| UI | React 19、Astryx Design System、Tailwind CSS 4 |
| 状态与数据 | TanStack Query、Zustand、React Hook Form、Zod |
| 编辑器 | CodeMirror 6、react-katex、Mermaid |
| 数据库 | Neon PostgreSQL、Drizzle ORM |
| 认证 | Better Auth（邮箱 + 密码） |
| 导出 | Markdown 文件、html2pdf.js |
| 测试 | Vitest |

## 快速开始

### 环境要求

- Node.js **22.13+**
- npm
- 一个 Neon PostgreSQL 数据库

### 1. 安装依赖

```bash
npm install
```

### 2. 配置环境变量

在项目根目录创建 `.env.local`（或 `.env`），填入：

```dotenv
# 数据库连接（运行时使用连接池地址）
DATABASE_URL_POOLED=postgresql://user:password@host/db?sslmode=require

# 数据库迁移使用的直连地址（可选，未设置时回退到 DATABASE_URL_POOLED）
DATABASE_URL=postgresql://user:password@host/db?sslmode=require

# Better Auth
BETTER_AUTH_SECRET=replace-with-a-long-random-secret
BETTER_AUTH_URL=http://localhost:3000

# AI 助手（OpenAI 兼容提供方）
PROVIDER_BASE_URL=https://opencode.ai/inference/go/openai/v1
PROVIDER_API_KEY=replace-with-your-provider-key
# 可选：默认模型与模型白名单（英文逗号分隔）
# PROVIDER_MODEL=deepseek-v4.1-flash
# PROVIDER_MODELS=deepseek-v4.1-flash,deepseek-v4-pro
# 可选：提供方会话标识，未设置时每个服务进程自动生成
# PROVIDER_SESSION=
```

说明：

- `BETTER_AUTH_SECRET` 建议使用随机长字符串，例如 `openssl rand -base64 32`。
- `BETTER_AUTH_URL` 必须指向应用的公开地址；生产环境用于生成分享链接和认证回调。
- 数据库连接使用 `@neondatabase/serverless`，请使用 Neon 提供的 PostgreSQL 连接串。

### 3. 初始化数据库

```bash
npm run db:migrate
```

如果修改了 `src/db` 中的表结构：

```bash
npm run db:generate
npm run db:migrate
```

### 4. 启动开发服务器

```bash
npm run dev
```

打开 [http://localhost:3000](http://localhost:3000)，注册账号后即可开始使用。

## 常用脚本

| 命令 | 说明 |
| --- | --- |
| `npm run dev` | 启动开发服务器 |
| `npm run build` | 生产构建 |
| `npm run start` | 启动生产服务器 |
| `npm run lint` | ESLint 检查 |
| `npm test` | 运行全部 Vitest 测试 |
| `npx tsc --noEmit` | TypeScript 类型检查 |
| `npm run theme:build` | 重新生成 Astryx 主题产物 |
| `npm run db:generate` | 根据 schema 生成 Drizzle 迁移 |
| `npm run db:migrate` | 应用数据库迁移 |
| `npm run db:studio` | 打开 Drizzle Studio |
| `npm run db:push` | 直接同步 schema 到数据库（开发用） |

运行单个测试文件：

```bash
npm test -- src/lib/share-link.test.ts
```

## 目录结构

```text
src/
├─ app/
│  ├─ (auth)/login/          # 登录与注册
│  ├─ (dashboard)/           # 笔记工作区（文件夹、标签、回收站）
│  ├─ share/[token]/         # 公开分享页
│  └─ api/                   # Route Handlers（笔记、分享、认证等）
├─ components/
│  ├─ notes/                 # 编辑器、列表、侧边栏、对话框
│  ├─ forms/                 # 登录页与认证表单
│  ├─ share/                 # 分享页视图
│  ├─ common/                # 自适应弹层等通用组件
│  └─ theme/                 # 主题与外观切换
├─ db/                       # Drizzle 表结构
├─ hooks/                    # 数据查询与变更 hooks
├─ lib/                      # 服务端/客户端共享逻辑
├─ themes/                   # 本地 Astryx 主题（fibernote / parchment / midnight / blossom）
└─ astryx-themes.ts          # 生成的 Astryx 主题注册模块

drizzle/                     # 数据库迁移与快照
public/fonts/                # 本地中文字体
docs/                        # 项目说明
```

## 数据与分享

- 侧边栏文件夹分组顶部提供「全部笔记」视图，汇总所有文件夹中的笔记。
- 每个账号拥有一个「默认笔记」文件夹（原「默认文件夹」），默认笔记不可删除或重命名。
- 分享支持三种状态：关闭、公开、密码保护。
- 分享链接支持有效期与自定义后缀；过期后分享页会自动刷新一次并展示过期提示。
- 分享密码使用 scrypt 哈希保存；解锁后通过短期签名 token 访问正文。
- 分享读取与解锁接口带有限流保护。

## 主题与设计系统

项目使用 Astryx 设计系统，内置八套主题，除哥特仅提供深色模式外，其余均提供浅色与深色模式，可在主题选择界面中切换。颜色之外，圆角、字体、动效与控件形状也随主题变化：

| 主题 | 风格 |
| --- | --- |
| `fibernote`（云笺，默认） | 抹茶绿与暖白，沿用 Matcha 的胶囊控件与本地中文字体 |
| `parchment`（宣纸） | 米黄纸面与墨色强调，衬线标题，轻微圆角 |
| `midnight`（夜航） | 深蓝冷调，圆角矩形控件，更大的字号跳度与更慢的动效 |
| `blossom`（桃夭） | 柔粉与梅子色，胶囊按钮与柔和阴影 |
| `butter`（黄油） | 奶油黄与柔和控件 |
| `neutral`（中性） | 克制暖灰，内容优先 |
| `stone`（石岩） | 暖石与板岩色，低调自然 |
| `gothic`（哥特） | 深蓝灰与展示衬线，戏剧化排版，仅深色模式 |

修改主题：

```bash
# 编辑主题源文件
src/themes/fibernote/fibernoteTheme.ts
src/themes/parchment/parchmentTheme.ts
src/themes/midnight/midnightTheme.ts
src/themes/blossom/blossomTheme.ts

# 重新生成全部主题 CSS / JS / 类型声明
npm run theme:build
```

请勿直接编辑生成的 `*.css`、`*.js` 等产物；它们会在下一次 `theme:build` 时被覆盖。新增主题时还需运行 `npx astryx theme add <slug>`，并在 `src/lib/theme-mode.ts` 与外观菜单中登记。

## 测试与质量

```bash
npm test
npm run lint
npx tsc --noEmit
npm run build
```

项目包含认证表单、分享链接、分享限流、数学公式等单元测试。提交前建议至少执行类型检查与测试。

## 部署

推荐使用 Vercel + Neon：

1. 在 Neon 创建数据库，并执行 `npm run db:migrate`。
2. 在部署平台配置 `DATABASE_URL_POOLED`、`DATABASE_URL`、`BETTER_AUTH_SECRET`、`BETTER_AUTH_URL`，以及 AI 助手需要的 `PROVIDER_BASE_URL`、`PROVIDER_API_KEY`；图片附件还需要 `AWS_ACCESS_KEY_ID`、`AWS_SECRET_ACCESS_KEY`、`AWS_ENDPOINT_URL_S3`、`AWS_REGION`（由 `neon deploy` 写入本地 `.env`，部署平台需手动添加）以及已创建的 `fibernote-uploads` 桶。
3. `BETTER_AUTH_URL` 使用生产环境的公开域名；如需限制视觉模型，可配置 `PROVIDER_VISION_MODELS`。
4. 执行 `npm run build` 并部署。

> 本项目为私有项目，未声明开源许可证。
