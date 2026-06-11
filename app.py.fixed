"""Cash Flow Tracker API - FastAPI backend."""

from contextlib import asynccontextmanager
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles
from fastapi.responses import FileResponse
from pathlib import Path
from services.db import init_db

@asynccontextmanager
async def lifespan(app: FastAPI):
    init_db()
    yield

app = FastAPI(
    title="Cash Flow Tracker",
    description="AI-powered cash flow planning",
    version="1.0.0",
    lifespan=lifespan
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

from api.health import router as health_router
from api.entries import router as entries_router
from api.settings import router as settings_router
from api.summary import router as summary_router
from api.categories import router as categories_router
from api.audit import router as audit_router
from api.bank import router as bank_router

app.include_router(health_router, prefix="/api", tags=["health"])
app.include_router(entries_router, prefix="/api", tags=["entries"])
app.include_router(settings_router, prefix="/api", tags=["settings"])
app.include_router(summary_router, prefix="/api", tags=["summary"])
app.include_router(categories_router, prefix="/api", tags=["categories"])
app.include_router(audit_router, prefix="/api", tags=["audit"])
app.include_router(bank_router, prefix="/api", tags=["bank"])

static_dir = Path(__file__).parent / "static"
if static_dir.exists():
    app.mount("/static", StaticFiles(directory=str(static_dir)), name="static")

@app.get("/{full_path:path}")
async def serve_spa(full_path: str):
    index_file = static_dir / "index.html"
    if index_file.exists():
        return FileResponse(index_file)
    return {"error": "index.html not found"}

if __name__ == "__main__":
    import uvicorn
    uvicorn.run("app:app", host="0.0.0.0", port=5000, reload=True)
