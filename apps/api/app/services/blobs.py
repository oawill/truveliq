"""Private storage for label images. Never public, never returned by any endpoint."""
from __future__ import annotations

import base64
from pathlib import Path
from typing import Optional

import httpx

from ..config import API_ROOT, Settings
from ..errors import ApiError

_MAGIC = [(b"\xff\xd8\xff", "jpg"), (b"\x89PNG\r\n\x1a\n", "png"), (b"RIFF", "webp")]


def sniff_image(b64: str, max_bytes: int) -> tuple:
    raw = b64.split(",", 1)[1] if b64.startswith("data:") and "," in b64 else b64
    try:
        data = base64.b64decode(raw, validate=True)
    except Exception:
        raise ApiError(422, "invalid_image", "label_image_base64 is not valid base64.")
    if len(data) > max_bytes:
        raise ApiError(413, "payload_too_large", "The label image is too large.")
    for magic, ext in _MAGIC:
        if data.startswith(magic) and (ext != "webp" or data[8:12] == b"WEBP"):
            return data, ext
    raise ApiError(422, "invalid_image", "The label image must be a JPEG, PNG or WebP file.")


class BlobStore:
    def put(self, user_id: str, name: str, data: bytes, ext: str) -> str: ...
    def delete(self, path: str) -> None: ...


class LocalBlobStore(BlobStore):
    def __init__(self, root: Optional[Path] = None):
        self.root = root or (API_ROOT / ".data" / "label-images")

    def put(self, user_id, name, data, ext):
        d = self.root / user_id
        d.mkdir(parents=True, exist_ok=True)
        (d / f"{name}.{ext}").write_bytes(data)
        return f"{user_id}/{name}.{ext}"

    def delete(self, path):
        try:
            (self.root / path).unlink()
        except OSError:
            pass


class SupabaseBlobStore(BlobStore):
    BUCKET = "label-images"  # private bucket (see migration); no public URL is ever generated

    def __init__(self, s: Settings):
        self.url, self.key = s.supabase_url, s.supabase_service_role_key

    def _h(self):
        return {"apikey": self.key, "Authorization": f"Bearer {self.key}"}

    def put(self, user_id, name, data, ext):
        path = f"{user_id}/{name}.{ext}"
        r = httpx.post(f"{self.url}/storage/v1/object/{self.BUCKET}/{path}", content=data,
                       headers={**self._h(), "Content-Type": {"jpg": "image/jpeg", "png": "image/png", "webp": "image/webp"}[ext]}, timeout=30)
        if r.status_code >= 400:
            raise ApiError(502, "storage_unavailable", "The label image could not be stored.")
        return path

    def delete(self, path):
        try:
            httpx.delete(f"{self.url}/storage/v1/object/{self.BUCKET}/{path}", headers=self._h(), timeout=15)
        except Exception:
            pass


def build_blobs(s: Settings) -> BlobStore:
    return SupabaseBlobStore(s) if s.use_supabase else LocalBlobStore()
