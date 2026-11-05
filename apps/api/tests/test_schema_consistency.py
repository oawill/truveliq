"""The API's table catalogue must match the SQL migration (guards against drift)."""
import re
from pathlib import Path

from app.store.schema import TABLES

SQL = "\n".join(p.read_text() for p in sorted((Path(__file__).resolve().parents[3] / "supabase" / "migrations").glob("*.sql")))
REQUIRED = ["users", "profiles", "submissions", "media_sources", "transcripts", "extracted_claims", "evidence_sources", "evidence_items",
            "claim_assessments", "credential_checks", "product_checks", "analysis_jobs", "saved_reports", "review_requests",
            "reviewer_actions", "subscriptions", "usage_events", "audit_logs"]


def block(table):
    m = re.search(rf"create table public\.{table} \((.*?)\n\);", SQL, re.S)
    assert m, f"table {table} missing from migration"
    alters = "\n".join(re.findall(rf"alter table public\.{table} add column (?:if not exists )?(\w+ \w+)", SQL))
    return m.group(1) + "\n" + alters


def test_every_table_and_column_exists():
    for t, cols in TABLES.items():
        b = block(t)
        for c in cols:
            assert re.search(rf"^\s*(.*,\s*)?{c}\s+[a-z]", b, re.M) or re.search(rf"\b{c}\b\s+(uuid|text|int|jsonb|boolean|timestamptz|double|extensions)", b), f"{t}.{c} missing in SQL"


def test_required_tables_present_with_rls_and_pk():
    for t in REQUIRED:
        assert t in TABLES
        assert re.search(rf"alter table public\.{t} enable row level security", SQL), t
        assert "primary key" in block(t)
    for t in TABLES:
        assert re.search(rf"alter table public\.{t} enable row level security", SQL), t


def test_retention_fields_and_versioning():
    for t in ("users", "submissions", "analysis_jobs", "transcripts", "media_sources", "credential_checks", "product_checks", "usage_events"):
        b = block(t)
        assert "retain_until" in b and "deleted_at" in b, t
    assert "analysis_version" in block("analysis_jobs") and "provenance" in block("evidence_items")


def test_no_blanket_policies_on_private_data():
    for m in re.finditer(r"create policy (\w+) on public\.(\w+).*?using \(true\)", SQL):
        assert m.group(2) == "evidence_sources", m.group(0)
