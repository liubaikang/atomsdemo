"""Tool-calling agent loop helpers: prompt, output parsing and file bundling."""

import json
import os
import re
from dataclasses import dataclass
from typing import Any, Optional, TYPE_CHECKING

from schemas.aihub import ChatMessage, GenTxtRequest
from services.aihub import AIHubService

if TYPE_CHECKING:
    from openai import AsyncOpenAI

# Agent 默认走 DeepSeek 官方 OpenAI 兼容接口，无需经过 Atoms 的模型计费。
DEEPSEEK_BASE_URL = "https://api.deepseek.com"
DEEPSEEK_MODEL = "deepseek-chat"
DEEPSEEK_MAX_TOKENS = 8192
# 未配置 DeepSeek 密钥时回退到平台注入的模型能力。
PLATFORM_MODEL = "gpt-5.5"
PLATFORM_MAX_TOKENS = 16000
MAX_STEPS = 24

_deepseek_client: Optional["AsyncOpenAI"] = None


def deepseek_key() -> str:
    return (os.environ.get("DEEPSEEK_API_KEY") or "").strip()


def agent_provider() -> str:
    """Which model provider the agent loop uses: 'deepseek' or 'platform'."""
    return "deepseek" if deepseek_key() else "platform"


def _get_deepseek_client() -> "AsyncOpenAI":
    global _deepseek_client
    if _deepseek_client is None:
        from openai import AsyncOpenAI

        _deepseek_client = AsyncOpenAI(api_key=deepseek_key(), base_url=DEEPSEEK_BASE_URL)
    return _deepseek_client


async def complete(messages: list[ChatMessage]) -> str:
    """Runs one chat completion through the active provider and returns raw text."""
    if agent_provider() == "deepseek":
        payload = [{"role": m.role, "content": m.content} for m in messages]
        response = await _get_deepseek_client().chat.completions.create(
            model=DEEPSEEK_MODEL,
            messages=payload,  # type: ignore[arg-type]
            temperature=0.2,
            max_tokens=DEEPSEEK_MAX_TOKENS,
            stream=False,
        )
        return response.choices[0].message.content or ""

    service = AIHubService()
    result = await service.gentxt(GenTxtRequest(messages=messages, model=PLATFORM_MODEL, max_tokens=PLATFORM_MAX_TOKENS))
    return result.content or ""

PATH_RE = re.compile(r"^[A-Za-z0-9_\-][A-Za-z0-9_\-./]{0,79}$")
ALLOWED_EXT = (".html", ".css", ".js", ".json", ".md", ".svg", ".txt")

TOOL_ARGS: dict[str, tuple[str, ...]] = {
    "list_files": (),
    "read_file": ("path",),
    "write_file": ("path", "content"),
    "edit_file": ("path", "old", "new"),
    "delete_file": ("path",),
    "build_preview": (),
    "rename_project": ("name",),
    "publish_project": (),
    "finish": ("message",),
}

SYSTEM_PROMPT = """你是 Atoms 平台的 AI 应用工程师，正在一个真实的项目工作区里为用户构建网页应用。你每次只执行一个操作，平台执行后会把真实结果返回给你，你再根据结果决定下一步。

## 可用工具
- list_files {}：列出项目文件
- read_file {"path"}：读取文件完整内容
- write_file {"path"} + content 代码块：创建或整体覆盖文件
- edit_file {"path"} + old 与 new 代码块：把文件中唯一出现的 old 片段替换为 new，适合小改动
- delete_file {"path"}：删除文件
- build_preview {}：把 index.html 及其引用的本地 css/js 合并成可运行页面并刷新预览，返回构建检查结果
- rename_project {"name"}：设置项目名称（不超过 12 个字）
- publish_project {}：发布为公开链接，仅在用户明确要求发布、上线或分享时使用
- finish {"message"}：结束本轮，用 1-3 句中文向用户总结完成的内容

## 输出格式（严格遵守）
每次只输出一个 JSON 对象：{"thought": "用一两句中文说明现在要做什么以及原因", "tool": "工具名", "args": {...}}
- write_file：args 只放 path，JSON 之后紧跟一个 ```content 代码块，写入完整文件内容
- edit_file：args 只放 path，JSON 之后依次紧跟 ```old 和 ```new 两个代码块
- 除此之外不要输出任何内容

## 工作规范
1. 新项目：先 rename_project 命名，再把应用拆成 index.html、styles.css、app.js，逐个 write_file。入口必须是 index.html，通过 <link rel="stylesheet" href="styles.css"> 和 <script src="app.js"></script> 引用。写完后 build_preview。
2. 修改已有项目：先 read_file 读取要改的文件；小改动用 edit_file，大改动用 write_file；改完必须 build_preview。
3. build_preview 或其他工具报告错误时，先修复再继续。
4. 应用要美观、响应式、功能真实可用，界面文案使用中文；可以使用公共 CDN（如 Tailwind CDN、Chart.js）；数据用 localStorage 保存；不要用 ES module 导入本地文件。
5. 用户只是提问或闲聊时，直接 finish 回答。
6. 每轮最多 24 步，完成后及时 finish。"""


class AgentOutputError(ValueError):
    """Raised when the model output does not follow the tool-call format."""


@dataclass
class AgentAction:
    thought: str
    tool: str
    args: dict[str, Any]


BLOCK_RE = re.compile(r"```(content|old|new)[^\n]*\n(.*?)\n?```", re.DOTALL)


def parse_action(raw: str) -> AgentAction:
    text = (raw or "").strip()
    start = text.find("{")
    if start < 0:
        raise AgentOutputError("缺少 JSON 对象")
    try:
        obj, end = json.JSONDecoder().raw_decode(text, start)
    except json.JSONDecodeError as exc:
        raise AgentOutputError(f"JSON 解析失败：{exc.msg}") from exc
    if not isinstance(obj, dict):
        raise AgentOutputError("根节点必须是 JSON 对象")

    tool = obj.get("tool")
    if tool not in TOOL_ARGS:
        raise AgentOutputError(f"未知工具：{tool}")
    args = obj.get("args") or {}
    if not isinstance(args, dict):
        raise AgentOutputError("args 必须是对象")

    for match in BLOCK_RE.finditer(text[end:]):
        args[match.group(1)] = match.group(2)

    for name in TOOL_ARGS[tool]:
        value = args.get(name)
        if not isinstance(value, str):
            raise AgentOutputError(f"{tool} 缺少参数 {name}")
        if name not in ("new",) and not value.strip():
            raise AgentOutputError(f"{tool} 的参数 {name} 不能为空")

    thought = obj.get("thought")
    return AgentAction(thought=thought.strip() if isinstance(thought, str) else "", tool=tool, args=args)


async def next_action(messages: list[ChatMessage]) -> AgentAction:
    raw = await complete(messages)
    try:
        return parse_action(raw)
    except AgentOutputError as err:
        repair = messages + [
            ChatMessage(role="assistant", content=raw[:4000] or "（空输出）"),
            ChatMessage(role="user", content=f"你的输出格式不正确：{err}。请严格按照规定格式重新输出这一步。"),
        ]
        try:
            return parse_action(await complete(repair))
        except AgentOutputError as exc:
            raise AgentOutputError(f"模型输出格式无法解析：{exc}") from exc


def compact_record(action: AgentAction) -> str:
    """History form of an action; large file bodies are summarized to keep context small."""
    args = dict(action.args)
    if "content" in args:
        args["content"] = f"<已写入 {len(args['content'].splitlines())} 行>"
    for key in ("old", "new"):
        if key in args and len(args[key]) > 400:
            args[key] = args[key][:400] + "…"
    return json.dumps({"thought": action.thought, "tool": action.tool, "args": args}, ensure_ascii=False)


def validate_path(path: str) -> str:
    clean = path.strip().removeprefix("./")
    if not PATH_RE.fullmatch(clean) or ".." in clean:
        raise ValueError(f"非法文件路径：{path}")
    if not clean.lower().endswith(ALLOWED_EXT):
        raise ValueError(f"不支持的文件类型：{path}，仅支持 {' '.join(ALLOWED_EXT)}")
    return clean


LINK_RE = re.compile(r"<link\b[^>]*?href=[\"']([^\"']+)[\"'][^>]*>", re.IGNORECASE)
SCRIPT_RE = re.compile(r"<script\b[^>]*?src=[\"']([^\"']+)[\"'][^>]*>\s*</script>", re.IGNORECASE)
REMOTE_RE = re.compile(r"^(https?:)?//|^data:", re.IGNORECASE)


def _normalize_ref(ref: str) -> str:
    return ref.split("?")[0].split("#")[0].strip().removeprefix("./").removeprefix("/")


def bundle(files: dict[str, str]) -> tuple[str, list[str], int]:
    """Inlines local stylesheets and scripts into index.html; returns html, warnings, inlined count."""
    html = files.get("index.html")
    if html is None:
        raise ValueError("缺少入口文件 index.html")
    warnings: list[str] = []
    inlined = 0

    def link_sub(match: re.Match) -> str:
        nonlocal inlined
        tag, ref = match.group(0), match.group(1)
        if REMOTE_RE.match(ref) or "stylesheet" not in tag.lower():
            return tag
        path = _normalize_ref(ref)
        if path not in files:
            warnings.append(f"index.html 引用的样式文件 {path} 不存在")
            return tag
        inlined += 1
        return f'<style data-file="{path}">\n{files[path]}\n</style>'

    def script_sub(match: re.Match) -> str:
        nonlocal inlined
        tag, ref = match.group(0), match.group(1)
        if REMOTE_RE.match(ref):
            return tag
        path = _normalize_ref(ref)
        if path not in files:
            warnings.append(f"index.html 引用的脚本文件 {path} 不存在")
            return tag
        inlined += 1
        body = files[path].replace("</script", "<\\/script")
        return f'<script data-file="{path}">\n{body}\n</script>'

    result = SCRIPT_RE.sub(script_sub, LINK_RE.sub(link_sub, html))
    lowered = result.lower()
    if "<body" not in lowered:
        warnings.append("index.html 缺少 <body> 标签")
    if "</html>" not in lowered:
        warnings.append("index.html 缺少 </html> 结束标签，文件可能不完整")
    return result, warnings, inlined
