from contextlib import asynccontextmanager
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.database.init_db import ensure_schema_extensions
from app.api import (
    dashboard,
    exceptions,
    orders,
    quarantine,
    tracking,
    invoices,
    audit_logs,
    batches,
    simulation,
    reports,
)


@asynccontextmanager
async def lifespan(app: FastAPI):
    ensure_schema_extensions()
    yield


app = FastAPI(
    title="Ship Happens API",
    description="Logistics reconciliation and financial risk platform",
    version="1.1.0",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(dashboard.router, prefix="/api/dashboard", tags=["Dashboard"])
app.include_router(exceptions.router, prefix="/api/exceptions", tags=["Exceptions"])
app.include_router(orders.router, prefix="/api/orders", tags=["Orders"])
app.include_router(tracking.router, prefix="/api/tracking", tags=["Tracking"])
app.include_router(invoices.router, prefix="/api/invoices", tags=["Invoices"])
app.include_router(quarantine.router, prefix="/api/quarantine", tags=["Quarantine"])
app.include_router(batches.router, prefix="/api/batches", tags=["Batches"])
app.include_router(audit_logs.router, prefix="/api/audit-logs", tags=["Audit Logs"])
app.include_router(simulation.router, prefix="/api/simulation", tags=["Simulation"])
app.include_router(reports.router, prefix="/api/reports", tags=["Reports"])


@app.get("/")
def root():
    return {"message": "Ship Happens API is running!"}


@app.get("/health")
def health():
    return {"status": "healthy"}
