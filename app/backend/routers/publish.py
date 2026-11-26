import re
import secrets
from datetime import datetime, timezone
from typing import Optional

from core.database import get_db
from dependencies.auth import get_current_user
from fastapi import APIRouter, Depends, HTTPException
from models.projects import Projects
from pydantic import BaseModel
from schemas.auth import UserResponse
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

router = APIRouter(prefix="/api/v1/publish", tags=["publish"])

SLUG_RE = re.compile(r"^[a-z0-9](?:[a-z0-9-]{1,30})[a-z0-9]$")


class PublishRequest(BaseModel):
    name: Optional[str] = None
    description: Optional[str] = None
    slug: Optional[str] = None
    author_name: Optional[str] = None


class PublishResponse(BaseModel):
    id: int
    slug: Optional[str] = None
    is_published: bool
    published_at: Optional[str] = None
    author_name: Optional[str] = None


class GalleryItem(BaseModel):
    id: int
    name: str
    description: Optional[str] = None
    slug: str
    author_name: Optional[str] = None
    published_at: Optional[str] = None
    published_html: Optional[str] = None


class GalleryResponse(BaseModel):
    items: list[GalleryItem]


class PublicApp(BaseModel):
    name: str
    description: Optional[str] = None
    author_name: Optional[str] = None
    published_at: Optional[str] = None
    published_html: str


async def _get_owned(db: AsyncSession, project_id: int, user_id: str) -> Projects:
    result = await db.execute(
        select(Projects).where(Projects.id == project_id, Projects.user_id == user_id)
    )
    item = result.scalar_one_or_none()
    if item is None:
        raise HTTPException(status_code=404, detail="项目不存在")
    return item


async def _slug_taken(db: AsyncSession, slug: str, exclude_id: int | None = None) -> bool:
    statement = select(Projects.id).where(Projects.slug == slug)
    if exclude_id is not None:
        statement = statement.where(Projects.id != exclude_id)
    result = await db.execute(statement.limit(1))
    return result.scalar_one_or_none() is not None


async def _unique_slug(db: AsyncSession) -> str:
    for _ in range(10):
        candidate = secrets.token_hex(4)
        if not await _slug_taken(db, candidate):
            return candidate
    raise HTTPException(status_code=500, detail="生成发布链接失败，请重试")


def _to_response(item: Projects) -> PublishResponse:
    return PublishResponse(
        id=item.id,
        slug=item.slug,
        is_published=bool(item.is_published),
        published_at=item.published_at,
        author_name=item.author_name,
    )


@router.get("/gallery", response_model=GalleryResponse)
async def gallery(db: AsyncSession = Depends(get_db)):
    result = await db.execute(
        select(Projects)
        .where(Projects.is_published.is_(True))
        .order_by(Projects.published_at.desc())
        .limit(12)
    )
    items = [
        GalleryItem(
            id=row.id,
            name=row.name,
            description=row.description,
            slug=row.slug or "",
            author_name=row.author_name,
            published_at=row.published_at,
            published_html=row.published_html,
        )
        for row in result.scalars().all()
        if row.slug
    ]
    return GalleryResponse(items=items)


@router.get("/public/{slug}", response_model=PublicApp)
async def public_app(slug: str, db: AsyncSession = Depends(get_db)):
    result = await db.execute(
        select(Projects).where(Projects.slug == slug, Projects.is_published.is_(True))
    )
    item = result.scalar_one_or_none()
    if item is None or not item.published_html:
        raise HTTPException(status_code=404, detail="该应用不存在或已取消发布")
    return PublicApp(
        name=item.name,
        description=item.description,
        author_name=item.author_name,
        published_at=item.published_at,
        published_html=item.published_html,
    )


@router.post("/{project_id}", response_model=PublishResponse)
async def publish(
    project_id: int,
    data: PublishRequest,
    current_user: UserResponse = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    item = await _get_owned(db, project_id, str(current_user.id))
    if not item.html_code or not item.html_code.strip():
        raise HTTPException(status_code=400, detail="项目还没有可发布的页面，先让 AI 生成应用")

    requested_slug = (data.slug or "").strip().lower()
    if requested_slug:
        if not SLUG_RE.fullmatch(requested_slug):
            raise HTTPException(
                status_code=400, detail="链接后缀需为 3-32 位小写字母、数字或短横线，且不能以短横线开头或结尾"
            )
        if await _slug_taken(db, requested_slug, exclude_id=item.id):
            raise HTTPException(status_code=409, detail="这个链接已被其他应用占用，换一个试试")
        item.slug = requested_slug
    elif not item.slug:
        item.slug = await _unique_slug(db)

    if data.name and data.name.strip():
        item.name = data.name.strip()[:40]
    if data.description is not None:
        item.description = data.description.strip()[:200]

    fallback_name = current_user.name or (current_user.email or "").split("@")[0] or "Atoms 用户"
    author = (data.author_name or "").strip()[:40] or item.author_name or fallback_name
    item.author_name = author
    item.published_html = item.html_code
    item.is_published = True
    item.published_at = datetime.now(timezone.utc).isoformat()
    await db.commit()
    return _to_response(item)


@router.post("/{project_id}/unpublish", response_model=PublishResponse)
async def unpublish(
    project_id: int,
    current_user: UserResponse = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    item = await _get_owned(db, project_id, str(current_user.id))
    item.is_published = False
    await db.commit()
    return _to_response(item)
