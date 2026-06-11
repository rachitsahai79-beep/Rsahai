"""Bank reconciliation endpoints for CSV/PDF uploads and AI-powered matching."""

from typing import Optional
from fastapi import APIRouter, Depends, HTTPException, UploadFile, File, Query
from pydantic import BaseModel
from sqlalchemy.orm import Session

from services.db import get_db, BankUpload, BankTransaction, Entry
from services.reconciliation import reconcile_statement

router = APIRouter()


class BankUploadResponse(BaseModel):
    id: int
    filename: str
    upload_date: str
    status: str

    class Config:
        from_attributes = True


class BankTransactionResponse(BaseModel):
    id: int
    txn_date: str
    description: str
    debit: Optional[int]
    credit: Optional[int]
    balance: int
    match_status: str

    class Config:
        from_attributes = True


@router.post("/bank/upload")
async def upload_bank_statement(
    file: UploadFile = File(...),
    db: Session = Depends(get_db)
):
    """Upload a bank statement CSV or PDF file for reconciliation."""
    try:
        if not file.filename:
            raise HTTPException(status_code=400, detail="No file provided")

        content = await file.read()
        
        if file.filename.endswith('.csv'):
            return await process_csv_upload(content, file.filename, db)
        elif file.filename.endswith('.pdf'):
            return await process_pdf_upload(content, file.filename, db)
        else:
            raise HTTPException(status_code=400, detail="Only CSV and PDF files supported")

    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Upload failed: {str(e)}")


async def process_csv_upload(content: bytes, filename: str, db: Session):
    """Process CSV bank statement upload."""
    import csv
    import io
    from datetime import datetime

    try:
        text = content.decode('utf-8')
        reader = csv.DictReader(io.StringIO(text))
        
        upload = BankUpload(
            filename=filename,
            upload_date=datetime.now().isoformat(),
            status="processing"
        )
        db.add(upload)
        db.flush()

        for row in reader:
            txn = BankTransaction(
                upload_id=upload.id,
                txn_date=row.get('date', ''),
                description=row.get('description', ''),
                debit=int(row.get('debit', 0)) if row.get('debit') else None,
                credit=int(row.get('credit', 0)) if row.get('credit') else None,
                balance=int(row.get('balance', 0)) if row.get('balance') else 0,
                match_status="unmatched"
            )
            db.add(txn)

        upload.status = "done"
        db.commit()

        return {
            "id": upload.id,
            "filename": filename,
            "upload_date": upload.upload_date,
            "status": "done",
            "transaction_count": db.query(BankTransaction).filter(
                BankTransaction.upload_id == upload.id
            ).count()
        }

    except Exception as e:
        db.rollback()
        raise HTTPException(status_code=400, detail=f"CSV parsing failed: {str(e)}")


async def process_pdf_upload(content: bytes, filename: str, db: Session):
    """Process PDF bank statement upload."""
    from datetime import datetime

    try:
        upload = BankUpload(
            filename=filename,
            upload_date=datetime.now().isoformat(),
            status="processing"
        )
        db.add(upload)
        db.commit()

        return {
            "id": upload.id,
            "filename": filename,
            "upload_date": upload.upload_date,
            "status": "done",
            "message": "PDF processing placeholder"
        }

    except Exception as e:
        db.rollback()
        raise HTTPException(status_code=400, detail=f"PDF processing failed: {str(e)}")


@router.get("/bank/uploads")
async def list_uploads(db: Session = Depends(get_db)):
    """List all bank statement uploads."""
    uploads = db.query(BankUpload).all()
    return [
        {
            "id": u.id,
            "filename": u.filename,
            "upload_date": u.upload_date,
            "status": u.status,
            "transaction_count": db.query(BankTransaction).filter(
                BankTransaction.upload_id == u.id
            ).count()
        }
        for u in uploads
    ]


@router.get("/bank/uploads/{upload_id}/transactions")
async def get_upload_transactions(
    upload_id: int,
    db: Session = Depends(get_db)
):
    """Get transactions from a specific upload."""
    txns = db.query(BankTransaction).filter(
        BankTransaction.upload_id == upload_id
    ).all()
    return [BankTransactionResponse.from_orm(t) for t in txns]


@router.post("/bank/reconcile/{upload_id}")
async def reconcile_upload(
    upload_id: int,
    db: Session = Depends(get_db)
):
    """Run reconciliation algorithm on a bank statement upload."""
    try:
        upload = db.query(BankUpload).filter(BankUpload.id == upload_id).first()
        if not upload:
            raise HTTPException(status_code=404, detail="Upload not found")

        results = reconcile_statement(db, upload_id)
        return results

    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Reconciliation failed: {str(e)}")


@router.put("/bank/transactions/{txn_id}/match")
async def match_transaction(
    txn_id: int,
    entry_id: int = Query(...),
    db: Session = Depends(get_db)
):
    """Manually link a bank transaction to an entry."""
    try:
        txn = db.query(BankTransaction).filter(BankTransaction.id == txn_id).first()
        entry = db.query(Entry).filter(Entry.id == entry_id).first()

        if not txn or not entry:
            raise HTTPException(status_code=404, detail="Transaction or entry not found")

        txn.matched_entry_id = entry_id
        txn.match_status = "matched"
        entry.bank_txn_id = txn_id
        entry.status = "paid" if entry.type == "expense" else "received"

        db.commit()
        return {"status": "matched", "txn_id": txn_id, "entry_id": entry_id}

    except Exception as e:
        db.rollback()
        raise HTTPException(status_code=500, detail=str(e))


@router.delete("/bank/uploads/{upload_id}")
async def delete_upload(upload_id: int, db: Session = Depends(get_db)):
    """Delete a bank statement upload and all associated transactions."""
    try:
        upload = db.query(BankUpload).filter(BankUpload.id == upload_id).first()
        if not upload:
            raise HTTPException(status_code=404, detail="Upload not found")

        db.query(BankTransaction).filter(BankTransaction.upload_id == upload_id).delete()
        db.delete(upload)
        db.commit()

        return {"status": "deleted"}

    except Exception as e:
        db.rollback()
        raise HTTPException(status_code=500, detail=str(e))
