# TRUVEXA safety policy

TRUVEXA is an educational fact-checking tool, not medical advice. AI-generated analysis has not been independently clinically verified.

## Classifications
| Value | Meaning |
|---|---|
| supported | Retrieved human evidence supports the exact claim. |
| partially_supported | Some support, but narrower (population, dose, outcome, timeframe) or weaker than claimed. |
| unsupported_insufficient | Searched; no adequate evidence found. Absence of evidence, not proof of falsehood. |
| contradicted | At least one cited, directly relevant record shows the claim is false or unsafe. |
| misleading | Technically accurate pieces presented with missing or distorting context. |
| unable_to_assess | Sources unreachable, claim not checkable, or automated evaluation failed. |

## Harm vs accuracy
`harm_level` (none, low, moderate, high, severe) is assessed separately from classification. A true statement can be harmful; a false one harmless. Wording that discourages treatment (e.g. stopping insulin, chemotherapy) raises a minimum harm floor automatically. High/severe claims get `review_status=pending` and enter the human review queue.

## Never fabricate
* A citation exists only if the API fetched it from the source in this run (`verified_retrieved=true`, `retrieved_at`).
* The model may cite only ids from the retrieved set; anything else is stripped. Statements without a valid citation are moved to `assumptions`.
* No retrieved evidence, or failed retrieval, can only yield `unsupported_insufficient` or `unable_to_assess`, never `contradicted`. `contradicted` additionally needs a cited relevant record judged as contradicting; `supported` needs cited supporting evidence (no human evidence caps at `partially_supported`).
* No numeric "truth score" exists anywhere.
* If no AI provider is configured, TRUVEXA reports `ai_unavailable` and produces no results.
* Claims must be verbatim quotes from the transcript.
* WHO and NIH ODS are link-only: no records are copied or invented.

## No medical advice
Outputs never tell anyone to start, stop or change a medication; directive sentences are rewritten to "discuss with your clinician or pharmacist". Interactions are cautions only. Supplement cure-claims are flagged.

## Credentials
Statuses: verified, possible_match, not_verified, source_unavailable. Not-verified is never described as fake; every response carries a caveat and a dispute link (`/medical-disclaimer#disputes`). US NPI Registry matches are only possible matches (NPI is not licensure). GMC (UK) and MDCN (Nigeria) are not automatable lawfully/officially, so they return `source_unavailable` with an official link.

## Human review
Reviewers/admins correct or retract. Corrections store `human_override` (who, when, why, previous state) and preserve `original_ai`; retraction flags the report (`retracted`, `retraction_note`) on report and share endpoints and never deletes anything. Every admin write is in `audit_logs`; decisions in `reviewer_actions`.

## Personal data: corrections, removal, disputes
Anyone (no login) can file a request at `POST /api/v1/personal-data-requests` (correction, removal, dispute). Admins triage (`open → in_progress → resolved/rejected`) with a recorded note, audited. Target: acknowledge promptly and resolve disputes about named individuals before further publication; removal requests are honoured where legally required. Users can export (`GET /me/export`) and delete (`DELETE /me`) their data. Label images are never stored; transcripts supplied by users are stored with their analysis and deleted with it.

## No affiliation
NIH, WHO, FDA, PubMed/NCBI, ClinicalTrials.gov, GMC, MDCN and others are referenced as public information sources. TRUVEXA is not affiliated with, endorsed by, or sponsored by them, and their inclusion is not an endorsement.
