"""One MongoClient per process (it holds its own connection pool)."""
from pymongo import MongoClient
from pymongo.database import Database

from .config import settings

_client: MongoClient | None = None


def client() -> MongoClient:
    global _client
    if _client is None:
        _client = MongoClient(settings.mongodb_uri, serverSelectionTimeoutMS=settings.mongodb_timeout_ms,
                              tz_aware=True, appname="ala-api", uuidRepresentation="standard")
    return _client


def get_db() -> Database:
    return client()[settings.mongodb_db]


def ping() -> dict:
    info = client().admin.command("ping")
    return {"ok": info.get("ok") == 1.0, "database": settings.mongodb_db, "server": client().server_info()["version"]}


def close():
    global _client
    if _client is not None:
        _client.close()
        _client = None
