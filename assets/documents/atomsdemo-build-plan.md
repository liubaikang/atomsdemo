# atomsdemo 项目生成计划

| 项目 | 内容 |
| --- | --- |
| 文档名称 | atomsdemo 项目生成计划（开发实施计划） |
| 版本 | v1.0 |
| 编写日期 | 2026-11-29 |
| 项目类型 | 全栈 Web 应用（FuncSea：前端 Vite + React，后端 FastAPI + PostgreSQL） |
| 关联仓库 | https://github.com/liubaikang/atomsdemo |
| 配套文档 | atomsdemo 测试计划（assets/documents/atomsdemo-test-plan.pdf） |

## 1. 项目目标

用一句话描述应用，AI 在真实项目工作区里逐步执行真实工具（读写文件、构建预览、发布），最终产出可运行、可发布的网页应用。整体交互与 Atoms 保持一致：左侧是对话与执行过程，右侧是预览、编辑器、终端、发布设置。

核心价值：

1. **真实执行而非演示**：每一步都是后端真实读写数据库文件、真实构建页面，不存在假的成功状态。
2. **过程可视**：用户能看到模型思考、调用了哪个工具、执行结果与耗时。
3. **产出可交付**：构建后可直接预览、新窗口打开，并可一键发布为公开链接。
4. **失败可恢复**：模型输出格式错误可自动重试一次，额度不足有独立提示并支持充值后从原需求续跑。

## 2. 范围界定

### 2.1 本期实现（In Scope）

| 编号 | 能力 | 说明 |
| --- | --- | --- |
| S1 | 账号与门禁 | 复用平台统一登录；未登录创建需求会暂存，登录后自动续跑 |
| S2 | 首页 | 首屏需求输入、作品示例、工作方式、社区作品、价值卡与收尾 CTA |
| S3 | 项目创建与列表 | 由需求创建项目；列表支持打开、重命名、删除 |
| S4 | 工作台对话 | 自然语言多轮对话，保留历史上下文 |
| S5 | Agent 执行循环 | 模型决策 + 后端真实执行工具，单轮最多 24 步 |
| S6 | 多文件工程 | 项目文件存储于 `project_files`，入口统一为 `index.html` |
| S7 | 构建预览 | 将本地 css/js 内联进 `index.html` 生成可运行页面 |
| S8 | 三面板工作台 | 预览（桌面/手机切换、刷新、新窗口）、编辑器（多文件查看）、终端（执行日志） |
| S9 | 发布链路 | 发布、配置名称/简介/自定义链接/署名、复制链接、取消发布 |
| S10 | 公开页 | `/p/:slug` 免登录访问发布快照 |
| S11 | 社区作品 | 首页展示最近 12 条已发布作品 |
| S12 | 异常处理 | 额度不足、输出格式错误、工具执行失败、步数上限均有明确提示 |

### 2.2 明确不做（Out of Scope）

1. 不做移动端 App、小程序、桌面客户端。
2. 不做多人协作、评论、收藏等社区互动。
3. 不做第三方支付接入与计费规则定制。
4. 不做模型训练、模型注册与私有模型托管。
5. 不做代码级 Git 集成与分支管理（项目自身只做文件级读写）。

## 3. 技术方案

### 3.1 技术栈

| 层 | 选型 | 说明 |
| --- | --- | --- |
| 前端框架 | React + Vite + TypeScript | 路由 `react-router-dom`，数据请求 `@metagptx/web-sdk` |
| UI | shadcn/ui + Tailwind CSS | 语义化 token，避免硬编码颜色 |
| 布局 | `react-resizable-panels` | 左右分栏可拖动 |
| 动画 | GSAP | 首屏入场与滚动触发，尊重 `prefers-reduced-motion` |
| 图表/富文本 | recharts、markdown-to-jsx | 按需使用 |
| 后端 | FastAPI + SQLAlchemy(async) | 模块化 router + service |
| 数据库 | 平台托管 PostgreSQL | 单库单 schema，表由平台创建 |
| 登录 | 平台统一认证（OIDC） | 后端 `get_current_user` 依赖校验 |
| 模型层 | DeepSeek 官方 OpenAI 兼容接口（`deepseek-chat`） | 未配置密钥时回退平台模型 `gpt-5.5` |

### 3.2 关键架构决策

| 决策点 | 选择 | 理由 |
| --- | --- | --- |
| 执行模型 | 前端逐步驱动 `POST /api/v1/agent/step`，每步只做一个工具 | 单次请求时长可控，避免网关超时；前端能逐步展示过程 |
| 文件存储 | `project_files` 一文件一行 | 支持多文件工程与局部编辑；避免整页文本反复重写 |
| 预览产物 | 构建时把本地 css/js 内联进单页 HTML，写入 `projects.html_code` | 公开页与预览可共用一份自包含 HTML，避免静态资源路由问题 |
| 草稿与线上分离 | `html_code`（草稿）与 `published_html`（发布快照）分开存 | 修改草稿不影响已发布版本，重新发布才更新 |
| 公开访问 | `GET /api/v1/publish/public/{slug}` 不鉴权 | 分享链接无需登录即可访问 |
| 模型输出协议 | 单个 JSON 对象 + 代码块承载文件内容 | 解析确定性强，失败可重试修复 |
| 额度提示 | 402 + `insufficient_ai_balance` 码，携带充值链接 | 与普通失败区分，前端展示专用卡片 |
| 登录中断续跑 | 未登录需求存 localStorage，项目 ID 存 sessionStorage | 用户登录后无需重新输入需求 |

### 3.3 数据模型

`projects`（项目主表）

| 字段 | 类型 | 说明 |
| --- | --- | --- |
| id | int | 主键 |
| name | text | 项目名称（≤40 字） |
| description | text | 应用简介（≤200 字，用于社区卡片） |
| html_code | text | 草稿构建产物（自包含 HTML） |
| messages_json | text | 对话与执行记录 |
| is_published | bool | 是否已发布 |
| slug | text | 公开链接后缀（唯一） |
| published_html | text | 发布时的 HTML 快照 |
| published_at | text | 发布时间（ISO 字符串） |
| author_name | text | 作者署名 |
| user_id | text | 归属用户 |
| created_at / updated_at | timestamp | 审计字段 |

`project_files`（项目文件）

| 字段 | 类型 | 说明 |
| --- | --- | --- |
| id | int | 主键 |
| project_id | int | 所属项目 |
| path | text | 相对路径，含扩展名 |
| content | text | 文件全文 |
| user_id | text | 归属用户（用于隔离） |
| created_at / updated_at | timestamp | 审计字段 |

约束：路径需匹配 `^[A-Za-z0-9_\-][A-Za-z0-9_\-./]{0,79}$` 且不允许 `..`；扩展名限定 `.html .css .js .json .md .svg .txt`。

### 3.4 接口设计

| 方法 | 路径 | 鉴权 | 请求要点 | 响应要点 |
| --- | --- | --- | --- | --- |
| POST | `/api/v1/agent/step` | 是 | project_id、prompt、conversation、history、step | thought、tool、label、status、observation、done、final_message、files_changed、file_path |
| GET | `/api/v1/publish/gallery` | 否 | 无 | 最近 12 条已发布且有 slug 的作品 |
| GET | `/api/v1/publish/public/{slug}` | 否 | slug | name、description、author_name、published_at、published_html |
| POST | `/api/v1/publish/{project_id}` | 是 | name、description、slug、author_name | id、slug、is_published、published_at、author_name |
| POST | `/api/v1/publish/{project_id}/unpublish` | 是 | 无 | 同上，is_published=false |

错误约定：404 项目不存在（或非本人）；400 无页面可发布 / 链接格式非法；409 链接被占用；402 模型额度不足（带 `code`、`message`、`topup_url`、`help_url`）；502 模型调用或解析失败。

### 3.5 Agent 工具集

| 工具 | 参数 | 后端真实动作 |
| --- | --- | --- |
| `list_files` | 无 | 查询 `project_files` 并按行数汇总 |
| `read_file` | path | 读取文件全文返回给模型 |
| `write_file` | path + 内容块 | 新建或整体覆盖 |
| `edit_file` | path + old/new | 唯一片段替换，0 处或多处均拒绝 |
| `delete_file` | path | 删除记录 |
| `build_preview` | 无 | 内联本地 css/js，写 `html_code`，返回构建告警 |
| `rename_project` | name | 更新项目名 |
| `publish_project` | 无 | 生成 slug 并写发布快照 |
| `finish` | message | 结束本轮并输出总结 |

执行约束：单轮 ≤24 步；输出格式非法时自动追加修复提示重试一次；接近上限时提示模型收尾。

## 4. 模块与文件规划

### 4.1 前端

| 模块 | 文件 | 职责 |
| --- | --- | --- |
| 入口与路由 | `src/main.tsx`、`src/App.tsx` | 路由表与全局 Provider |
| 首页 | `pages/Index.tsx`、`hooks/useStartProject.ts` | 首屏、示例、工作方式、社区作品；创建项目并跳转 |
| 项目列表 | `pages/Projects.tsx` | 列表、重命名、删除、缩略预览 |
| 工作台 | `pages/Workspace.tsx` | 左右分栏、四面板、执行循环、发布弹出层 |
| 公开页 | `pages/PublicApp.tsx` | 渲染发布快照 |
| 全屏预览 | `pages/AppPreview.tsx` | 新窗口预览 |
| 执行可视化 | `components/AgentEvents.tsx`、`ExecutionLog.tsx` | 步骤卡片、耗时、展开详情 |
| 代码查看 | `components/CodeViewer.tsx` | 多文件树与内容 |
| 发布 | `components/PublishSettings.tsx`、`PublishPopover.tsx` | 配置项、校验、复制链接、取消发布 |
| 输入框 | `components/PromptComposer.tsx` | 需求输入、灵感胶囊、发送态 |
| 登录门禁 | `components/LoginGate.tsx`、`contexts/AuthContext.tsx` | 登录态与门禁 |
| 数据层 | `lib/agent.ts`、`lib/projects.ts`、`lib/api.ts` | 接口调用、错误归一化、类型定义 |
| 资源 | `lib/assets.ts` | 图片资源地址与本地暂存键 |

### 4.2 后端

| 模块 | 文件 | 职责 |
| --- | --- | --- |
| Agent 路由 | `routers/agent.py` | 组织消息、调用模型、执行工具、错误映射 |
| Agent 逻辑 | `services/agent_runner.py` | 系统提示词、输出解析、模型调用、构建内联、路径校验 |
| 发布路由 | `routers/publish.py` | 发布、取消发布、公开页、作品列表、slug 唯一性 |
| 项目路由 | `routers/projects.py` | 项目 CRUD |
| 文件路由 | `routers/project_files.py` | 文件 CRUD |
| 模型基座 | `services/aihub.py` | 平台模型调用封装（回退路径） |
| 认证 | `dependencies/auth.py`、`routers/auth.py` | 登录态校验与回调 |

### 4.3 视觉规范要点

1. 米色画布 + 近黑暗板 + 珊瑚色强调，只用于激活态与焦点环。
2. 内容最大宽度 1240px，卡片圆角 16px，按钮胶囊化。
3. 首页结构：导航 → 暗色 Hero（输入框）→ 示例跑马灯 → 工作方式分栏 → 社区作品 → 价值卡 → 暗色收尾 CTA → 页脚。
4. 工作台桌面为 `可拖动分栏`，窄屏上下堆叠，预览占 60vh。
5. 无障碍：跳转主内容、图标按钮 aria-label、焦点环 2px、动效尊重减少动画偏好。

## 5. 里程碑与任务拆解

| 阶段 | 任务 | 产出 | 依赖 |
| --- | --- | --- | --- |
| M1 基建 | 初始化 FuncSea 模板，确认前后端可启动、登录可用 | 可运行骨架 | - |
| M2 数据层 | 创建 `projects`、`project_files` 表与模型，落地 CRUD 路由 | 数据通道打通 | M1 |
| M3 首页 | 首屏暗板 + 输入框 + 示例跑马灯 + 工作方式 + 社区作品 + CTA | 首页可交互 | M1 |
| M4 项目链路 | 创建项目、项目列表、重命名、删除、缩略预览 | 项目管理可用 | M2、M3 |
| M5 执行引擎 | `/api/v1/agent/step`、系统提示词、工具解析与真实执行、构建内联 | 能生成并构建真实页面 | M2 |
| M6 工作台 | 左右分栏、四面板、执行过程卡片、代码查看、预览刷新 | 与 Atoms 一致的工作台 | M5 |
| M7 发布 | 发布/取消发布/公开页/作品列表、slug 校验与唯一性 | 发布链路可用 | M5 |
| M8 异常与体验 | 额度不足卡片、格式错误重试、步数上限、登录中断续跑 | 失败可恢复 | M5、M6 |
| M9 模型来源 | 默认走 DeepSeek 官方接口，未配置时回退平台模型 | 不再依赖单一计费通道 | M5 |
| M10 交付 | 类型检查、lint、构建、后端语法检查、文档与仓库同步 | 可交付版本 | 全部 |

每阶段完成标准：功能可点通、真实数据落库、无占位与假成功、通过构建校验。

## 6. 关键实现要点

### 6.1 执行循环时序

1. 前端收集 `prompt`、最近对话、最近执行历史与当前步序号，调用 `/api/v1/agent/step`。
2. 后端组装系统提示词 + 对话 + 当前项目文件清单，请求模型。
3. 解析模型输出为 `{thought, tool, args}`；解析失败则追加修复提示重试一次。
4. 按工具真实操作数据库/构建，返回执行结果文本作为下一步观察。
5. 前端渲染步骤卡片；若文件变更则刷新文件树并定位文件；若构建成功则切到预览并刷新。
6. 收到 `finish` 结束循环，输出总结并持久化对话。

### 6.2 构建内联规则

1. 入口必须是 `index.html`，缺失即报错。
2. `<link href>` 引用的本地样式内联进 `<style>`；`<script src>` 引用的本地脚本内联进 `<script>`。
3. `http(s)://`、`//`、`data:` 开头的外部资源保持原样。
4. 引用了不存在的本地文件时，返回告警清单供模型修复。

### 6.3 权限与隔离

1. 所有写操作先按 `project_id + user_id` 取项目，取不到返回 404。
2. 文件操作同样限定 `user_id`，防止跨用户读取。
3. 公开页只读取发布快照，不暴露草稿与其他项目。

### 6.4 异常映射

| 场景 | 后端 | 前端表现 |
| --- | --- | --- |
| 模型额度不足 | 402 + `insufficient_ai_balance` | 专用卡片：来源说明、充值入口、充值后重试、查看说明 |
| 输出格式无法解析 | 502 + 可读原因 | 步骤卡红态 + 重试按钮 |
| 工具执行失败 | 200 + `status=error` + 原因 | 该步骤红态，循环继续由模型自修复 |
| 步数达上限 | 返回 `finish` 收尾结果 | 正常结束并提示可继续 |

## 7. 风险与应对

| 风险 | 影响 | 应对 |
| --- | --- | --- |
| 模型额度/余额不足 | 主链路中断 | 独立错误码与卡片；默认 DeepSeek 通道，可回退平台通道 |
| 模型输出不守格式 | 步骤无法解析 | 严格提示词 + 一次自动修复重试 + 明确失败提示 |
| 单步耗时长 | 前端等待焦虑 | 请求超时放宽至 600s，界面保持进行态动画 |
| 长上下文超限 | 生成质量下降 | 对话取最近 8 轮、历史截断、文件内容按需读取 |
| 外部 CDN 不可用 | 预览样式异常 | 生成的本地 css/js 由构建内联，不依赖 CDN |
| 发布链接冲突 | 发布失败 | 服务端唯一校验 + 409 提示换名；未指定时自动生成随机后缀 |

## 8. 验收标准

1. 输入一句需求，能在工作台看到多步真实执行，并产出可交互页面。
2. 增量修改后预览生效，刷新页面后文件与对话记录仍在。
3. 四个面板切换正常，构建后自动跳到预览，写文件后自动定位到编辑器。
4. 发布后可免登录访问公开链接，重新发布会更新快照，取消发布后链接失效。
5. 越权访问他人项目返回不存在，路径穿越与非法扩展名被拒绝。
6. 额度不足时出现专用卡片并能充值后从原需求续跑，历史文件不丢。
7. 前端 `tsc`、`lint`、`build` 通过；后端改动文件语法检查通过。

## 9. 交付物

1. 可运行的前后端工程（含路由、服务、模型调用、发布链路）。
2. 数据库表结构与模型代码。
3. 本生成计划文档与配套测试计划文档。
4. GitHub 仓库代码：https://github.com/liubaikang/atomsdemo

## 10. 后续可演进方向

| 方向 | 说明 |
| --- | --- |
| 版本历史 | 每次构建保留快照，支持回滚到上一版 |
| 模板库 | 常见应用模板一键起步，减少模型生成步数 |
| 协作 | 项目共享与协作者权限 |
| 资源上传 | 支持在项目中上传图片并自动引用 |
| 统计分析 | 公开页访问量与来源统计 |