from __future__ import annotations

from typing import List

from ...config import Settings
from .base import SourceConnector
from .clinicaltrials import ClinicalTrialsConnector
from .openfda import OpenFDAEnforcementConnector
from .pending import default_pending
from .pubmed import PubMedConnector
from .rss import FdaMedWatchRss, FdaRecallsRss, WhoNewsRss


def build_connectors(s: Settings) -> List[SourceConnector]:
    return [PubMedConnector(s), ClinicalTrialsConnector(), OpenFDAEnforcementConnector(), FdaRecallsRss(), FdaMedWatchRss(), WhoNewsRss(), *default_pending()]
