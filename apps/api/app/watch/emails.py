"""Truveliq email templates: tidy table-based HTML + plain text. Brand colours inline, no external images or fonts.
Links use SITE_URL. All dynamic text is HTML-escaped."""
from __future__ import annotations

from html import escape
from typing import Dict, List, Optional

NAVY = "#0B1F3B"
TEAL = "#00A88E"
BRAND = "Truveliq"
TAGLINE = "Question the Claim. Trust the Evidence."
FOOTER_LINE = f"{BRAND} — {TAGLINE}"
COMPANY = "Cicerah Technologies Limited"
DISCLAIMER = "Truveliq is an educational tool, not medical advice. New research does not by itself change an assessment."


def _html(heading: str, preheader: str, sections: List[Dict], cta: Optional[Dict], site_url: str) -> str:
    parts = []
    for s in sections:
        if s.get("title"):
            parts.append(f'<h2 style="margin:22px 0 6px;font-size:13px;letter-spacing:.08em;text-transform:uppercase;color:{TEAL};">{escape(s["title"])}</h2>')
        for p in s.get("paragraphs", []):
            parts.append(f'<p style="margin:0 0 10px;font-size:15px;line-height:1.5;color:#1f2937;">{p["html"] if p.get("raw") else escape(p["text"])}</p>')
        for item in s.get("items", []):
            link = f' <a href="{escape(item["url"])}" style="color:{TEAL};text-decoration:underline;">Open</a>' if item.get("url") else ""
            parts.append(f'<p style="margin:0 0 10px;font-size:15px;line-height:1.5;color:#1f2937;"><strong>{escape(item["title"])}</strong><br>{escape(item["body"])}{link}</p>')
    button = ""
    if cta:
        button = (f'<p style="margin:22px 0 4px;"><a href="{escape(cta["url"])}" style="display:inline-block;background:{TEAL};color:#ffffff;text-decoration:none;'
                  f'font-weight:600;padding:11px 20px;border-radius:6px;font-size:15px;">{escape(cta["label"])}</a></p>')
    return (
        '<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">'
        f"<title>{escape(heading)}</title></head>"
        f'<body style="margin:0;padding:0;background:#f3f5f8;"><span style="display:none;max-height:0;overflow:hidden;opacity:0;">{escape(preheader)}</span>'
        '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f3f5f8;"><tr><td align="center" style="padding:24px 12px;">'
        '<table role="presentation" width="600" cellpadding="0" cellspacing="0" style="max-width:600px;width:100%;background:#ffffff;border-radius:8px;overflow:hidden;'
        'font-family:-apple-system,BlinkMacSystemFont,Segoe UI,Helvetica,Arial,sans-serif;">'
        f'<tr><td style="background:{NAVY};padding:18px 24px;"><a href="{escape(site_url)}" style="color:#ffffff;text-decoration:none;font-size:22px;font-weight:700;'
        f'letter-spacing:.01em;">{BRAND}</a><span style="display:block;color:{TEAL};font-size:12px;margin-top:2px;">{escape(TAGLINE)}</span></td></tr>'
        f'<tr><td style="padding:24px;"><h1 style="margin:0 0 14px;font-size:20px;color:{NAVY};">{escape(heading)}</h1>{"".join(parts)}{button}</td></tr>'
        f'<tr><td style="background:#f3f5f8;padding:16px 24px;font-size:12px;line-height:1.5;color:#5b6577;border-top:3px solid {TEAL};">'
        f'<strong style="color:{NAVY};">{escape(FOOTER_LINE)}</strong><br>{escape(DISCLAIMER)}<br>{escape(COMPANY)}. Manage your email preferences in the app: '
        f'<a href="{escape(site_url)}" style="color:{TEAL};">{escape(site_url)}</a></td></tr></table></td></tr></table></body></html>')


def _text(heading: str, sections: List[Dict], cta: Optional[Dict]) -> str:
    lines = [f"{BRAND}", f"{TAGLINE}", "", heading, ""]
    for s in sections:
        if s.get("title"):
            lines += ["", s["title"].upper()]
        for p in s.get("paragraphs", []):
            lines.append(p.get("text") or "")
        for item in s.get("items", []):
            lines += [f"- {item['title']}", f"  {item['body']}"] + ([f"  {item['url']}"] if item.get("url") else [])
    if cta:
        lines += ["", f"{cta['label']}: {cta['url']}"]
    lines += ["", DISCLAIMER, FOOTER_LINE, COMPANY, "Manage email preferences in the app."]
    return "\n".join(lines)


def compose(subject: str, heading: str, sections: List[Dict], site_url: str, cta: Optional[Dict] = None, preheader: str = "") -> Dict[str, str]:
    return {"subject": f"{BRAND} — {subject}", "text": _text(heading, sections, cta), "html": _html(heading, preheader or heading, sections, cta, site_url)}


LINKS = {"report": "/report/{r}", "supplement": "/supplements/{r}", "alert": "/evidence-watch/alerts/{r}", "update": "/evidence-watch/updates?highlight={r}", "experience": "/community/my-stories"}


def deep_url(site_url: str, deep_link: Dict) -> str:
    return site_url + LINKS.get(deep_link["kind"], "/{r}").format(r=deep_link["ref"])


def notification_email(n: Dict, site_url: str) -> Dict[str, str]:
    """research alerts, supplement safety notifications, assessment changes, community follow-ups."""
    url = deep_url(site_url, n["deep_link"])
    return compose(n["title"], n["title"], [{"paragraphs": [{"text": n["body"]}]}], site_url, cta={"label": "Open in Truveliq", "url": url}, preheader=n["body"][:120])


TITLES = {"official_safety_alert": "Official safety alerts", "material_evidence_change": "Assessment changes", "followed_product_update": "Updates on what you follow",
          "new_research": "New research", "community_follow_up": "Community follow-ups"}


def digest_email(items: List[Dict], site_url: str, freq: str, priority: Dict[str, int]) -> Dict[str, str]:
    """Daily/weekly digest. Official safety alerts are always listed first."""
    items = sorted(items, key=lambda n: (priority.get(n["category"], 9), n["created_at"]))
    sections: List[Dict] = []
    cur = None
    for n in items:
        if n["category"] != cur:
            cur = n["category"]
            sections.append({"title": TITLES.get(cur, cur), "items": []})
        sections[-1]["items"].append({"title": n["title"], "body": n["body"], "url": deep_url(site_url, n["deep_link"])})
    return compose(f"{freq} digest: {len(items)} update(s)", f"Your Truveliq {freq} evidence digest", sections, site_url,
                   cta={"label": "Open Truveliq", "url": site_url}, preheader=f"{len(items)} update(s) on what you follow")


def analysis_completed_email(title: str, report_url: str, site_url: str) -> Dict[str, str]:
    """Template for 'analysis completed'. Not triggered by the API today (in-app/push only); available for a future email trigger."""
    return compose("your analysis is ready", "Your analysis is ready", [{"paragraphs": [{"text": f"The analysis of “{title}” has finished. It is an educational summary of the "
                                                                                             "retrieved evidence, not medical advice."}]}], site_url, cta={"label": "View the report", "url": report_url})


def welcome_email(site_url: str) -> Dict[str, str]:
    """Template only: account emails (welcome, verification, password reset) are sent by Supabase Auth, whose templates are edited in the Supabase dashboard."""
    return compose("welcome", "Welcome to Truveliq", [{"paragraphs": [{"text": "Truveliq helps you check health claims against real research. Classifications describe the quality of "
                                                                               "evidence, not whether any person's experience is true."}]}], site_url, cta={"label": "Get started", "url": site_url})
