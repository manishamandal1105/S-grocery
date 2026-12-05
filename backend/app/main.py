from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from .config import settings
from .routers import bills, customers, mahajan, notifications, products, reports, shop, sync

app = FastAPI(
    title="Gramin Dokan API",
    description="FastAPI REST backend for Gramin Dokan (Rural Kirana Shop PWA) powered by Supabase PostgreSQL.",
    version="1.0.0",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.ALLOWED_ORIGINS,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(shop.router)
app.include_router(products.router)
app.include_router(customers.router)
app.include_router(bills.router)
app.include_router(mahajan.router)
app.include_router(reports.router)
app.include_router(sync.router)
app.include_router(notifications.router)


@app.get("/", tags=["Health"])
async def root():
    return {
        "service": "Gramin Dokan FastAPI Backend",
        "status": "running",
        "docs": "/docs",
    }


@app.get("/api/health", tags=["Health"])
async def health_check():
    return {
        "status": "ok",
        "supabase_configured": bool(settings.SUPABASE_URL and settings.SUPABASE_ANON_KEY),
    }
