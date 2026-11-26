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


class PublishRequest(BaseModel):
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


async def _unique_slug(db: AsyncSession) -> str:
    for _ in range(10):
        candidate = secrets.token_hex(4)
        exists = await db.execute(select(Projects.id).where(Projects.slug == candidate))
        if exists.scalar_one_or_none() is None:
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
    if not item.slug:
        item.slug = await _unique_slug(db)
    fallback_name = current_user.name or (current_user.email or "").split("@")[0] or "Atoms 用户"
    item.published_html = item.html_code
    item.is_published = True
    item.published_at = datetime.now(timezone.utc).isoformat()
    item.author_name = (data.author_name or "").strip()[:40] or fallback_name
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
