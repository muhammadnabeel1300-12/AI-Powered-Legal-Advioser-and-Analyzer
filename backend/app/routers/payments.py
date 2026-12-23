"""Payments and subscriptions, ready for a Pakistani gateway (JazzCash, Easypaisa, PayFast, bank transfer).

No gateway is connected yet, so a payment is created as "initiated" and can only become "succeeded" through a
verified provider webhook. Nothing in this API marks a payment as paid on the client's word. Card numbers, CVV
and wallet PINs never reach this server (the gateway's hosted page collects them) and the database validator
rejects documents that contain such fields.
"""
import secrets

from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel, Field
from pymongo.database import Database
from pymongo.errors import DuplicateKeyError

from ..config import settings
from ..db import get_db
from ..deps import citizen, current_user, require_permission
from ..schema import PAY_PROVIDERS, PAY_STATUS, SUB_STATUS
from ..services.activity import audit
from ..utils import Page, found, now, oid, one_of, out, paged

router = APIRouter(prefix="/api/payments", tags=["payments"])


class PaymentIn(BaseModel):
    purpose: str = Field(pattern="^(consultation|appointment)$")
    serviceId: str                          # conversation id (consultation) or appointment id
    provider: str


class RefundIn(BaseModel):
    amountMinor: int = Field(ge=1)
    reason: str = Field(min_length=3, max_length=300)


def _ref() -> str:
    return f"PAY-{now():%Y%m%d}-{secrets.token_hex(4).upper()}"


@router.post("", status_code=201)
def create_payment(body: PaymentIn, user: dict = Depends(citizen), db: Database = Depends(get_db)):
    if body.provider not in PAY_PROVIDERS or body.provider == "offline":
        raise HTTPException(422, "Choose JazzCash, Easypaisa, PayFast or bank transfer")
    if body.purpose == "consultation":
        svc = found(db.conversations.find_one({"_id": oid(body.serviceId, "Consultation"), "citizenId": user["_id"], "status": "accepted"}), "Accepted consultation")
        lawyer_id, svc_type = svc["lawyerId"], "conversation"
    else:
        svc = found(db.appointments.find_one({"_id": oid(body.serviceId, "Appointment"), "citizenId": user["_id"], "status": {"$in": ["requested", "confirmed"]}}), "Appointment")
        lawyer_id, svc_type = svc["lawyerId"], "appointment"
    lp = found(db.lawyers.find_one({"_id": lawyer_id}), "Lawyer")
    amount = lp.get("consultationFee", {}).get("amount", 0) * 100          # price comes from the server, never from the client
    if amount <= 0:
        raise HTTPException(409, "This lawyer has not set a consultation fee")
    open_ = db.payments.find_one({"payerId": user["_id"], "serviceRef.id": svc["_id"], "status": {"$in": ["initiated", "pending", "succeeded"]}})
    if open_:
        raise HTTPException(409, f"A payment for this already exists ({open_['reference']})")
    t = now()
    doc = {"reference": _ref(), "payerId": user["_id"], "payeeLawyerId": lawyer_id, "purpose": body.purpose,
           "serviceRef": {"type": svc_type, "id": svc["_id"]}, "amountMinor": amount, "currency": "PKR", "provider": body.provider,
           "providerTxnId": None, "status": "initiated", "statusHistory": [{"status": "initiated", "at": t, "source": "user", "note": None}],
           "refunds": [], "failureReason": None, "paidAt": None, "createdAt": t, "updatedAt": t}
    try:
        doc["_id"] = db.payments.insert_one(doc).inserted_id
    except DuplicateKeyError:
        raise HTTPException(409, "A payment for this already exists")
    audit(db, user, "payment.initiate", "payment", "payment", doc["reference"], {"provider": body.provider, "amountMinor": amount})
    nxt = {"action": "redirect", "provider": body.provider} if settings.payment_provider else \
          {"action": "gateway_not_configured", "message": "Online payment is not connected yet. No money was taken."}
    return {"payment": out(doc), "next": nxt}


@router.get("")
def list_payments(p: Page = Depends(), status: str | None = None, user: dict = Depends(current_user), db: Database = Depends(get_db)):
    if user["role"] == "citizen":
        q: dict = {"payerId": user["_id"]}
    elif user["role"] == "lawyer":
        lp = db.lawyers.find_one({"userId": user["_id"]}, {"_id": 1})
        q = {"payeeLawyerId": lp["_id"] if lp else None}
    elif "payments.view" in user["permissions"]:
        q = {}
    else:
        raise HTTPException(403, "Your admin account does not have permission for this action. Ask the Super Admin.")
    if one_of(status, PAY_STATUS):
        q["status"] = status
    rows = list(db.payments.find(q).sort("createdAt", -1).skip(p.skip).limit(p.limit))
    names = {u["_id"]: u["fullName"] for u in db.users.find({"_id": {"$in": [r["payerId"] for r in rows]}}, {"fullName": 1})}
    for r in rows:
        r["payerName"] = names.get(r["payerId"])
    res = paged(rows, db.payments.count_documents(q), p)
    res["summary"] = list(db.payments.aggregate([{"$match": q}, {"$group": {"_id": "$status", "count": {"$sum": 1}, "amountMinor": {"$sum": "$amountMinor"}}}]))
    return out(res)


@router.post("/{pid}/cancel")
def cancel(pid: str, user: dict = Depends(citizen), db: Database = Depends(get_db)):
    t = now()
    res = db.payments.update_one({"_id": oid(pid, "Payment"), "payerId": user["_id"], "status": {"$in": ["initiated", "pending"]}},
                                 {"$set": {"status": "cancelled", "updatedAt": t}, "$push": {"statusHistory": {"status": "cancelled", "at": t, "source": "user", "note": None}}})
    if not res.modified_count:
        raise HTTPException(409, "Only an unpaid payment can be cancelled")
    audit(db, user, "payment.cancel", "payment", "payment", pid)
    return {"status": "cancelled"}


@router.post("/webhooks/{provider}", status_code=501, include_in_schema=True)
def provider_webhook(provider: str):
    """Placeholder for the gateway callback. It must verify the provider's signature before changing any status."""
    raise HTTPException(501, f"No payment gateway is configured ({provider}). Payment status was not changed.")


@router.post("/{pid}/refunds", status_code=201)
def request_refund(pid: str, body: RefundIn, user: dict = Depends(require_permission("payments.refund")), db: Database = Depends(get_db)):
    pay = found(db.payments.find_one({"_id": oid(pid, "Payment")}), "Payment")
    if pay["status"] not in ("succeeded", "partially_refunded"):
        raise HTTPException(409, "Only a paid payment can be refunded")
    already = sum(r["amountMinor"] for r in pay.get("refunds", []) if r["status"] != "failed")
    if already + body.amountMinor > pay["amountMinor"]:
        raise HTTPException(422, "The refund is larger than what was paid")
    db.payments.update_one({"_id": pay["_id"]}, {"$push": {"refunds": {"amountMinor": body.amountMinor, "reason": body.reason, "status": "requested",
                                                                     "providerRefundId": None, "createdAt": now()}}, "$set": {"updatedAt": now()}})
    audit(db, user, "payment.refund_request", "payment", "payment", pay["reference"], {"amountMinor": body.amountMinor})
    return {"status": "requested", "note": "The refund is sent to the gateway when one is connected."}


@router.get("/subscriptions/me", tags=["subscriptions"])
def my_subscription(user: dict = Depends(current_user), db: Database = Depends(get_db)):
    sub = db.subscriptions.find_one({"userId": user["_id"], "status": {"$in": ["trialing", "active", "past_due"]}})
    return out(sub) if sub else {"planCode": "free", "status": "active", "provider": None}


@router.get("/subscriptions", tags=["subscriptions"])
def all_subscriptions(p: Page = Depends(), status: str | None = Query(None), _: dict = Depends(require_permission("payments.view")),
                      db: Database = Depends(get_db)):
    q = {"status": status} if one_of(status, SUB_STATUS) else {}
    return paged(db.subscriptions.find(q).sort("createdAt", -1).skip(p.skip).limit(p.limit), db.subscriptions.count_documents(q), p)
