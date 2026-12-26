"""AI Assistant history: sessions (Chat / Agent mode), messages, agent steps, feedback and document analyses.

POST /ask finds the sections of verified laws that match a question and returns their exact words
(services/law_search.py). It is a word search: no language model writes the answer. A stored assistant turn is marked
"law-search" only when every section it cites exists in a verified law; anything else stays "client-prototype".
"""
import re

from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel, Field, field_validator
from pymongo.database import Database

from ..db import get_db
from ..deps import citizen, must_be_approved, require_role
from ..utils import Page, found, now, oid, out, paged
from ..config import settings
from ..security import take
from ..services import explain as explainer
from ..services import doc_reader, law_search, storage
from ..services.activity import audit

router = APIRouter(prefix="/api/ai", tags=["ai"])


def asker(user: dict = Depends(require_role("citizen", "lawyer")), db: Database = Depends(get_db)) -> dict:
    """Citizens and approved lawyers use the same assistant. Each account reaches only its own conversations."""
    must_be_approved(db, user)
    return user


GENERATOR = {"name": "client-prototype", "version": "1"}


class SessionIn(BaseModel):
    mode: str = Field("agent", pattern="^(agent|chat)$")
    title: str = Field("New conversation", min_length=1, max_length=120)
    legalArea: str | None = Field(None, pattern="^(property|family)$")
    topic: str | None = Field(None, max_length=80)
    caseId: str | None = None


class SessionPatch(BaseModel):
    title: str | None = Field(None, min_length=1, max_length=120)
    status: str | None = Field(None, pattern="^(active|archived)$")
    mode: str | None = Field(None, pattern="^(agent|chat)$")
    legalArea: str | None = Field(None, pattern="^(property|family)$")
    uiState: dict | None = None

    @field_validator("uiState")
    @classmethod
    def small(cls, v):
        if v is not None and len(str(v)) > 4000:
            raise ValueError("uiState is too large")
        return v


class Citation(BaseModel):
    act: str = Field(min_length=2, max_length=160)
    section: str = Field(min_length=1, max_length=40)
    quote: str | None = Field(None, max_length=600)


class Step(BaseModel):
    name: str = Field(min_length=2, max_length=60)
    tool: str | None = Field(None, max_length=60)
    status: str = Field("ok", pattern="^(ok|skipped|failed)$")
    durationMs: int | None = Field(None, ge=0, le=600_000)
    summary: str | None = Field(None, max_length=500)


class TurnIn(BaseModel):
    role: str = Field(pattern="^(user|assistant)$")
    content: str = Field(min_length=1, max_length=20000)
    citations: list[Citation] = Field(default_factory=list, max_length=30)
    attachments: list[str] = Field(default_factory=list, max_length=5)
    steps: list[Step] = Field(default_factory=list, max_length=20)
    display: dict | None = None

    @field_validator("display")
    @classmethod
    def small(cls, v):
        if v is not None and len(str(v)) > 8000:
            raise ValueError("display is too large")
        return v


class FeedbackIn(BaseModel):
    helpful: bool


class Section(BaseModel):
    act: str = Field(min_length=2, max_length=160)
    section: str = Field(min_length=1, max_length=40)
    heading: str | None = Field(None, max_length=200)
    reason: str = Field(min_length=2, max_length=1000)
    matchScore: float = Field(ge=0, le=100)


class AnalysisIn(BaseModel):
    documentId: str
    sessionId: str | None = None
    caseId: str | None = None
    extractionMethod: str | None = Field(None, pattern="^(text_layer|ocr|none)$")
    applicableSections: list[Section] = Field(default_factory=list, max_length=30)
    summary: str | None = Field(None, max_length=3000)


class AskIn(BaseModel):
    question: str = Field(min_length=2, max_length=2000)
    place: str | None = Field(None, pattern="^(punjab|islamabad|sindh|kp|balochistan|other)$")


class MatchIn(BaseModel):
    documentId: str
    sessionId: str | None = None
    place: str | None = Field(None, pattern="^(punjab|islamabad|sindh|kp|balochistan|other)$")
    ocrText: str | None = Field(None, max_length=60_000)      # text the citizen's own browser read from a scan or photo


class SectionRef(BaseModel):
    sourceId: str
    sectionNo: str = Field(min_length=1, max_length=40)


class ExplainIn(BaseModel):
    question: str = Field(min_length=2, max_length=2000)
    sections: list[SectionRef] = Field(min_length=1, max_length=4)
    language: str = Field("en", pattern="^(en|ur)$")


def _cited(db: Database, cites: list[Citation]) -> bool:
    """True when every cited section is really in a verified law."""
    for c in cites:
        src = db.legal_sources.find_one({"title": c.act, "status": "verified"}, {"_id": 1})
        if not src or not db.legal_sections.find_one({"sourceId": src["_id"], "sectionNo": c.section}, {"_id": 1}):
            return False
    return bool(cites)


def _own(user: dict) -> dict:
    """The person's own conversations in their own role. Conversations from before lawyers had a chat have no role: they are citizens'."""
    return {"userId": user["_id"], "userRole": {"$in": ["citizen", None]} if user["role"] == "citizen" else user["role"]}


def _session(db: Database, user: dict, sid: str) -> dict:
    return found(db.ai_sessions.find_one({"_id": oid(sid, "Conversation"), **_own(user)}), "Conversation")


@router.post("/ask")
def ask(body: AskIn, user: dict = Depends(asker), db: Database = Depends(get_db)):
    """The sections that match a question, word for word. The place is read from the question when it is not given."""
    place = body.place or law_search.place_in(body.question)
    return {**law_search.search(db, body.question, place), "place": place, "canExplain": settings.explains}


@router.post("/explain")
def explain(body: ExplainIn, user: dict = Depends(asker), db: Database = Depends(get_db)):
    """Simple words for sections already found. The text comes from the verified library, never from the browser."""
    secs = []
    for r in body.sections:
        src = found(db.legal_sources.find_one({"_id": oid(r.sourceId, "Law"), "status": "verified"}), "Law")
        s = found(db.legal_sections.find_one({"sourceId": src["_id"], "sectionNo": r.sectionNo}), "Section")
        secs.append({"act": src["title"], "sectionNo": s["sectionNo"], "heading": s.get("heading"), "text": s["text"]})
    if not settings.explains:
        return {"status": "off", "sentences": []}
    if not take(db, f"llm-user:{user['_id']}", settings.llm_daily_user, 86400) or not take(db, "llm-total", settings.llm_daily_total, 86400):
        return {"status": "limit", "sentences": []}
    res = explainer.explain(body.question, secs, body.language)
    return {"status": "ok" if res else "withheld", "sentences": res or [], "model": settings.llm_model if res else None}


@router.post("/match-document")
def match_document(body: MatchIn, user: dict = Depends(citizen), db: Database = Depends(get_db)):
    """Reads the citizen's own document (PDF, Word or text) and finds the sections on the same subject. The text is not stored."""
    doc = found(db.case_documents.find_one({"_id": oid(body.documentId, "Document"), "ownerId": user["_id"], "deletedAt": None}), "Document")
    sid = _session(db, user, body.sessionId)["_id"] if body.sessionId else None
    method = "ocr" if body.ocrText else "text_layer"
    text = body.ocrText or "\n".join(p["text"] for p in doc_reader.pages(storage.read(doc["storage"]) or b"", doc["mimeType"]))
    if len(re.findall(r"[A-Za-z]{3,}", text)) < 25:
        return {"status": "no_text", "area": None, "sections": [], "steps": [], "words": 0}
    res = law_search.search(db, text[:60_000], body.place or law_search.place_in(text), document=True)
    secs = res["sections"]
    t = now()
    if secs:
        db.legal_analyses.insert_one({
            "userId": user["_id"], "documentId": doc["_id"], "sessionId": sid, "caseId": None, "status": "completed", "extractionMethod": method,
            "applicableSections": [{"act": s["act"], "section": s["sectionNo"], "heading": (s["heading"] or "")[:200], "matchScore": s["score"],      # compared with the best match, which is 100
                                    "reason": "Same words in the document: " + (", ".join(s["matched"]) or "topic")} for s in secs],
            "summary": None, "generator": law_search.NAME, "failureReason": None, "completedAt": t, "createdAt": t, "updatedAt": t})
        db.case_documents.update_one({"_id": doc["_id"]}, {"$set": {"analysisStatus": "completed", "updatedAt": t}})
    return {**res, "words": len(text.split())}


@router.post("/sessions", status_code=201)
def new_session(body: SessionIn, user: dict = Depends(asker), db: Database = Depends(get_db)):
    case_id = None
    if body.caseId:
        case_id = found(db.cases.find_one({"ownerId": user["_id"], "caseNumber": body.caseId.upper()}), "Case")["_id"]
    t = now()
    doc = {"userId": user["_id"], "userRole": user["role"], "mode": body.mode, "title": body.title.strip(), "legalArea": body.legalArea, "topic": body.topic,
           "caseId": case_id, "status": "active", "messageCount": 0, "lastMessageAt": None, "createdAt": t, "updatedAt": t}
    doc["_id"] = db.ai_sessions.insert_one(doc).inserted_id
    return out(doc)


@router.get("/sessions")
def list_sessions(p: Page = Depends(), status: str = Query("active", pattern="^(active|archived)$"), user: dict = Depends(asker), db: Database = Depends(get_db)):
    q = {**_own(user), "status": status}
    return paged(db.ai_sessions.find(q).sort("updatedAt", -1).skip(p.skip).limit(p.limit), db.ai_sessions.count_documents(q), p)


@router.get("/sessions/{sid}")
def get_session(sid: str, user: dict = Depends(asker), db: Database = Depends(get_db)):
    s = _session(db, user, sid)
    msgs = list(db.ai_messages.find({"sessionId": s["_id"]}).sort("createdAt", 1).limit(1000))
    return {**out(s), "messages": out(msgs)}


@router.patch("/sessions/{sid}")
def update_session(sid: str, body: SessionPatch, user: dict = Depends(asker), db: Database = Depends(get_db)):
    s = _session(db, user, sid)
    upd = body.model_dump(exclude_none=True)
    if upd:
        db.ai_sessions.update_one({"_id": s["_id"]}, {"$set": {**upd, "updatedAt": now()}})
    return out(db.ai_sessions.find_one({"_id": s["_id"]}))


@router.delete("/sessions/{sid}", status_code=204)
def delete_session(sid: str, user: dict = Depends(asker), db: Database = Depends(get_db)):
    """A person deletes their own conversation history (privacy, NFR-03)."""
    s = _session(db, user, sid)
    db.ai_messages.delete_many({"sessionId": s["_id"]})
    db.ai_sessions.delete_one({"_id": s["_id"]})
    audit(db, user, "ai.session_delete", "ai", "ai_session", s["_id"])


@router.post("/sessions/{sid}/messages", status_code=201)
def add_turn(sid: str, body: TurnIn, user: dict = Depends(asker), db: Database = Depends(get_db)):
    s = _session(db, user, sid)
    attachments = []
    for d in body.attachments:
        attachments.append(found(db.case_documents.find_one({"_id": oid(d, "Document"), "ownerId": user["_id"], "deletedAt": None}), "Document")["_id"])
    t = now()
    doc = {"sessionId": s["_id"], "userId": user["_id"], "role": body.role, "content": body.content,
           "citations": [c.model_dump() for c in body.citations], "attachments": attachments, "createdAt": t,
           "agentRun": {"generator": law_search.NAME if _cited(db, body.citations) else GENERATOR, "mode": s["mode"], "steps": [st.model_dump() for st in body.steps]} if body.role == "assistant" else None,
           "feedback": None, "display": body.display}
    doc["_id"] = db.ai_messages.insert_one(doc).inserted_id
    title = {"title": body.content[:60].strip()} if body.role == "user" and s["messageCount"] == 0 and s["title"] == "New conversation" else {}
    db.ai_sessions.update_one({"_id": s["_id"]}, {"$inc": {"messageCount": 1}, "$set": {"lastMessageAt": t, "updatedAt": t, **title}})
    return out(doc)


@router.post("/messages/{mid}/feedback")
def feedback(mid: str, body: FeedbackIn, user: dict = Depends(asker), db: Database = Depends(get_db)):
    res = db.ai_messages.update_one({"_id": oid(mid, "Message"), "userId": user["_id"], "role": "assistant"},
                                    {"$set": {"feedback": {"helpful": body.helpful, "at": now()}}})
    if not res.matched_count:
        raise HTTPException(404, "Message not found")
    return {"saved": True}


@router.post("/analyses", status_code=201)
def save_analysis(body: AnalysisIn, user: dict = Depends(citizen), db: Database = Depends(get_db)):
    """Stores the sections found for a document. The document's text itself is not copied into the database."""
    doc_ = found(db.case_documents.find_one({"_id": oid(body.documentId, "Document"), "ownerId": user["_id"], "deletedAt": None}), "Document")
    sid = _session(db, user, body.sessionId)["_id"] if body.sessionId else None
    t = now()
    rec = {"userId": user["_id"], "documentId": doc_["_id"], "sessionId": sid, "caseId": None, "status": "completed",
           "extractionMethod": body.extractionMethod, "applicableSections": [x.model_dump() for x in body.applicableSections],
           "summary": body.summary, "generator": GENERATOR, "failureReason": None, "completedAt": t, "createdAt": t, "updatedAt": t}
    rec["_id"] = db.legal_analyses.insert_one(rec).inserted_id
    db.case_documents.update_one({"_id": doc_["_id"]}, {"$set": {"analysisStatus": "completed", "updatedAt": t}})
    return out(rec)


@router.get("/analyses")
def my_analyses(p: Page = Depends(), user: dict = Depends(citizen), db: Database = Depends(get_db)):
    q = {"userId": user["_id"]}
    return paged(db.legal_analyses.find(q).sort("createdAt", -1).skip(p.skip).limit(p.limit), db.legal_analyses.count_documents(q), p)
