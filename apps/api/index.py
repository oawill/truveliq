"""Vercel entrypoint (see [tool.vercel] in pyproject.toml)."""
from app.main import get_app

app = get_app()
