"""Jurisdiction guidance for adverse events. Reference only; URLs should be re-verified before launch."""
from __future__ import annotations

from typing import Optional

from ...community_models import ReportingOption, SafetyGuidance

DISCLAIMER = (
    "A report made on Truveliq is a community note, not an official regulatory report, and is not sent to any regulator. "
    "Truveliq does not determine or imply that a supplement caused any reaction. To have a reaction formally recorded, use an official channel above."
)
URGENT = (
    "If you or someone else may be in danger or has severe symptoms, contact your local emergency number or go to the nearest emergency department now. "
    "Do not wait for an online report."
)
GENERAL = "If you are worried about a reaction, contact a healthcare professional, pharmacist or poison centre. Truveliq cannot give medical advice."

_OPTIONS = {
    "US": ("911", [
        ReportingOption(name="FDA MedWatch", url="https://www.fda.gov/safety/medwatch-fda-safety-information-and-adverse-event-reporting-program",
                        note="Voluntary reporting of adverse events with supplements and other products. Verify the URL."),
        ReportingOption(name="Safety Reporting Portal (FDA/NIH)", url="https://www.safetyreporting.hhs.gov/", note="Also accepts dietary supplement reports. Verify the URL."),
        ReportingOption(name="Poison Control (US)", url="https://www.poison.org/", note="Free, confidential advice. Verify the URL.")]),
    "GB": ("999 (or 111 for non-emergency advice)", [
        ReportingOption(name="MHRA Yellow Card scheme", url="https://yellowcard.mhra.gov.uk/", note="Report suspected side effects, including from herbal and supplement products. Verify the URL.")]),
    "NG": ("112", [
        ReportingOption(name="NAFDAC (National Agency for Food and Drug Administration and Control)", url="https://www.nafdac.gov.ng/",
                        note="Nigeria's regulator; check the site for the current adverse-event / pharmacovigilance reporting channel. Verify the URL.")]),
}
_GENERIC = [ReportingOption(
    name="Your national medicines regulator or pharmacovigilance centre", url="https://www.who.int/teams/regulation-prequalification/regulation-and-safety/pharmacovigilance",
    note="Truveliq has no country-specific channel for this location. Search for your national regulator's reporting page; this link is a general WHO reference and may change.")]


def guidance_for(country: Optional[str], severity: Optional[str] = None) -> SafetyGuidance:
    c = (country or "").strip().upper()
    c = "GB" if c == "UK" else c
    emergency, opts = _OPTIONS.get(c, ("your local emergency number", _GENERIC))
    urgent = severity in ("serious", "life_threatening")
    note = (URGENT if urgent else GENERAL) + f" Emergency number: {emergency}."
    return SafetyGuidance(country=c if c in _OPTIONS else (c or "XX"), emergency_note=note, reporting_options=list(opts), disclaimer=DISCLAIMER)
