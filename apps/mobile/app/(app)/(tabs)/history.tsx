import React from "react";
import { Screen } from "../../../src/ui";
import { JobList, useJobs } from "../../../src/ui/AnalysisList";
import { useAuth } from "../../../src/lib/auth";

export default function History() {
  const { api } = useAuth();
  const fetchPage = React.useCallback((c?: string) => api.listAnalyses(c), [api]);
  const state = useJobs(fetchPage);
  return <Screen><JobList state={state} emptyText="No analyses yet. Your checked links will appear here." /></Screen>;
}
