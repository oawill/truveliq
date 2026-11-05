import { CLASSIFICATION_LABEL, HARM_LABEL, CREDENTIAL_LABEL, MEDICAL_DISCLAIMER, type Report } from "@truvexa/shared";
import { fmtDate, fmtTimestamp } from "./format";

const esc = (s: unknown) =>
  String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");
const ul = (items: string[]) => (items.length ? `<ul>${items.map((i) => `<li>${esc(i)}</li>`).join("")}</ul>` : "");

/** Builds printable HTML for expo-print. Text labels accompany every classification (no colour-only meaning). */
export function reportToHtml(r: Report): string {
  const cit = new Map(r.citations.map((c) => [c.id, c]));
  const claims = r.claims.map((c, idx) => {
    const ts = fmtTimestamp(c.timestamp_seconds);
    const refs = c.citation_ids.map((id) => cit.get(id)).filter(Boolean).map((x) => `<li>${esc(x!.title)} - <a href="${esc(x!.url)}">${esc(x!.url)}</a></li>`).join("");
    return `<div class="claim">
      <h3>Claim ${idx + 1}${ts ? ` <small>(at ${esc(ts)})</small>` : ""}</h3>
      <p class="quote">&ldquo;${esc(c.claim_text)}&rdquo;</p>
      <p><b>Evidence classification:</b> ${esc(CLASSIFICATION_LABEL[c.classification])}</p>
      <p><b>Potential harm (assessed separately):</b> ${esc(HARM_LABEL[c.harm_level])} - ${esc(c.harm_rationale)}</p>
      <p>${esc(c.explanation)}</p>
      <p><b>Confidence:</b> ${esc(c.confidence)}. ${esc(c.uncertainty_explanation)}</p>
      ${c.verified_facts.length ? `<h4>Supported by retrieved sources</h4>${ul(c.verified_facts)}` : ""}
      ${c.assumptions.length ? `<h4>Assumptions (not backed by a retrieved source)</h4>${ul(c.assumptions)}` : ""}
      ${c.missing_context.length ? `<h4>Missing context</h4>${ul(c.missing_context)}` : ""}
      ${c.questions_for_clinician.length ? `<h4>Questions for your clinician</h4>${ul(c.questions_for_clinician)}` : ""}
      ${refs ? `<h4>Sources</h4><ul>${refs}</ul>` : ""}
    </div>`;
  }).join("");
  const creds = r.credential_checks.map((c) => `<li>${esc(c.claimed_name)}: ${esc(CREDENTIAL_LABEL[c.status])}. ${esc(c.note)}</li>`).join("");
  return `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<style>body{font-family:-apple-system,Helvetica,Arial,sans-serif;color:#0B1F3A;padding:24px;line-height:1.45}
h1{font-size:22px;margin:0}h2{font-size:17px;margin-top:22px;color:#0A6E61}h3{font-size:15px;margin-bottom:4px}h4{font-size:13px;margin:10px 0 2px}
.claim{border:1px solid #D9E2EA;border-radius:10px;padding:12px;margin:10px 0;page-break-inside:avoid}.quote{font-style:italic}
small,.meta{color:#4A5B73;font-size:12px}.disc{background:#EAF7F4;border-radius:8px;padding:10px;font-size:12px;margin-top:20px}a{color:#0A6E61;word-break:break-all}</style></head><body>
<h1>Truveliq evidence report</h1><p class="meta">Truveliq AI · Cicerah Technologies Limited</p><p class="meta">Question the Claim. Trust the Evidence.</p>
<p><b>${esc(r.video_title ?? "Untitled video")}</b>${r.channel_name ? ` - ${esc(r.channel_name)}` : ""}<br><a href="${esc(r.url)}">${esc(r.url)}</a></p>
<p class="meta">Analysis date: ${esc(fmtDate(r.analysis_date))} | Evidence retrieved: ${esc(fmtDate(r.evidence_retrieved_at))}${r.ai_provider ? ` | AI: ${esc(r.ai_provider)} (model output, not clinical verification)` : ""}</p>
<h2>Claims</h2>${claims || "<p>No health claims were identified.</p>"}
${creds ? `<h2>Credential checks</h2><ul>${creds}</ul><p class="meta">Absence of a register record does not mean a person is not a qualified doctor.</p>` : ""}
${r.limitations.length ? `<h2>Limitations</h2>${ul(r.limitations)}` : ""}
<div class="disc">${esc(r.disclaimer || MEDICAL_DISCLAIMER)}</div></body></html>`;
}
