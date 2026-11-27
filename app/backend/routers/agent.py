import logging
from datetime import datetime, timezone
from typing import Literal, Optional

from core.database import get_db
from dependencies.auth import get_current_user
from fastapi import APIRouter, Depends, HTTPException
from models.project_files import ProjectFiles
from models.projects import Projects
from pydantic import BaseModel, Field
from routers.publish import _unique_slug
from schemas.aihub import ChatMessage
from schemas.auth import UserResponse
from services.agent_runner import (
    MAX_STEPS,
    SYSTEM_PROMPT,
    AgentAction,
    AgentOutputError,
    agent_provider,
    bundle,
    compact_record,
    next_action,
    validate_path,
)
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/api/v1/agent", tags=["agent"])

INSUFFICIENT_BALANCE_CODE = "insufficient_ai_balance"
WALLET_TOPUP_URL = "https://atoms.dev/dashboard?settings=cloudAiBalance"
WALLET_HELP_URL = "https://help.atoms.dev/en/articles/12129567-ai-and-cloud-wallet"
DEEPSEEK_TOPUP_URL = "https://platform.deepseek.com/top_up"


def _is_insufficient_balance(exc: BaseException) -> bool:
    """Detects insufficient balance from the Atoms gateway or from DeepSeek's own 402 response."""
    seen: set[int] = set()
    current: Optional[BaseException] = exc
    while current is not None and id(current) not in seen:
        seen.add(id(current))
        if getattr(current, "code", None) in (INSUFFICIENT_BALANCE_CODE, "insufficient_balance_error"):
            return True
        body = getattr(current, "body", None)
        if isinstance(body, dict):
            error = body.get("error", body)
            if isinstance(error, dict):
                if error.get("code") in (INSUFFICIENT_BALANCE_CODE, "insufficient_balance_error"):
                    return True
                if error.get("type") in (INSUFFICIENT_BALANCE_CODE, "insufficient_balance_error"):
                    return True
        text = str(current)
        if INSUFFICIENT_BALANCE_CODE in text or "insufficient_balance" in text or "Insufficient Balance" in text:
            return True
        current = current.__cause__ or current.__context__
    return False


def _insufficient_balance_error() -> HTTPException:
    if agent_provider() == "deepseek":
        return HTTPException(
            status_code=402,
            detail={
                "code": INSUFFICIENT_BALANCE_CODE,
                "message": "DeepSeek 账户余额不足，模型无法继续执行。本项目通过 DeepSeek 官方接口调用 deepseek-chat，请在 DeepSeek 开放平台充值后重试。",
                "topup_url": DEEPSEEK_TOPUP_URL,
                "help_url": "https://platform.deepseek.com",
            },
        )
    return HTTPException(
        status_code=402,
        detail={
            "code": INSUFFICIENT_BALANCE_CODE,
            "message": "当前 Atoms 账号的 AI 余额不足，模型无法继续执行。请在 Atoms 的 Cloud & AI 钱包充值后重试。",
            "topup_url": WALLET_TOPUP_URL,
            "help_url": WALLET_HELP_URL,
        },
    )


class Turn(BaseModel):
    role: Literal["user", "assistant"]
    content: str


class StepRequest(BaseModel):
    project_id: int
    prompt: str = Field(..., min_length=1, max_length=4000)
    conversation: list[Turn] = Field(default_factory=list)
    history: list[Turn] = Field(default_factory=list)
    step: int = Field(0, ge=0)


class StepResponse(BaseModel):
    thought: str
    tool: str
    label: str
    detail: Optional[str] = None
    status: Literal["done", "error"]
    observation: str
    record: str
    observation_record: str
    done: bool
    final_message: Optional[str] = None
    files_changed: bool = False
    file_path: Optional[str] = None


class ToolError(Exception):
    pass


async def _get_project(db: AsyncSession, project_id: int, user_id: str) -> Projects:
    result = await db.execute(select(Projects).where(Projects.id == project_id, Projects.user_id == user_id))
    project = result.scalar_one_or_none()
    if project is None:
        raise HTTPException(status_code=404, detail="项目不存在")
    return project


async def _get_files(db: AsyncSession, project_id: int, user_id: str) -> list[ProjectFiles]:
    result = await db.execute(
        select(ProjectFiles)
        .where(ProjectFiles.project_id == project_id, ProjectFiles.user_id == user_id)
        .order_by(ProjectFiles.path)
    )
    return list(result.scalars().all())


def _line_count(text: Optional[str]) -> int:
    return len((text or "").splitlines())


def _listing(files: list[ProjectFiles]) -> str:
    if not files:
        return "（项目还没有文件）"
    return "\n".join(f"- {f.path}（{_line_count(f.content)} 行）" for f in files)


def _build_messages(data: StepRequest, project_name: str, listing: str) -> list[ChatMessage]:
    messages = [ChatMessage(role="system", content=SYSTEM_PROMPT)]
    for turn in data.conversation[-8:]:
        messages.append(ChatMessage(role=turn.role, content=turn.content[:2000]))
    messages.append(
        ChatMessage(
            role="user",
            content=(
                f"用户的新需求：{data.prompt}\n\n项目名称：{project_name}\n当前项目文件：\n{listing}\n\n"
                "请输出第一步操作。"
            ),
        )
    )
    for turn in data.history[-40:]:
        messages.append(ChatMessage(role=turn.role, content=turn.content[:12000]))
    if data.step >= MAX_STEPS - 3:
        messages.append(ChatMessage(role="user", content="本轮步数即将用完，请尽快完成 build_preview 并 finish。"))
    return messages


async def _execute(
    db: AsyncSession, project: Projects, user: UserResponse, action: AgentAction
) -> tuple[StepResponse, bool]:
    """Runs one tool for real against the project; returns the response and whether data changed."""
    uid = str(user.id)
    args = action.args
    tool = action.tool
    files = await _get_files(db, project.id, uid)
    by_path = {f.path: f for f in files}
    files_changed = False
    file_path: Optional[str] = None
    done = False
    final_message: Optional[str] = None

    def reply(label: str, observation: str, detail: Optional[str] = None, status: str = "done") -> StepResponse:
        return StepResponse(
            thought=action.thought,
            tool=tool,
            label=label,
            detail=detail,
            status=status,  # type: ignore[arg-type]
            observation=observation[:3000],
            record=compact_record(action),
            observation_record=f"工具 {tool} 执行结果（{'成功' if status == 'done' else '失败'}）：\n{observation[:30000]}",
            done=done,
            final_message=final_message,
            files_changed=files_changed,
            file_path=file_path,
        )

    try:
        if tool == "list_files":
            return reply("查看项目文件", _listing(files), f"{len(files)} 个文件"), False

        if tool == "read_file":
            path = validate_path(args["path"])
            item = by_path.get(path)
            if item is None:
                raise ToolError(f"文件 {path} 不存在。现有文件：\n{_listing(files)}")
            file_path = path
            return reply(f"读取 {path}", item.content or "", f"{_line_count(item.content)} 行"), False

        if tool == "write_file":
            path = validate_path(args["path"])
            content = args["content"]
            item = by_path.get(path)
            created = item is None
            if created:
                db.add(ProjectFiles(project_id=project.id, path=path, content=content, user_id=uid))
            else:
                item.content = content
            files_changed, file_path = True, path
            lines = _line_count(content)
            verb = "创建" if created else "覆盖写入"
            return reply(f"{verb} {path}", f"已{verb} {path}，共 {lines} 行。", f"{lines} 行"), True

        if tool == "edit_file":
            path = validate_path(args["path"])
            item = by_path.get(path)
            if item is None:
                raise ToolError(f"文件 {path} 不存在，无法编辑")
            source = item.content or ""
            count = source.count(args["old"])
            if count == 0:
                raise ToolError(f"在 {path} 中没有找到要替换的片段，请先 read_file 确认原文后再编辑")
            if count > 1:
                raise ToolError(f"在 {path} 中找到 {count} 处相同片段，请提供更长、唯一的片段")
            item.content = source.replace(args["old"], args["new"], 1)
            files_changed, file_path = True, path
            delta = _line_count(item.content) - _line_count(source)
            sign = f"+{delta}" if delta >= 0 else str(delta)
            return reply(f"编辑 {path}", f"已替换 {path} 中的 1 处片段（行数变化 {sign}）。", f"{sign} 行"), True

        if tool == "delete_file":
            path = validate_path(args["path"])
            item = by_path.get(path)
            if item is None:
                raise ToolError(f"文件 {path} 不存在")
            await db.delete(item)
            files_changed = True
            return reply(f"删除 {path}", f"已删除 {path}。"), True

        if tool == "build_preview":
            html, warnings, inlined = bundle({f.path: f.content or "" for f in files})
            project.html_code = html
            report = f"构建完成：入口 index.html，合并了 {inlined} 个本地资源，预览已刷新。"
            if warnings:
                report += "\n发现以下问题，请修复后重新构建：\n" + "\n".join(f"- {w}" for w in warnings)
            detail = f"{len(warnings)} 个问题" if warnings else "预览已刷新"
            return reply("构建并刷新预览", report, detail, "error" if warnings else "done"), True

        if tool == "rename_project":
            name = args["name"].strip()[:40]
            project.name = name
            return reply("重命名项目", f"项目已命名为「{name}」。", name), True

        if tool == "publish_project":
            if not (project.html_code or "").strip():
                raise ToolError("项目还没有构建出可运行页面，请先 build_preview")
            if not project.slug:
                project.slug = await _unique_slug(db)
            project.published_html = project.html_code
            project.is_published = True
            project.published_at = datetime.now(timezone.utc).isoformat()
            if not project.author_name:
                project.author_name = user.name or (user.email or "").split("@")[0] or "Atoms 用户"
            return reply("发布应用", f"已发布，公开访问路径：/p/{project.slug}", f"/p/{project.slug}"), True

        if tool == "finish":
            done = True
            final_message = args["message"].strip()
            return reply("完成", final_message), False

        raise ToolError(f"未知工具 {tool}")
    except (ToolError, ValueError) as exc:
        return reply(f"{tool} 执行失败", str(exc), status="error"), False


@router.post("/step", response_model=StepResponse)
async def run_step(
    data: StepRequest,
    current_user: UserResponse = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    uid = str(current_user.id)
    project = await _get_project(db, data.project_id, uid)
    files = await _get_files(db, project.id, uid)
    if not files and (project.html_code or "").strip():
        db.add(ProjectFiles(project_id=project.id, path="index.html", content=project.html_code, user_id=uid))
        await db.flush()
        files = await _get_files(db, project.id, uid)
    messages = _build_messages(data, project.name, _listing(files))
    await db.commit()

    if data.step >= MAX_STEPS:
        action = AgentAction(thought="", tool="finish", args={"message": f"本轮已执行 {MAX_STEPS} 步，先停在这里，可以继续告诉我接下来要做什么。"})
    else:
        try:
            action = await next_action(messages)
        except AgentOutputError as exc:
            raise HTTPException(status_code=502, detail=str(exc)) from exc
        except HTTPException:
            raise
        except Exception as exc:
            if _is_insufficient_balance(exc):
                logger.warning("Agent model call rejected: insufficient balance (provider=%s)", agent_provider())
                raise _insufficient_balance_error() from exc
            logger.exception("Agent model call failed")
            raise HTTPException(status_code=502, detail="模型调用失败，请稍后重试") from exc

    project = await _get_project(db, data.project_id, uid)
    response, changed = await _execute(db, project, current_user, action)
    if changed:
        await db.commit()
    else:
        await db.rollback()
    return response
