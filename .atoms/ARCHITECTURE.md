---
last_updated: 2026-11-26T12:52:22Z
---

# Architecture Design

## System Overview
Atoms 网页版 Demo：首页输入需求 → 创建项目 → 工作台与模型对话（gpt-5.5 流式）生成单文件 HTML 应用并实时预览 → 发布为公开链接 /p/:slug，首页社区展示已发布作品。

## Tech Stack
Vite + React + shadcn/ui + Tailwind + GSAP；FuncSea 后端（FastAPI + Postgres），Atoms 登录，web-sdk `client.ai.gentxt`。

## Module Design
| Module | Responsibility | Key Files |
|--------|---------------|-----------|
| 首页 | Hero 输入框、作品跑马灯、工作方式、社区作品、CTA | src/pages/Index.tsx, hooks/useStartProject.ts |
| 工作台 | 对话、模型操作解析（代码/重命名/发布）、预览/代码、发布弹窗 | src/pages/Workspace.tsx, lib/agent.ts, components/PublishDialog.tsx |
| 我的项目 | 列表、重命名、删除、打开 | src/pages/Projects.tsx |
| 公开页 | 无需登录访问发布版本 | src/pages/PublicApp.tsx |
| 发布 API | publish/unpublish/gallery/public | app/backend/routers/publish.py |

## Tech Decisions
| Decision | Choice | Rationale |
|----------|--------|-----------|
| 数据 | projects 表(create_only)，messages_json/html_code/published_html 文本 | 草稿与线上版本分离 |
| 模型操作 | 回复中 ```html 代码块 + [[ATOMS:rename/publish]] 指令 | 前端解析后调用真实 API |
| 公开访问 | 后端 /api/v1/publish/public/{slug} 不鉴权 | 发布链接无需登录 |
| 执行循环 | 前端循环调用 POST /api/v1/agent/step（每次模型选1个工具，后端真实执行并返回结果），最多24步 | 与 Atoms 一致的真实逐步执行，避免单请求超时 |
| 多文件 | project_files 表(create_only)；build_preview 将 index.html 引用的本地 css/js 内联写入 projects.html_code | 预览/发布复用单页 HTML |

## File Tree Plan
见 Module Design。

## Implementation Guide
未登录输入需求会暂存 localStorage，登录后自动创建项目；新项目首条需求通过 sessionStorage 在工作台自动发送。

