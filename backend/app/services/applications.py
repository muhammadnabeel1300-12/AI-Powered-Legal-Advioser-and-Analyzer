"""A lawyer has at most one open application (lawyer_verifications with status "submitted"). New files join it."""
from fastapi import HTTPException
from pymongo.database import Database
from pymongo.errors import DuplicateKeyError

from ..utils import now


def attach_to_application(db: Database, lp: dict, docs: list[dict]):
    """Adds files to the open application, or opens a new one after a rejection or a request for documents. Returns its id."""
    t = now()
    for _ in range(3):
        app = db.lawyer_verifications.find_one({"lawyerId": lp["_id"], "status": "submitted"})
        if app:
            have = {d["documentId"] for d in app["documents"]}
            new = [d for d in docs if d["documentId"] not in have]
            if len(app["documents"]) + len(new) > 10:
                raise HTTPException(409, "An application can hold at most 10 documents")
            if new:
                db.lawyer_verifications.update_one({"_id": app["_id"]}, {"$push": {"documents": {"$each": new}}, "$set": {"updatedAt": t}})
            return app["_id"]
        try:
            return db.lawyer_verifications.insert_one({"lawyerId": lp["_id"], "status": "submitted", "documents": docs, "decisions": [],
                                                       "createdAt": t, "updatedAt": t}).inserted_id
        except DuplicateKeyError:       # opened by a parallel request: join that one
            continue
    raise HTTPException(409, "Please try again")
