"""Entry point on Vercel: the same FastAPI app as backend/app, on the same address as the website."""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent / "backend"))

from app.main import app  # noqa: E402,F401
