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
- **账号与安全**：Better Auth 邮箱密码登录，注册支持 IP 白名单与按 IP 频率限制，分享密码使用 scrypt 哈希，解锁凭证带签名与有效期。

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
# 可选：仅允许这些 IP 注册（英文逗号分隔）；不设置时所有 IP 均可注册
# REGISTER_IP_ALLOWLIST=127.0.0.1,203.0.113.10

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
- 注册默认对同一 IP 每小时限 5 次尝试（内存计数，多实例部署下各实例独立计数）；设置 `REGISTER_IP_ALLOWLIST` 后可进一步限定仅指定 IP 可注册。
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

项目包含认证表单、注册 IP 限制、分享链接、分享限流、数学公式等单元测试。提交前建议至少执行类型检查与测试。

## 部署

推荐使用 Vercel + Neon：

1. 在 Neon 创建数据库，并执行 `npm run db:migrate`。
2. 在部署平台配置 `DATABASE_URL_POOLED`、`DATABASE_URL`、`BETTER_AUTH_SECRET`、`BETTER_AUTH_URL`，以及 AI 助手需要的 `PROVIDER_BASE_URL`、`PROVIDER_API_KEY`；图片附件还需要 `AWS_ACCESS_KEY_ID`、`AWS_SECRET_ACCESS_KEY`、`AWS_ENDPOINT_URL_S3`、`AWS_REGION`（由 `neon deploy` 写入本地 `.env`，部署平台需手动添加）以及已创建的 `fibernote-uploads` 桶。
3. `BETTER_AUTH_URL` 使用生产环境的公开域名；如需限制注册来源 IP，可配置 `REGISTER_IP_ALLOWLIST`；如需限制视觉模型，可配置 `PROVIDER_VISION_MODELS`。
4. 执行 `npm run build` 并部署。

> 本项目为私有项目，未声明开源许可证。


---



# Repository instructions

云笺 · Fibernote：面向个人使用的云端 Markdown 笔记应用。界面文案使用中文；代码、注释与提交信息保持现有风格（注释多为英文）。

技术栈：Next.js 16 App Router（Cache Components、React Compiler）、React 19、Astryx 设计系统、TanStack Query、Zustand、Neon PostgreSQL + Drizzle ORM、Better Auth、Vitest。笔记导入导出使用 `unified` / `remark`（含 GFM、math）、`docx`、MathJax 3 与 `sharp`。

## 常用命令

- `npm run dev` / `npm run build` / `npm run start`
- `npm run lint` —— ESLint
- `npx tsc --noEmit` —— 类型检查（项目没有 typecheck 脚本）
- `npm test` —— Vitest 全量；单文件：`npm test -- src/lib/share-link.test.ts`
- `npm run db:generate` → 审核 `drizzle/` 中的迁移 SQL → `npm run db:migrate`
- `npm run db:studio`、`npm run db:push`（仅开发环境直接用）
- `npm run theme:build` —— 生成全部本地主题产物（fibernote / parchment / midnight / blossom）

提交前至少运行 `npx tsc --noEmit`；涉及 UI 或数据逻辑时再跑 `npm test` 与 `npm run build`。

## 目录结构

- `src/app/(auth)/login`：登录 / 注册。
- `src/app/(dashboard)`：工作区路由 —— `/notes`、`/file/[folderId]`、`/file/[folderId]/note/[noteId]`、`/tag/[tagId]`、`/trash`。
- `src/app/share/[token]`：公开分享页；`src/app/api/**`：Route Handlers。笔记导入导出与批量操作分别位于 `api/notes/import`、`api/notes/export/docx`、`api/notes/batch-delete`、`api/notes/batch-move`。
- `src/components/notes`：工作区 UI（编辑器、列表、侧边栏、对话框、批量移动弹窗）；`src/components/common`：通用组件；`src/components/share`：分享页视图；`src/components/forms`：认证表单；`src/components/theme`：外观模式菜单、主题选项与独立主题选择弹窗。
- `src/lib/workspace-server.ts`：服务端领域逻辑与查询；`workspace-types.ts`：前后端共享类型；`workspace-query.ts`：React Query key 与缓存补丁；`query-client.ts`：浏览器 QueryClient（按账号隔离）。
- `src/lib/note-store.ts`、`tag-store.ts`、`folder-store.ts`：客户端写操作；`src/lib/share-*.ts`：分享 token、密码、过期与限流。
- `src/lib/markdown-to-docx.ts`、`docx-math.ts`、`math-renderer.ts`、`note-import.ts`、`docx-to-markdown.ts`：服务端 Markdown / Word / 数学公式转换；`src/hooks/use-toast.ts` 统一 Toast 自动关闭。
- `src/db/schema.ts`：业务表；`src/db/auth-schema.ts`：Better Auth 表；迁移记录在 `drizzle/`。
- `docs/`：产品与实现说明（实现框架、功能、表单规范）。

## 服务端约定

- Handler 保持轻薄：zod 校验输入 → 鉴权 → 调用领域函数 → 用 `workspaceErrorResponse` 统一错误。
- 鉴权使用 `requireUser(request)`；笔记接口使用 `requireNoteAccess(request, id, "read" | "write" | "manage")`，不要手写权限判断。
- 笔记列表只查询列表需要的字段（含 `tagIds`、`isPinned`），正文仅在详情接口返回；避免逐行额外查询。
- 权限模型：owner 可改标题/正文/文件夹/标签、置顶、分享、删除；editor 只能改标题与正文；viewer 只读；分享设置与置顶仅 owner 可操作。批量删除/移动只处理当前用户自己的笔记。
- 导入由 `/api/notes/import` 统一在服务端转换（`.md` / `.markdown` / `.txt` / `.docx`，单文件 ≤ 10MB）；Word 解析使用 mammoth + turndown，图片丢弃。导出 Word 由 `/api/notes/export/docx` 生成，数学公式经 MathJax SVG → sharp PNG 嵌入。
- 原生依赖 `sharp` 及 Markdown → DOCX 转换器不要静态导入进 Route Handler：Turbopack 会将其视为异步模块并可能导致导出函数为 `undefined`，应在 handler 内动态 `import()`。
- 修改表结构：编辑 `src/db/schema.ts` → `npm run db:generate` → 人工检查迁移 → `npm run db:migrate`；不要编辑历史迁移。

## 客户端数据与缓存

- 查询 key 统一来自 `src/lib/workspace-query.ts`：`workspaceKey`、`noteKey(id)`、`noteListKey(filters)`；列表 key 包含 `{ folderId, tagId, trash, query }`。
- 写操作成功后优先原地补缓存：`patchNote(note)` 会同步详情、列表顺序（置顶优先，再按 `updatedAt` 倒序）与标签统计；只有结构性变更（删除文件夹/标签等）才调用 `invalidateWorkspace()`。
- 组件不要直接 `fetch`：使用 `apiRequest`、`apiFormRequest`（FormData）、`apiBlobRequest`（二进制下载）、`useNotesQuery` / `useNoteDetail`、`hooks/use-workspace-mutations.ts`。
- 新增写操作时沿用 `patchNote` / `invalidateWorkspace`，不要绕开缓存层。批量删除/移动属于结构性变更，统一调用 `invalidateWorkspace()`。
- 所有 Toast 使用 `@/hooks/use-toast`，统一 2.5 秒自动关闭（包含错误 Toast），不要直接从 Astryx 导入 `useToast`。
- Dashboard 首屏由 `src/app/(dashboard)/layout.tsx` 在服务端预取 workspace 并 hydration，客户端不要重复请求。

## AI 助手

- 入口：顶栏 `AI 助手` 按钮。打开时左侧导航折叠为图标栏，AI 面板作为 `Layout end` 出现在顶栏下方；移动端使用 BottomSheet。桌面端 AI 面板宽度可拖拽调整（`useResizable`，默认 520、最小 360、最大 760，`autoSaveId: fibernote-ai-panel-width`），使用 `ResizeHandle`（`isReversed`）并持久化宽度。
- UI 位于 `src/components/notes/ai-assistant-panel.tsx`，使用 Astryx Chat 组件（`ChatLayout` / `ChatComposer` / `ChatMessage`）。笔记上下文由 `NoteEditor` 写入 `aiNoteRef` 的实时草稿，包含未保存内容。
- 服务端逻辑在 `src/lib/ai/`：`/api/ai/models` 返回模型白名单，`/api/ai/chat` 返回流式回复。请求必须 `requireUser`，按 `attachedNotes` 逐篇校验读取权限，并按用户限流。
- AI 工具由客户端运行时真正执行：`create_note` 通过现有 `/api/notes` 立即创建并刷新缓存；`append_to_current_note` / `replace_current_note` 只写入编辑器草稿，由用户手动保存。服务端只负责工具定义与权限收敛（只读笔记不暴露写工具），不执行工具。生成与工具执行期间锁定编辑器，完成后解锁。
- 输入框底部的「询问 / 编辑」选择器决定模式：`ask` 只回答、不修改笔记，有附加笔记时仅暴露 `read_note` 且不查询文件夹；`edit` 提供工作区工具。模式随请求体 `mode` 发送，默认 `edit`，选择保存在 localStorage。
- 笔记上下文统一为 `attachedNotes`（当前笔记与其它笔记合并的 `{ id, title }[]`），请求只传元数据不传正文；模型通过 `read_note` 工具获取内容（当前笔记返回 `aiNoteRef` 中的实时草稿）。没有附加笔记时：`ask` 不暴露任何工具；`edit` 仍暴露搜索、新建、恢复等工具，但不暴露追加/替换当前笔记工具，仅在用户明确要求时执行操作。当前笔记默认不附加，需手动点「附加当前笔记」；也可通过「附加其它笔记」弹窗按树形文件夹多选最多 8 篇其它笔记（总上限 9 篇），输入区显示可移除 Token。切换笔记会自动解除原当前笔记附加但保留其它笔记；切换会话或「新对话」时清空全部附加。点击工具结果的「打开」只跳转笔记，AI 会话与笔记相互独立，切换笔记不会重置或切换会话，只有切换「会话历史」或点击「新对话」才会切换会话。
- 附件走 `/api/ai/attachments`（`mammoth` → HTML → `turndown` + GFM → Markdown，仅服务端执行）：支持 `.md` / `.markdown` / `.txt` / `.docx`，单文件 ≤ 10MB、最多 4 个、每份截取 30000 字符；Word 内的图片会被丢弃，不做 OCR 或占位。转换结果随消息以 `attachments` 发送，作为系统上下文（明确标注为参考资料）。发送后附件从输入区移除并显示为该条用户消息的引用卡片，但仍保留在本次对话上下文中供后续追问；切换笔记不清空，切换会话或「新对话」时清空。
- 图片附件走 `/api/ai/images`（服务端上传到 Neon Object Storage 的 `fibernote-uploads`，**private**），只返回 7 天签名 URL（SigV4 预签名上限为一周，不能设成 30 天）；客户端用 AI SDK 原生的 `sendMessage({ files: FileUIPart[] })` 发送，服务端只丢弃不属于当前用户的图片引用，**不重新签名**——请求上下文里的旧链接超过 7 天后自然失效。支持 PNG / JPEG / WebP、单张 ≤ 10MB、最多 4 张；`PROVIDER_VISION_MODELS` 可限定视觉模型。S3 桶名只允许小写字母/数字/连字符，因此实际桶名是 `fibernote-uploads` 而不是 `fibernote_uploads`。私有桶没有公开 URL，读取依赖 7 天签名链接；对象不会随签名过期自动删除，只在删除 AI 会话时按数据库记录的 key 清理。本机直连 Storage 被网络拦截时设置 `NEON_STORAGE_PROXY`。
- AI 会话历史持久化：AI 会话独立于笔记，按用户保存多条历史会话（`ai_conversations` / `ai_messages`），接口为 `/api/ai/conversations`（GET 列表 / POST 新建）与 `/api/ai/conversations/[id]`（GET / PUT / DELETE）。客户端在回合结束或面板卸载时保存完整 UI messages、文档附件元数据与 S3 图片 key；打开 AI 面板默认进入新的空会话，不自动恢复最近会话（会话列表后台加载），历史通过顶栏「会话历史」弹窗手动切换，标题由首条用户消息生成；顶栏「会话历史」打开独立历史列表弹窗，可切换或删除会话；「新对话」不清空旧会话，首次发送时创建新会话。GET 会话详情时按 key 重新签名图片 URL 并恢复消息、引用卡片与后续追问上下文。删除会话会删除消息与对应 S3 图片对象；删除笔记不影响 AI 会话。当前选中笔记仅在手动「附加当前笔记」后作为请求上下文 ID 附带，切换笔记会解除附加但不会切换或重置会话。
- Provider Key 只在服务端：`PROVIDER_BASE_URL`、`PROVIDER_API_KEY`；可选 `PROVIDER_MODEL`、`PROVIDER_MODELS`、`PROVIDER_SESSION`。客户端传来的模型必须经过服务端白名单校验。
- 工具调用展示使用 Astryx `ChatToolCalls`；定义在 `src/lib/ai/note-tools.ts`，浏览器执行器在 `src/lib/ai/note-tool-runtime.ts`（串行执行、按 `toolCallId` 与内容签名去重），通过 `onToolCall` + `addToolOutput` 回报真实结果并自动续写。笔记工具会先生成完整正文再执行，长内容可能等待较久。客户端显示等待时长，60 秒未完成会停止生成并给出超时反馈，工具错误优先显示 `errorText`。

## UI 与 Astryx

- 写任何功能前先查 Astryx 是否已有满足需求的组件或模式（`npx astryx component --list`、`npx astryx search "<需求>"`、`npx astryx component <Name> --detail full`）。有原生组件就优先用原生组件，不要重复造轮子；只有确实没有合适组件时才自研，并在实现处注释说明原因。
- 第三方库同理：先确认当前依赖（AI SDK、TanStack Query、Zustand 等）是否已提供现成能力，避免手写库已封装的逻辑（例如工具调用展示用 `ChatToolCalls`，而不是自己拼折叠列表）。
- 优先使用 Astryx 组件和主题令牌：`var(--color-* | --spacing-* | --radius-*)`；避免新增裸 `<div>` / `<span>`、硬编码颜色或像素值。
- 组件 API：文本用 `label`（`Text` / `Heading` / `Link` 用 children）；布尔用 `is*` / `has*`；输入用 `value` + `onChange`。改动前用 `npx astryx component <Name>` 确认。
- 新页面先 `npx astryx build "<idea>"` 选模板，再 `npx astryx template <name> <path>`；修改已有页面时保留其布局骨架。
- 图标统一用 `lucide-react`。图标按钮必须写 `label`（读屏名称），需要悬停提示时加 `tooltip`（例如「更多」）。
- 「更多」菜单中的所有操作项都要带 icon；菜单较长时设置 `menuMaxHeight={800}`，避免菜单内部出现滚动条。
- 笔记操作统一放在笔记行 / 编辑器的「更多」下拉菜单里，不要新增右键上下文菜单。导出统一使用「导出」二级菜单（Markdown / Word / PDF）。
- 侧边栏标签胶囊使用 Astryx `Token`（圆角胶囊 + 主题强调色选中态），悬停/聚焦不显示「更多」按钮；标签管理通过 `ContextMenu` 鼠标右键（触屏长按底部抽屉）弹出重命名 / 删除。标签选中态使用 `--color-accent` / `--color-on-accent`，不要写死蓝色或与主题无关的颜色。
- 侧边栏按标签筛选时（`selectedTagId` 存在）不显示文件夹选中态。
- 弹层优先复用 `src/components/common/adaptive-dialog.tsx`（桌面 Dialog、触屏底部抽屉），不要手写 `useMediaQuery` + 双份分支；参考 `src/components/notes/share-dialog.tsx`。
- 破坏性操作使用 `variant="destructive"`（主题已确保白字），确认弹窗使用 `AlertDialog`。
- 数量统计用 `Badge`，日期/相对时间用 `Timestamp`；界面文案使用中文。

## 自适应弹层（AdaptiveDialog）

- 位置：`src/components/common/adaptive-dialog.tsx`。
- 触屏判定：`(max-width: 1024px) and (pointer: coarse) and (hover: none)` 时按 `touchPresentation` 渲染，其余环境渲染 `Dialog`；桌面窄窗口仍保持居中 Dialog。
- 用法：

  ```tsx
  <AdaptiveDialog
    isOpen={isOpen}
    onOpenChange={onOpenChange}
    title="新建标签"
    purpose="form"            // 透传给 Dialog 与 BottomSheet
    width={480}
    padding={5}
    touchPresentation="bottom-sheet"
    bottomSheetHeight="capped" // 含输入框/密码框时用 "tall"，短内容用 "hug"
    footer={<HStack gap={2} hAlign="end"><Button label="取消" … /></HStack>}
  >
    {body}
  </AdaptiveDialog>
  ```

- 正文和页脚只写一份：Dialog 形态自动套 `Layout` / `LayoutContent` / `LayoutFooter`，底部抽屉形态套 `Heading` + `VStack`。
- `presentation="dialog" | "fullscreen" | "bottom-sheet"` 可显式覆盖媒体查询；`touchPresentation` 只影响触屏环境。
- `purpose` 语义：`info` 允许下滑/点遮罩关闭；`form` 阻止下滑和遮罩（保留 Escape）；`required` 阻止所有隐式关闭。

## 主题

- 主题源文件在 `src/themes/<slug>/<slug>Theme.ts`：`fibernote`（云笺）、`parchment`（宣纸，轻微圆角）、`midnight`（夜航，圆角矩形）、`blossom`（桃夭，胶囊圆角）；另有官方 `butter`（黄油）、`neutral`（中性，默认）、`stone`（石岩）、`gothic`（哥特，仅深色）主题。除 Gothic 外均提供浅色与深色模式。
- 默认主题当前为 `neutral`（中性）：切换默认主题使用 `npx astryx theme use <slug>` 更新 `src/astryx-themes.ts`，并同步 `src/lib/theme-mode.ts` 的 `DEFAULT_THEME_SLUG`。
- 修改任一本主题后运行 `npm run theme:build` 重新生成全部主题产物；新增官方主题先安装对应 `@astryxdesign/theme-<slug>`，再运行 `npx astryx theme add <slug>` 更新 `src/astryx-themes.ts`。
- 不要手改生成的 `<slug>.css`、`<slug>.js`、`*.d.ts`（它们会被覆盖，ESLint 也已忽略）。
- 优先通过主题的 `tokens` / `components` 表达颜色与风格（圆角、字体、动效、控件形状），不要在业务组件里逐处覆盖；`globals.css` 只保留布局类微调。
- 主题切换入口是 `src/components/theme/theme-picker-dialog.tsx`（独立主题选择弹窗）和 `theme-toggle.tsx`（仅外观模式菜单）。主题 slug 与浅色/深色模式分别存于 `fibernote-theme-slug`、`fibernote-theme` cookie；新增主题需同步 `src/lib/theme-mode.ts` 的 `THEME_SLUGS`、`theme-options.ts` 与 `themeModes`（固定模式主题，如 Gothic）。
- Astryx 组件标题在 `globals.css` 中统一使用正文字体；Markdown 文档标题仍使用各主题的 heading 字体。

## 领域规则

- 文件夹：侧边栏提供虚拟的「全部笔记」视图（路由 `/notes`，汇总所有分区的笔记，不落库、不参与移动目标）；每个账号一个「默认笔记」文件夹（原「默认文件夹」），名称大小写不敏感唯一；默认笔记不可重命名/删除；删除普通文件夹会把其笔记迁回默认笔记。登录后访问根路径 `/` 默认跳转到当前账号的「默认笔记」文件夹路由 `/file/[folderId]`。
- 标签：账号内名称大小写不敏感唯一；笔记用 `tagIds` 存标签 id；删除标签会从所有笔记中移除。
- 笔记：软删除进入回收站；回收站笔记的「更多」菜单只提供恢复、永久删除与导出；`trash-bin-sheet.tsx` 不提供搜索或导出，标题栏在列表滚动时保持固定。批量操作支持批量移动与批量删除，只允许选择自己的笔记；批量模式下不显示行内「更多」按钮。
- 置顶：`notes.is_pinned` 布尔字段；仅 owner 可切换，可通过笔记行和编辑器「更多」菜单操作；非回收站列表按置顶优先、再按 `updatedAt` 倒序排列，置顶行显示「已置顶」；仅切换置顶不更新 `updatedAt`；回收站不显示置顶标记且不按置顶排序。
- 分享：`off` / `public` / `password` 三种模式；密码固定 6 位 ASCII 字母或数字，区分大小写。密码链接的 `?q=` 会自动尝试解锁并把密码回填输入框；解锁成功后从 URL 移除 `q`。
- 分享密码使用 scrypt 哈希；明文仅存于 `share_password_text`，且只通过 owner 的分享设置接口返回，公开接口不得泄露。
- 分享链接支持自定义 token、有效期与短期限解锁 token；密码链接形如 `?q=<password>`，分享页自动解锁后从 URL 移除 `q`；读取与解锁接口有限流。
- 分享对话框同时提供普通链接、密码链接与明文密码（各自独立复制按钮）；「关闭分享」位于对话框左下角。

## 环境与数据库

- 运行时数据库地址：`DATABASE_URL_POOLED`（回退 `DATABASE_URL`）；认证需要 `BETTER_AUTH_SECRET`、`BETTER_AUTH_URL`；注册可选配置 `REGISTER_IP_ALLOWLIST`（英文逗号分隔的允许注册 IP 列表，未设置时所有 IP 均可注册，仍有每 IP 每小时 5 次限流）。环境变量示例见 README。
- 使用 `@neondatabase/serverless`；`src/lib/db.ts` 是唯一的 Drizzle 实例，不要在别处新建连接池。
- 新增服务端环境变量时同步更新 README 与部署配置；不要提交 `.env` / `.env.local`。

## 测试与质量

- 测试使用 Vitest，仅匹配 `src/**/*.test.ts`，与被测纯逻辑同目录；优先为分享、表单校验、数学公式、Markdown → DOCX 等纯函数补测试。
- 提交前：`npx tsc --noEmit` 必须通过；再运行 `npm run lint` 与相关测试，必要时 `npm run build`。
- 不要提交 `.next*`、临时截图、测试账号或临时数据脚本。

<!-- ASTRYX:START -->
## Astryx UI and generated theme (v0.7.22)
- For a new page, use `npx astryx build "<idea>"` to choose a template, then `npx astryx template <name> <path>`; when editing an existing page, keep its composition. Prefer Astryx components and theme tokens over raw `<div>`/`<span>` markup or hardcoded styles.
- Check component APIs with `npx astryx component <Name>`: text props commonly use `label`, boolean props use `is*`/`has*`, and inputs use `value` plus `onChange`.
- Edit `src/themes/fibernote/fibernoteTheme.ts` for theme changes; regenerate theme outputs with `npm run theme:build` instead of editing generated theme files by hand.
<!-- ASTRYX:END -->

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->

