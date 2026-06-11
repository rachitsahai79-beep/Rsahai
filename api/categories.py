"""Category management endpoints for hierarchical category system."""

from typing import Optional, List
from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel
from sqlalchemy.orm import Session
from sqlalchemy import and_, or_

from services.db import get_db, Category

router = APIRouter()


class CategoryNode(BaseModel):
    """A category node in the tree structure."""
    id: int
    key: str
    label: str
    type: str
    parent_id: Optional[int] = None
    children: List['CategoryNode'] = []

    class Config:
        from_attributes = True


class CategoryListResponse(BaseModel):
    """Response containing category tree."""
    type: str  # 'expense' or 'income'
    categories: List[CategoryNode]


def build_category_tree(db: Session, entry_type: str) -> List[CategoryNode]:
    """
    Build a tree of categories for a given type.

    Returns a list of root categories (parent_id is None) with nested children.
    """
    # Fetch all categories of the given type
    all_cats = db.query(Category).filter(Category.type == entry_type).all()

    if not all_cats:
        return []

    # Build a dict for quick lookup
    cat_dict = {cat.id: cat for cat in all_cats}

    # Build tree structure
    def build_node(cat_id: int) -> CategoryNode:
        cat = cat_dict[cat_id]
        # Find children
        children = [
            build_node(c.id) for c in all_cats
            if c.parent_id == cat_id
        ]
        return CategoryNode(
            id=cat.id,
            key=cat.key,
            label=cat.label,
            type=cat.type,
            parent_id=cat.parent_id,
            children=sorted(children, key=lambda x: x.label)
        )

    # Get root categories (no parent)
    root_categories = [cat for cat in all_cats if cat.parent_id is None]
    tree = [build_node(cat.id) for cat in sorted(root_categories, key=lambda x: x.sort_order or 0)]

    return tree


@router.get("/categories/tree", response_model=List[CategoryNode])
async def get_category_tree(
    db: Session = Depends(get_db),
    type: str = Query("expense", description="'expense' or 'income'"),
):
    """
    Get the hierarchical category tree for a given type.

    Returns categories organized in parent-child hierarchy, suitable for
    dropdown rendering with optgroups and indentation.
    """
    try:
        if type not in ["expense", "income"]:
            raise HTTPException(status_code=400, detail="Invalid type: must be 'expense' or 'income'")

        tree = build_category_tree(db, type)
        return tree

    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


@router.get("/categories", response_model=List[dict])
async def list_categories(
    db: Session = Depends(get_db),
    type: Optional[str] = Query(None, description="Filter by type: 'expense' or 'income'"),
    parent_id: Optional[int] = Query(None, description="Filter by parent category ID"),
):
    """
    List all categories with optional filtering.

    Returns a flat list of categories (not hierarchical).
    """
    try:
        query = db.query(Category)

        if type:
            query = query.filter(Category.type == type)

        if parent_id is not None:
            query = query.filter(Category.parent_id == parent_id)

        categories = query.order_by(Category.sort_order).all()

        return [
            {
                "id": cat.id,
                "key": cat.key,
                "label": cat.label,
                "type": cat.type,
                "parent_id": cat.parent_id,
                "is_system": cat.is_system,
            }
            for cat in categories
        ]

    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


@router.post("/categories")
async def create_category(
    type_: str = Query(..., description="'expense' or 'income'"),
    label: str = Query(..., description="Category label"),
    parent_id: Optional[int] = Query(None, description="Parent category ID for hierarchy"),
    db: Session = Depends(get_db)
):
    """Create a user-defined category."""
    try:
        cat = Category(
            type=type_,
            key=label.lower().replace(" ", "_"),
            label=label,
            parent_id=parent_id,
            is_system=0  # User-defined
        )
        db.add(cat)
        db.commit()
        return {"id": cat.id, "message": f"Category '{label}' created"}
    except Exception as e:
        db.rollback()
        raise HTTPException(status_code=500, detail=str(e))


@router.delete("/categories/{category_id}")
async def delete_category(
    category_id: int,
    db: Session = Depends(get_db)
):
    """Delete a user-defined category."""
    try:
        cat = db.query(Category).filter(Category.id == category_id).first()
        if not cat:
            raise HTTPException(status_code=404, detail="Category not found")
        if cat.is_system:
            raise HTTPException(status_code=400, detail="Cannot delete system categories")
        
        db.delete(cat)
        db.commit()
        return {"message": f"Category deleted"}
    except HTTPException:
        raise
    except Exception as e:
        db.rollback()
        raise HTTPException(status_code=500, detail=str(e))
