"""Makes the vectors for search by meaning (app/model/vectors.npz) from backend/data/laws. Run it after the laws change.

    python -m scripts.embed_laws

Only new or changed text is embedded. Needs app/model/model.npz (all-MiniLM-L6-v2, Apache-2.0)."""
import json
from pathlib import Path

import numpy as np

from app.services import meaning as m

if __name__ == "__main__":
    ps = list(dict.fromkeys(p for f in sorted((Path(__file__).parents[1] / "data" / "laws").glob("*.json"))
                            for s in json.loads(f.read_text(encoding="utf-8"))["sections"] for p in m.pieces(s["heading"], s["text"])))
    old = m._ready()
    new = [p for p in ps if m.key(p) not in old]
    made = dict(zip(map(m.key, new), m.embed(new))) if new else {}
    keys = [m.key(p) for p in ps]
    np.savez_compressed(m.FILES / "vectors.npz", keys=np.array(keys), vectors=np.array([made.get(k, old.get(k)) for k in keys], dtype=np.float16))
    print(f"{len(keys)} pieces, {len(new)} embedded now")
