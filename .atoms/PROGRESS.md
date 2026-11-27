---
last_updated: 2026-11-26T12:52:22Z
---

# Requirements & Progress

## Requirements Overview

## User Stories

## Task Breakdown
| ID | Task | Assignee | Status | Deps |
|----|------|----------|--------|------|
| 1 | 后端 projects 表 + 发布路由 | Alex | done | - |
| 2 | 首页/工作台/项目列表/公开页 | Alex | done | 1 |
| 3 | 校验 tsc/lint/build + 预览检查 | Alex | done | 2 |
| 4 | 后端真实工具调用执行循环（/api/v1/agent/step）+ project_files 多文件 | Alex | done | 1 |
| 5 | 工作台：左侧说明+真实工具卡片，右侧预览/代码/终端/发布配置 | Alex | done | 4 |
| 6 | agent 循环改走 DeepSeek 官方接口（deepseek-chat），未配置密钥时回退平台模型 | Alex | done | 4 |

## Progress Log
- 完成 FuncSea 初始化、projects 表、发布 API 与前端全部页面。
- 执行过程改为后端逐步真实执行工具（读/写/编辑/删除文件、构建预览、重命名、发布），前端按事件渲染；tsc/lint/build 与后端导入检查通过。
- 模型来源切换：agent 直接调用 DeepSeek 官方 api.deepseek.com（deepseek-chat），不再使用平台模型；余额不足提示按实际来源区分，已识别 DeepSeek 402 insufficient_balance_error。

