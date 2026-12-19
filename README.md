# 云笺 · Fibernote

> 记录灵感，让想法有迹可循。

云笺是一个面向个人使用的云端 Markdown 笔记空间。它把专注写作、文件夹与标签整理、全文搜索、只读分享和 AI 助手放在同一个工作区里，让一则灵感从草稿变成可整理、可复用、可分享的知识。

## 产品功能

### Markdown 写作

- 基于 CodeMirror 6 的 Markdown 编辑器，支持编辑 / 预览模式切换、格式工具栏、手动保存与 `Ctrl/Cmd+S`
- 原生支持 KaTeX 数学公式与 Mermaid 图表
- 桌面端提供放大写作模式，未保存修改会在离开前提醒
- 多栏工作区：导航、笔记列表、编辑器、可选 AI 面板，各栏宽度可调

### AI 助手

- 顶栏打开独立对话面板，桌面端可调宽度，移动端为底部抽屉
- **Ask 模式**只读问答；**Edit 模式**可调用真实的笔记工具完成操作
- 22 项笔记工具：创建、阅读、搜索、列表、打开、追加、替换、移动、置顶、打标签、恢复、删除、列出文件夹与标签等
- 显式附加当前笔记或另外最多 8 篇笔记作为上下文；附件支持 Markdown / TXT / Word（`.docx`）和 PNG / JPEG / WebP 图片
- 会话按账号独立保存，支持历史会话切换、删除与模型选择；提供方密钥只保存在服务端
- 支持按模型限制图片输入，AI 请求带频率限制

### 整理与检索

- 文件夹与标签管理，每个账号拥有不可删除的「默认笔记」文件夹
- 「全部笔记」虚拟视图，汇总所有未删除笔记，支持搜索、批量操作与新建
- 按标题和正文全文搜索，搜索结果按文件夹分组
- 笔记支持置顶、排序、批量移动与批量删除
- 回收站支持恢复、单个永久删除、清空与导出

### 导入与导出

- 批量导入 `.md`、`.markdown`、`.txt`、`.docx`，单文件上限 10 MB
- Word 文件在服务端转换为 Markdown（内嵌图片会被忽略）
- 导出 Markdown、Word（`.docx`）或 PDF，也可一键复制 Markdown 内容

### 只读分享

- 分享可为关闭、公开链接或密码保护，访问者无需注册账号
- 支持有效期设置、自定义链接后缀、密码链接自动解锁
- 分享密码使用 scrypt 哈希保存，解锁凭证带签名与有效期
- 分享读取与解锁接口带有限流保护

### 多端体验与主题

- 桌面端多栏布局，移动端单栏布局与自适应抽屉 / 弹层
- 内置 8 套 Astryx 主题：云笺、宣纸、夜航、桃夭、黄油、中性、石岩、哥特
- 除哥特仅深色外，其余主题均支持浅色、深色与跟随系统；颜色、圆角、字体与动效随主题变化

### 账号与数据安全

- 邮箱密码登录（Better Auth），每个账号的数据、笔记、会话与缓存相互隔离
- 支持注册 IP 白名单与按 IP 频率限制
- 笔记、文件夹、标签、分享设置与 AI 会话持久化保存在 Neon PostgreSQL
- AI 图片附件保存在私有 S3 兼容存储，通过短期签名链接访问

## 技术栈

- **框架**：Next.js 16（App Router、Cache Components、React Compiler）、React 19
- **UI**：Astryx Design System、Tailwind CSS 4
- **状态与校验**：TanStack Query、Zustand、React Hook Form、Zod
- **编辑器**：CodeMirror 6、KaTeX、Mermaid
- **数据**：Neon PostgreSQL、Drizzle ORM、Upstash Redis（限流）、Neon Object Storage
- **认证与导出**：Better Auth、docx、html2pdf.js
- **测试**：Vitest

## 快速开始

环境要求：Node.js 22.13+、npm、一个 Neon PostgreSQL 数据库。

```bash
# 1. 安装依赖
npm install

# 2. 准备环境变量：复制示例并按注释填写
cp .env.example .env.local

# 3. 应用数据库迁移
npm run db:migrate

# 4. 启动开发服务器
npm run dev
```

打开 [http://localhost:3000](http://localhost:3000)，注册账号后即可使用。环境变量说明见 `.env.example`；生产环境必填项包括数据库连接、`BETTER_AUTH_SECRET`、`BETTER_AUTH_URL`、AI 提供方配置与 `UPSTASH_REDIS_URL`。

## 常用脚本

| 命令 | 说明 |
| --- | --- |
| `npm run dev` | 启动开发服务器 |
| `npm run build` | 生产构建 |
| `npm test` | 运行 Vitest 测试 |
| `npm run lint` | ESLint 检查 |
| `npx tsc --noEmit` | TypeScript 类型检查 |
| `npm run db:generate` | 根据 schema 生成迁移 |
| `npm run db:migrate` | 应用数据库迁移 |
| `npm run theme:build` | 重新生成 Astryx 主题产物 |

更详细的产品说明见 `PRODUCT.md`，项目其他文档位于 `docs/`。

## 开源协议

本项目基于 [Apache License 2.0](LICENSE) 开源。
