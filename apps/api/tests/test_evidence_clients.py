import httpx

from app import net
from app.config import Settings
from app.evidence.base import QueryPlan
from app.evidence.clinicaltrials import ClinicalTrialsClient
from app.evidence.openfda import OpenFDAClient
from app.evidence.pubmed import PubMedClient, build_term, parse_sample_size
from app.evidence.synonyms import expand

EFETCH = """<PubmedArticleSet><PubmedArticle><MedlineCitation><PMID>123</PMID><Article><Journal><JournalIssue><PubDate><Year>2020</Year><Month>Jan</Month></PubDate></JournalIssue></Journal>
<ArticleTitle>Vitamin D for diabetes</ArticleTitle><Abstract><AbstractText Label="METHODS">We enrolled n = 240 adults.</AbstractText><AbstractText Label="CONCLUSIONS">No effect on HbA1c.</AbstractText></Abstract>
<AuthorList><Author><LastName>Smith</LastName><Initials>J</Initials></Author></AuthorList><PublicationTypeList><PublicationType>Randomized Controlled Trial</PublicationType></PublicationTypeList></Article>
<MeshHeadingList><MeshHeading><DescriptorName>Humans</DescriptorName></MeshHeading></MeshHeadingList></MedlineCitation>
<PubmedData><ArticleIdList><ArticleId IdType="doi">10.1/x</ArticleId></ArticleIdList></PubmedData></PubmedArticle></PubmedArticleSet>"""


async def test_pubmed_esearch_efetch():
    seen = []

    def h(r: httpx.Request):
        seen.append(r.url.path)
        if "esearch" in r.url.path:
            return httpx.Response(200, json={"esearchresult": {"idlist": ["123"]}})
        return httpx.Response(200, text=EFETCH)
    net.set_transport(httpx.MockTransport(h))
    recs = await PubMedClient(Settings()).search(QueryPlan(treatment_terms=expand("vitamin D"), condition_terms=["diabetes"]))
    r = recs[0]
    assert r.source_record_id == "123" and r.population == "human" and r.sample_size == 240 and r.study_type == "randomized controlled trial"
    assert r.doi == "10.1/x" and r.key_findings == "No effect on HbA1c." and r.url.endswith("/123/")


def test_query_expansion_and_sample_size():
    assert "cholecalciferol" in expand("Vitamin D")
    t = build_term(QueryPlan(treatment_terms=["vitamin D", "cholecalciferol"], condition_terms=["diabetes"]))
    assert t == '("vitamin D" OR cholecalciferol) AND (diabetes)'
    assert parse_sample_size("Of 1,200 participants") == 1200 and parse_sample_size("none") is None


async def test_clinicaltrials_parse():
    data = {"studies": [{"protocolSection": {"identificationModule": {"nctId": "NCT01", "briefTitle": "T"}, "statusModule": {"overallStatus": "COMPLETED"},
                                             "designModule": {"studyType": "INTERVENTIONAL", "enrollmentInfo": {"count": 50}}}, "hasResults": False}]}
    net.set_transport(httpx.MockTransport(lambda r: httpx.Response(200, json=data)))
    r = (await ClinicalTrialsClient().search(QueryPlan(treatment_terms=["x"])))[0]
    assert r.source_record_id == "NCT01" and r.sample_size == 50 and "not evidence" in r.limitations


async def test_openfda_404_means_no_results_and_never_fabricates():
    net.set_transport(httpx.MockTransport(lambda r: httpx.Response(404, json={"error": {"code": "NOT_FOUND"}})))
    assert await OpenFDAClient().search(QueryPlan(treatment_terms=["zzz"], mode="supplement")) == []


async def test_link_only_sources_never_return_records():
    from app.evidence.linkonly import default_link_only
    for s in default_link_only():
        assert await s.search(QueryPlan(treatment_terms=["zinc"])) == []
        assert (await s.health()).status == "unknown"
