import React from "react";
import { Screen } from "../../../src/ui";
import { JobList, useJobs } from "../../../src/ui/AnalysisList";
import { useAuth } from "../../../src/lib/auth";

export default function Saved() {
  const { api } = useAuth();
  const fetchPage = React.useCallback((c?: string) => api.listSaved(c), [api]);
  const state = useJobs(fetchPage);
  return <Screen><JobList state={state} emptyText="No saved reports. Tap Save on a report to keep it here." /></Screen>;
}
