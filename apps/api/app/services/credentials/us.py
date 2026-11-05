"""US: the CMS NPPES NPI Registry has an official public API. It identifies providers (NPI) and carries
self-reported taxonomy/license data; it does NOT confirm current state licensure. State boards/FSMB DocInfo
are not freely automatable, so a match is only ever a `possible_match`."""
from __future__ import annotations

from typing import List

from ... import net
from ...models import CredentialCheckRequest, CredentialMatch
from .base import AdapterResult, RegisterAdapter, split_name

DOCINFO = "https://www.docinfo.org/"


class UsNpiAdapter(RegisterAdapter):
    country = "US"
    register_name = "US NPI Registry (CMS NPPES) - state licensing boards not checked"
    register_url = "https://npiregistry.cms.hhs.gov/search"

    async def lookup(self, req: CredentialCheckRequest) -> AdapterResult:
        first, last = split_name(req.name)
        if not first or not last:
            return AdapterResult("not_verified", "A first and last name are needed to search the NPI Registry.")
        params = {"version": "2.1", "first_name": first, "last_name": last, "limit": "5"}
        st = (req.jurisdiction or "").strip().upper()
        if len(st) == 2:
            params["state"] = st
        try:
            r = await net.safe_get("https://npiregistry.cms.hhs.gov/api/", params=params, timeout=10.0)
            r.raise_for_status()
            data = r.json()
        except Exception:
            return AdapterResult("source_unavailable", f"The NPI Registry could not be reached. For licensure, check the state medical board or FSMB DocInfo: {DOCINFO}")
        matches: List[CredentialMatch] = []
        for rec in data.get("results", [])[:5]:
            b = rec.get("basic", {})
            tax = (rec.get("taxonomies") or [{}])[0]
            nm = f"{b.get('first_name', '')} {b.get('last_name', '')}".strip().title()
            matches.append(CredentialMatch(
                name=nm + (f", {b['credential']}" if b.get("credential") else ""), registration_number=str(rec.get("number")) if rec.get("number") else None,
                status_text=f"NPI record ({b.get('status', 'status n/a')}); taxonomy: {tax.get('desc', 'n/a')}; state: {tax.get('state', 'n/a')}",
                specialty=tax.get("desc"), register_url=f"https://npiregistry.cms.hhs.gov/provider-view/{rec.get('number')}"))
        if matches:
            return AdapterResult(
                "possible_match",
                "One or more NPI Registry records share this name. An NPI shows a provider identifier exists; its credential and licence fields are self-reported "
                f"and it does not confirm a current state licence. Confirm licensure with the state medical board or FSMB DocInfo: {DOCINFO}", matches)
        return AdapterResult(
            "not_verified",
            "No NPI Registry record was found for this name and state. This does not mean the person is unqualified: the name may differ, they may not hold an NPI, "
            f"or they may be licensed outside the US. State boards were not checked: {DOCINFO}")
