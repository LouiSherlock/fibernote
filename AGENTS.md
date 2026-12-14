# Repository instructions

云笺 · Fibernote：面向个人使用的云端 Markdown 笔记应用。界面文案使用中文；代码、注释与提交信息保持现有风格（注释多为英文）。

技术栈：Next.js 16 App Router（Cache Components、React Compiler）、React 19、Astryx 设计系统、TanStack Query、Zustand、Neon PostgreSQL + Drizzle ORM、Better Auth、Vitest。

## 常用命令

- `npm run dev` / `npm run build` / `npm run start`
- `npm run lint` —— ESLint
- `npx tsc --noEmit` —— 类型检查（项目没有 typecheck 脚本）
- `npm test` —— Vitest 全量；单文件：`npm test -- src/lib/share-link.test.ts`
- `npm run db:generate` → 审核 `drizzle/` 中的迁移 SQL → `npm run db:migrate`
- `npm run db:studio`、`npm run db:push`（仅开发环境直接用）
- `npm run theme:build` —— 从 `src/themes/fibernote/fibernoteTheme.ts` 生成主题产物

提交前至少运行 `npx tsc --noEmit`；涉及 UI 或数据逻辑时再跑 `npm test` 与 `npm run build`。

## 目录结构

- `src/app/(auth)/login`：登录 / 注册。
- `src/app/(dashboard)`：工作区路由 —— `/notes`、`/file/[folderId]`、`/file/[folderId]/note/[noteId]`、`/tag/[tagId]`、`/trash`。
- `src/app/share/[token]`：公开分享页；`src/app/api/**`：Route Handlers。
- `src/components/notes`：工作区 UI（编辑器、列表、侧边栏、对话框）；`src/components/common`：通用组件；`src/components/share`：分享页视图；`src/components/forms`：认证表单；`src/components/theme`：主题切换。
- `src/lib/workspace-server.ts`：服务端领域逻辑与查询；`workspace-types.ts`：前后端共享类型；`workspace-query.ts`：React Query key 与缓存补丁；`query-client.ts`：浏览器 QueryClient（按账号隔离）。
- `src/lib/note-store.ts`、`tag-store.ts`、`folder-store.ts`：客户端写操作；`src/lib/share-*.ts`：分享 token、密码、过期与限流。
- `src/db/schema.ts`：业务表；`src/db/auth-schema.ts`：Better Auth 表；迁移记录在 `drizzle/`。
- `docs/`：产品与实现说明（实现框架、功能、表单规范）。

## 服务端约定

- Handler 保持轻薄：zod 校验输入 → 鉴权 → 调用领域函数 → 用 `workspaceErrorResponse` 统一错误。
- 鉴权使用 `requireUser(request)`；笔记接口使用 `requireNoteAccess(request, id, "read" | "write" | "manage")`，不要手写权限判断。
- 笔记列表只查询列表需要的字段（含 `tagIds`），正文仅在详情接口返回；避免逐行额外查询。
- 权限模型：owner 可改标题/正文/文件夹/标签、分享、删除；editor 只能改标题与正文；viewer 只读；分享设置仅 owner 可操作。
- 修改表结构：编辑 `src/db/schema.ts` → `npm run db:generate` → 人工检查迁移 → `npm run db:migrate`；不要编辑历史迁移。

## 客户端数据与缓存

- 查询 key 统一来自 `src/lib/workspace-query.ts`：`workspaceKey`、`noteKey(id)`、`noteListKey(filters)`；列表 key 包含 `{ folderId, tagId, trash, query }`。
- 写操作成功后优先原地补缓存：`patchNote(note)` 会同步详情、列表顺序与标签统计；只有结构性变更（删除文件夹/标签等）才调用 `invalidateWorkspace()`。
- 组件不要直接 `fetch`：使用 `apiRequest`、`useNotesQuery` / `useNoteDetail`、`hooks/use-workspace-mutations.ts`。
- 跨标签页同步依赖 `BroadcastChannel` / localStorage；新增写操作时沿用 `patchNote` / `invalidateWorkspace`，不要绕开缓存层。
- Dashboard 首屏由 `src/app/(dashboard)/layout.tsx` 在服务端预取 workspace 并 hydration，客户端不要重复请求。

## AI 助手

- 入口：顶栏 `AI 助手` 按钮。打开时左侧导航折叠为图标栏，AI 面板作为 `Layout end` 出现在顶栏下方；移动端使用 BottomSheet。
- UI 位于 `src/components/notes/ai-assistant-panel.tsx`，使用 Astryx Chat 组件（`ChatLayout` / `ChatComposer` / `ChatMessage`）。笔记上下文由 `NoteEditor` 写入 `aiNoteRef` 的实时草稿，包含未保存内容。
- 服务端逻辑在 `src/lib/ai/`：`/api/ai/models` 返回模型白名单，`/api/ai/chat` 返回流式回复。请求必须 `requireUser`，按 `noteId` 校验读取权限，并按用户限流。
- AI 工具只准备内容，不直接写数据库：追加/替换应用到编辑器草稿，由用户手动保存；新建笔记通过现有 `/api/notes` 在客户端创建。生成期间锁定编辑器，完成后解锁。
- 输入框底部的「询问 / 编辑」选择器决定模式：`ask` 不向模型提供任何笔记工具、服务端也不查询文件夹，回答不会改动笔记；`edit` 沿用上述工具逻辑。模式随请求体 `mode` 发送，默认 `edit`，选择保存在 localStorage。
- 当前笔记默认不进入上下文，需手动点「附加当前笔记」。点击工具结果的「打开」只跳转笔记、保留当前对话（并解除已附加笔记）；手动切换笔记才会重置对话与附件上下文。
- 附件走 `/api/ai/attachments`（`mammoth` → HTML → `turndown` + GFM → Markdown，仅服务端执行）：支持 `.md` / `.markdown` / `.txt` / `.docx`，单文件 ≤ 10MB、最多 4 个、每份截取 30000 字符；Word 内的图片会被丢弃，不做 OCR 或占位。转换结果随消息以 `attachments` 发送，作为系统上下文（明确标注为参考资料）。发送后附件从输入区移除并显示为该条用户消息的引用卡片，但仍保留在本次对话上下文中供后续追问；切换笔记或「新对话」时清空。
- 图片附件走 `/api/ai/images`（服务端上传到 Neon Object Storage 的 `fibernote-uploads`，**private**），只返回 1 小时签名 URL；客户端用 AI SDK 原生的 `sendMessage({ files: FileUIPart[] })` 发送，服务端只丢弃不属于当前用户的图片引用，**不重新签名**——历史图片超过 1 小时后自然失效。支持 PNG / JPEG / WebP、单张 ≤ 10MB、最多 4 张；`PROVIDER_VISION_MODELS` 可限定视觉模型。S3 桶名只允许小写字母/数字/连字符，因此实际桶名是 `fibernote-uploads` 而不是 `fibernote_uploads`。私有桶没有公开 URL，所有读取都依赖 1 小时签名链接（对象本身不会自动删除）。本机直连 Storage 被网络拦截时设置 `NEON_STORAGE_PROXY`。
- Provider Key 只在服务端：`PROVIDER_BASE_URL`、`PROVIDER_API_KEY`；可选 `PROVIDER_MODEL`、`PROVIDER_MODELS`、`PROVIDER_SESSION`。客户端传来的模型必须经过服务端白名单校验。

## UI 与 Astryx

- 写任何功能前先查 Astryx 是否已有满足需求的组件或模式（`npx astryx component --list`、`npx astryx search "<需求>"`、`npx astryx component <Name> --detail full`）。有原生组件就优先用原生组件，不要重复造轮子；只有确实没有合适组件时才自研，并在实现处注释说明原因。
- 第三方库同理：先确认当前依赖（AI SDK、TanStack Query、Zustand 等）是否已提供现成能力，避免手写库已封装的逻辑（例如工具调用展示用 `ChatToolCalls`，而不是自己拼折叠列表）。
- 优先使用 Astryx 组件和主题令牌：`var(--color-* | --spacing-* | --radius-*)`；避免新增裸 `<div>` / `<span>`、硬编码颜色或像素值。
- 组件 API：文本用 `label`（`Text` / `Heading` / `Link` 用 children）；布尔用 `is*` / `has*`；输入用 `value` + `onChange`。改动前用 `npx astryx component <Name>` 确认。
- 新页面先 `npx astryx build "<idea>"` 选模板，再 `npx astryx template <name> <path>`；修改已有页面时保留其布局骨架。
- 图标统一用 `lucide-react`。图标按钮必须写 `label`（读屏名称），需要悬停提示时加 `tooltip`（例如「更多」）。
- 「更多」菜单中的所有操作项都要带 icon；菜单较长时设置 `menuMaxHeight={800}`，避免菜单内部出现滚动条。
- 笔记操作统一放在笔记行 / 编辑器的「更多」下拉菜单里，不要新增右键上下文菜单。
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

- 主题源文件在 `src/themes/<slug>/<slug>Theme.ts`：`fibernote`（默认）、`parchment`（宣纸，轻微圆角）、`midnight`（夜航，圆角矩形）、`blossom`（桃夭，胶囊圆角）；另有官方 `butter`（黄油）主题。所有主题都提供浅色与深色两种模式。
- 修改任一套后运行 `npm run theme:build` 重新生成全部主题产物；新增主题还需要 `npx astryx theme add <slug>` 更新 `src/astryx-themes.ts`。
- 不要手改生成的 `<slug>.css`、`<slug>.js`、`*.d.ts`（它们会被覆盖，ESLint 也已忽略）。
- 优先通过主题的 `tokens` / `components` 表达颜色与风格（圆角、字体、动效、控件形状），不要在业务组件里逐处覆盖；`globals.css` 只保留布局类微调。
- 主题切换入口是 `src/components/theme/theme-toggle.tsx`，主题 slug 与浅色/深色模式分别存于 `fibernote-theme-slug`、`fibernote-theme` cookie；新增主题需同步 `src/lib/theme-mode.ts` 的 `THEME_SLUGS` 与菜单选项。

## 领域规则

- 文件夹：每个账号一个默认文件夹，名称大小写不敏感唯一；默认文件夹不可重命名/删除；删除普通文件夹会把其笔记迁回默认文件夹。
- 标签：账号内名称大小写不敏感唯一；笔记用 `tagIds` 存标签 id；删除标签会从所有笔记中移除。
- 笔记：软删除进入回收站；回收站笔记的「更多」菜单只提供恢复、永久删除与导出；`trash-bin-sheet.tsx` 不提供搜索或导出。
- 分享：`off` / `public` / `password` 三种模式；密码固定 6 位 ASCII 字母或数字，区分大小写。
- 分享密码使用 scrypt 哈希；明文仅存于 `share_password_text`，且只通过 owner 的分享设置接口返回，公开接口不得泄露。
- 分享链接支持自定义 token、有效期与短期限解锁 token；密码链接形如 `?q=<password>`，分享页自动解锁后从 URL 移除 `q`；读取与解锁接口有限流。
- 分享对话框同时提供普通链接、密码链接与明文密码（各自独立复制按钮）；「关闭分享」位于对话框左下角。

## 环境与数据库

- 运行时数据库地址：`DATABASE_URL_POOLED`（回退 `DATABASE_URL`）；认证需要 `BETTER_AUTH_SECRET`、`BETTER_AUTH_URL`。环境变量示例见 README。
- 使用 `@neondatabase/serverless`；`src/lib/db.ts` 是唯一的 Drizzle 实例，不要在别处新建连接池。
- 新增服务端环境变量时同步更新 README 与部署配置；不要提交 `.env` / `.env.local`。

## 测试与质量

- 测试使用 Vitest，仅匹配 `src/**/*.test.ts`，与被测纯逻辑同目录；优先为分享、表单校验、数学公式等纯函数补测试。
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
