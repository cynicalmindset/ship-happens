from typing import Optional
from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from app.database.connection import get_db
from app.services.data_pipeline_service import (
    build_synthetic_batch,
    build_dirty_feed_batch,
    ingest_batch_payload,
)

router = APIRouter()


class GenerateDataRequest(BaseModel):
    orders_count: int = Field(default=160, ge=1, le=500)
    include_sla_breaches: bool = True
    include_billing_overcharges: bool = True
    include_cancelled_invoices: bool = True
    include_stalled: bool = True
    include_orphans: bool = True
    include_duplicates: bool = True
    include_out_of_order: bool = True
    include_invalid_records: bool = True
    orphans_count: Optional[int] = Field(default=None, ge=0, le=20)
    duplicates_count: Optional[int] = Field(default=None, ge=0, le=20)
    invalid_records_count: Optional[int] = Field(default=None, ge=0, le=20)
    seed: Optional[int] = None
    actor: Optional[str] = "Ops Analyst (Demo)"
    preview_only: bool = False


class ImportBatchRequest(BaseModel):
    source_name: str = "Synthetic Batch"
    orders: list[dict]
    tracking_events: list[dict]
    invoices: list[dict]
    actor: Optional[str] = "Ops Analyst (Demo)"


class DirtyFeedPreviewRequest(BaseModel):
    seed: Optional[int] = None


class DirtyFeedImportRequest(BaseModel):
    seed: Optional[int] = None
    source_name: Optional[str] = None
    orders: Optional[list[dict]] = None
    tracking_events: Optional[list[dict]] = None
    invoices: Optional[list[dict]] = None
    actor: Optional[str] = "Ops Analyst (Demo)"


@router.post("/preview")
def preview_synthetic_data(
    payload: GenerateDataRequest,
    db: Session = Depends(get_db),
):
    try:
        return build_synthetic_batch(
            db=db,
            orders_count=payload.orders_count,
            include_sla_breaches=payload.include_sla_breaches,
            include_billing_overcharges=payload.include_billing_overcharges,
            include_cancelled_invoices=payload.include_cancelled_invoices,
            include_stalled=payload.include_stalled,
            include_orphans=payload.include_orphans,
            include_duplicates=payload.include_duplicates,
            include_out_of_order=payload.include_out_of_order,
            include_invalid_records=payload.include_invalid_records,
            orphans_count=payload.orphans_count,
            duplicates_count=payload.duplicates_count,
            invalid_records_count=payload.invalid_records_count,
            seed=payload.seed,
        )
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc))


@router.post("/import")
def import_previewed_batch(
    payload: ImportBatchRequest,
    db: Session = Depends(get_db),
):
    result = ingest_batch_payload(
        db=db,
        source_name=payload.source_name,
        orders=payload.orders,
        tracking_events=payload.tracking_events,
        invoices=payload.invoices,
        actor=payload.actor,
        action_name="GENERATE_DATA",
    )
    if result.get("duplicate_batch"):
        raise HTTPException(status_code=409, detail=result["message"])
    return result


@router.post("/generate")
def generate_synthetic_data(
    payload: GenerateDataRequest,
    db: Session = Depends(get_db),
):
    try:
        batch = build_synthetic_batch(
            db=db,
            orders_count=payload.orders_count,
            include_sla_breaches=payload.include_sla_breaches,
            include_billing_overcharges=payload.include_billing_overcharges,
            include_cancelled_invoices=payload.include_cancelled_invoices,
            include_stalled=payload.include_stalled,
            include_orphans=payload.include_orphans,
            include_duplicates=payload.include_duplicates,
            include_out_of_order=payload.include_out_of_order,
            include_invalid_records=payload.include_invalid_records,
            orphans_count=payload.orphans_count,
            duplicates_count=payload.duplicates_count,
            invalid_records_count=payload.invalid_records_count,
            seed=payload.seed,
        )
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc))

    if payload.preview_only:
        return batch

    result = ingest_batch_payload(
        db=db,
        source_name=batch["source_name"],
        orders=batch["orders"],
        tracking_events=batch["tracking_events"],
        invoices=batch["invoices"],
        actor=payload.actor,
        action_name="GENERATE_DATA",
    )
    if result.get("duplicate_batch"):
        raise HTTPException(status_code=409, detail=result["message"])
    return result


@router.post("/dirty-feed/preview")
def preview_dirty_feed(
    payload: DirtyFeedPreviewRequest = DirtyFeedPreviewRequest(),
    db: Session = Depends(get_db),
):
    return build_dirty_feed_batch(db=db, seed=payload.seed)


@router.post("/dirty-feed/import")
def import_dirty_feed(
    payload: DirtyFeedImportRequest,
    db: Session = Depends(get_db),
):
    if (
        payload.orders is not None
        and payload.tracking_events is not None
        and payload.invoices is not None
    ):
        source_name = payload.source_name or "Dirty Feed Simulation"
        orders = payload.orders
        tracking_events = payload.tracking_events
        invoices = payload.invoices
    else:
        batch = build_dirty_feed_batch(db=db, seed=payload.seed)
        source_name = batch["source_name"]
        orders = batch["orders"]
        tracking_events = batch["tracking_events"]
        invoices = batch["invoices"]

    result = ingest_batch_payload(
        db=db,
        source_name=source_name,
        orders=orders,
        tracking_events=tracking_events,
        invoices=invoices,
        actor=payload.actor,
        action_name="IMPORT_DIRTY_FEED",
    )
    if result.get("duplicate_batch"):
        raise HTTPException(status_code=409, detail=result["message"])
    return result