import React from "react";
import { useRouter } from "expo-router";
import { Button, Screen } from "../../../src/ui";
import { JobList, useJobs } from "../../../src/ui/AnalysisList";
import { useAuth } from "../../../src/lib/auth";

export default function History() {
  const { api } = useAuth();
  const fetchPage = React.useCallback((c?: string) => api.listAnalyses(c), [api]);
  const state = useJobs(fetchPage);
  const router = useRouter();
  return <Screen><Button title="Saved reports" variant="secondary" icon="bookmark" onPress={() => router.push("/saved")} /><JobList state={state} emptyText="No analyses yet. Your checked links will appear here." /></Screen>;
}
