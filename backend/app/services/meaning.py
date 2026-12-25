"""Search by meaning: Qdrant holds one vector for every piece of a law section, made by a small open embedding model.

Without QDRANT_URL the Qdrant engine runs inside this server (memory only, filled from app/model/vectors.npz).
With QDRANT_URL the same collection lives on a Qdrant server. The model (all-MiniLM-L6-v2, Apache-2.0) runs here, so
no question leaves the server. If anything is missing, the word search works alone."""
import hashlib
import logging
import re
import threading
import unicodedata
from functools import lru_cache
from pathlib import Path

from ..config import settings

log = logging.getLogger("ala.meaning")
MODEL = "all-MiniLM-L6-v2/2"      # a new number here makes every old vector invalid
FILES = Path(__file__).parents[1] / "model"
COLLECTION = "law_sections"
SIZE, MAX_TOKENS = 384, 256
MOST_NEW = 60      # pieces embedded while a visitor waits


@lru_cache(1)
def _model():
    """The weights, and the word list with the number of each word part."""
    import numpy as np
    with np.load(FILES / "model.npz") as z:
        w = {k: z[k] for k in z.files}
    for k in [k for k in w if k.endswith(".w")]:      # stored as whole numbers with one scale for each column
        w[k] = w[k].astype(np.float32) * w.pop(k[:-1] + "s")
    return w, {t: i for i, t in enumerate(w.pop("vocab").tobytes().decode().split("\n"))}


def _tokens(text: str) -> list[int]:
    """The word parts of a text as BERT (uncased) splits it."""
    vocab = _model()[1]
    text = "".join(" " if c.isspace() else c for c in text if c.isspace() or (c != "\ufffd" and unicodedata.category(c)[0] != "C"))
    text = "".join(c for c in unicodedata.normalize("NFD", re.sub(r"([\u3400-\u4dbf\u4e00-\u9fff\uf900-\ufaff])", r" \1 ", text)) if unicodedata.category(c) != "Mn").lower()
    text = "".join(f" {c} " if unicodedata.category(c)[0] == "P" or c in "$+<=>^`|~" else c for c in text)
    ids = []
    for word in text.split():
        parts, at = [], 0
        while at < len(word) <= 100:
            end = next((e for e in range(len(word), at, -1) if ("##" if at else "") + word[at:e] in vocab), None)
            if end is None:
                break
            parts.append(vocab[("##" if at else "") + word[at:end]])
            at = end
        ids += parts if at == len(word) else [vocab["[UNK]"]]
        if len(ids) >= MAX_TOKENS:
            break
    return [vocab["[CLS]"], *ids[:MAX_TOKENS - 2], vocab["[SEP]"]]


def _gelu(x):
    import numpy as np
    z = np.abs(x) / 2 ** .5
    t = 1 / (1 + .3275911 * z)
    erf = 1 - ((((1.061405429 * t - 1.453152027) * t + 1.421413741) * t - .284496736) * t + .254829592) * t * np.exp(-z * z)
    return x * .5 * (1 + np.sign(x) * erf)


def embed(texts: list[str]):
    """Unit-length vectors, one row for each text. The six layers are computed with numpy, because a model runner is too large for free hosting."""
    import numpy as np
    w, _ = _model()

    def norm(x, name):
        x = x - x.mean(-1, keepdims=True)
        return x / np.sqrt((x * x).mean(-1, keepdims=True) + 1e-12) * w[name + ".weight"] + w[name + ".bias"]

    def dense(x, name):
        return x @ w[name + ".w"] + w[name + ".bias"]

    out = []
    for t in texts:
        ids = _tokens(t)
        x = sum((w[n][at].astype(np.float32) - float(w[n + ".z"])) * float(w[n + ".s"]) for n, at in (("word", ids), ("position", slice(len(ids))))) + w["type"]
        x = norm(x, "norm")
        for i in range(6):
            q, k, v = (dense(x, f"{i}.attention.self.{n}").reshape(len(ids), 12, 32).transpose(1, 0, 2) for n in ("query", "key", "value"))
            a = q @ k.transpose(0, 2, 1) / 32 ** .5
            a = np.exp(a - a.max(-1, keepdims=True))
            a = ((a / a.sum(-1, keepdims=True)) @ v).transpose(1, 0, 2).reshape(len(ids), SIZE)
            x = norm(x + dense(a, f"{i}.attention.output.dense"), f"{i}.attention.output.LayerNorm")
            x = norm(x + dense(_gelu(dense(x, f"{i}.intermediate.dense")), f"{i}.output.dense"), f"{i}.output.LayerNorm")
        v = x.mean(0)
        out.append(v / np.linalg.norm(v))
    return np.array(out, dtype=np.float32)


def pieces(heading: str | None, text: str, size: int = 700, most: int = 12) -> list[str]:
    """A section cut at sentence ends into parts the model can read, each with its heading."""
    out, cur = [], ""
    for s in re.split(r"(?<=[.;:])\s+", text):
        if cur and len(cur) + len(s) > size:
            out.append(cur)
            cur = ""
        cur = f"{cur} {s}".strip()
    out.append(cur)
    return [f"{heading or ''}. {p}".strip(". ") for p in out[:most] if p]


def key(piece: str) -> str:
    return hashlib.sha256(f"{MODEL}|{piece}".encode()).hexdigest()[:16]


@lru_cache(1)
def _ready() -> dict:
    """Vectors made beforehand (scripts.embed_laws), found by the hash of the text, so a changed text never gets an old vector."""
    import numpy as np
    f = FILES / "vectors.npz"
    if not f.exists():
        return {}
    z = np.load(f)
    return dict(zip(z["keys"].tolist(), z["vectors"].astype(np.float32)))


class Meaning:
    """One Qdrant collection for the given sections. rows: the same list the word search uses."""

    def __init__(self, rows: list[dict]):
        import numpy as np
        from qdrant_client import QdrantClient, models
        self.models, self.lock, self.rows = models, threading.Lock(), rows
        items = [(i, p, key(p)) for i, r in enumerate(rows) for p in pieces(r["heading"], r["text"])]
        ready = _ready()
        late: dict = {}
        for n, (i, _, k) in enumerate(items):
            if k not in ready:
                late.setdefault(i, []).append(n)
        if sum(map(len, late.values())) > MOST_NEW:      # a newly added long law: found by words until scripts.embed_laws has run
            log.warning("%s sections have no vectors yet", len(late))
            items = [x for x in items if x[0] not in late]
        self.owner, self.piece = [i for i, _, _ in items], [p for _, p, _ in items]
        new = [p for _, p, k in items if k not in ready]
        made = iter(embed(new)) if new else iter(())
        vectors = np.array([ready[k] if k in ready else next(made) for _, _, k in items], dtype=np.float32)
        log.info("meaning index: %s pieces, %s embedded now", len(items), len(new))
        name = COLLECTION
        if settings.qdrant_url:      # one collection for each state of the library, so a running server never sees half of it
            name += "_" + hashlib.sha256("".join(f"{k}{rows[i]['sourceId']}{rows[i]['appliesIn']}" for i, _, k in items).encode()).hexdigest()[:12]
            self.db = QdrantClient(url=settings.qdrant_url, api_key=settings.qdrant_api_key or None, timeout=8)
        else:
            self.db = QdrantClient(":memory:")
        self.name = name
        if self.db.collection_exists(name) and self.db.count(name).count == len(items):
            return
        if self.db.collection_exists(name):
            self.db.delete_collection(name)
        self.db.create_collection(name, vectors_config=models.VectorParams(size=SIZE, distance=models.Distance.COSINE))
        if settings.qdrant_url:
            for f in ("appliesIn", "legalArea"):
                self.db.create_payload_index(name, f, models.PayloadSchemaType.KEYWORD)
        for at in range(0, len(items), 256):
            part = range(at, min(at + 256, len(items)))
            self.db.upsert(name, models.Batch(ids=list(part), vectors=[vectors[n].tolist() for n in part],
                                              payloads=[{key_: rows[self.owner[n]][key_] for key_ in ("appliesIn", "legalArea", "act", "sectionNo")} for n in part]), wait=True)

    def search(self, text: str, scopes: list[str] | None, area: str | None, k: int = 10) -> list[tuple[int, float, str]]:
        """(row, likeness, the piece that fits) of the k best sections."""
        m, must = self.models, []
        if scopes:
            must.append(m.FieldCondition(key="appliesIn", match=m.MatchAny(any=scopes)))
        if area:
            must.append(m.FieldCondition(key="legalArea", match=m.MatchValue(value=area)))
        vector = embed([text])[0].tolist()
        points = None
        if must and not settings.qdrant_url:      # inside this server the filter is slow (80 of 100 ms), so the 400 nearest are filtered here
            with self.lock:
                near = self.db.query_points(self.name, query=vector, limit=400, with_payload=False).points
            fits = [p for p in near if (not scopes or self.rows[self.owner[p.id]]["appliesIn"] in scopes) and (not area or self.rows[self.owner[p.id]]["legalArea"] == area)][:k * 5]
            points = fits if len(fits) == k * 5 or len(near) < 400 else None      # the same result as with the filter, or ask again with it
        if points is None:
            with self.lock:
                points = self.db.query_points(self.name, query=vector, query_filter=m.Filter(must=must) if must else None, limit=k * 5, with_payload=False).points
        best: dict = {}
        for p in points:
            best.setdefault(self.owner[p.id], (p.score, self.piece[p.id]))
        return [(i, s, piece) for i, (s, piece) in list(best.items())[:k]]
