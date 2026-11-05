#!/usr/bin/env bash
# Local dev server on :8000. Creates .venv if missing, installs deps, loads ../../.env via the app.
set -euo pipefail
cd "$(dirname "$0")"
PY="${PYTHON:-/usr/bin/python3}"
[ -x "$PY" ] || PY="$(command -v python3)"
if [ ! -d .venv ]; then "$PY" -m venv .venv; fi
.venv/bin/pip install -q --upgrade pip
.venv/bin/pip install -q -r requirements.txt
export TRUVEXA_ENV="${TRUVEXA_ENV:-development}"
exec .venv/bin/python -m uvicorn app.main:get_app --factory --reload --host 0.0.0.0 --port "${PORT:-8000}"
