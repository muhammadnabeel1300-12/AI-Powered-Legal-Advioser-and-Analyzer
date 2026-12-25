"""Scripts that fill or empty a database call this first, because backend/.env may point at the live database."""
import sys

from app.config import settings

LOCAL = ("127.0.0.1", "localhost", "[::1]")


def local_only(what: str):
    if settings.mongodb_host.rsplit(":", 1)[0] not in LOCAL:
        sys.exit(f"Refusing to {what}: the database is on {settings.mongodb_host}, not on this computer. Set MONGODB_URI=mongodb://127.0.0.1:27017 first.")
