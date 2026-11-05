import type * as T from "./types";

export interface ClientOptions {
  baseUrl: string;
  getToken: () => Promise<string | null> | string | null;
}

export class TruvexaApiError extends Error {
  constructor(public status: number, public code: string, message: string) {
    super(message);
  }
}

/** Minimal typed client. Can be superseded by the OpenAPI-generated client (npm run gen:api-client). */
export function createClient(opts: ClientOptions) {
  async function req<R>(method: string, path: string, body?: unknown): Promise<R> {
    const token = await opts.getToken();
    const res = await fetch(`${opts.baseUrl}${path}`, {
      method,
      headers: {
        "Content-Type": "application/json",
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    if (!res.ok) {
      let code = "http_error", message = res.statusText;
      try { const j = (await res.json()) as T.ApiError; code = j.error.code; message = j.error.message; } catch {}
      throw new TruvexaApiError(res.status, code, message);
    }
    if (res.status === 204) return undefined as R;
    return (await res.json()) as R;
  }
  return {
    createAnalysis: (b: T.CreateAnalysisRequest) => req<T.CreateAnalysisResponse>("POST", "/api/v1/analyses", b),
    listAnalyses: (cursor?: string) => req<T.Paginated<T.AnalysisJob>>("GET", `/api/v1/analyses${cursor ? `?cursor=${encodeURIComponent(cursor)}` : ""}`),
    getAnalysis: (id: string) => req<T.AnalysisJob>("GET", `/api/v1/analyses/${id}`),
    getReport: (id: string) => req<T.Report>("GET", `/api/v1/analyses/${id}/report`),
    submitTranscript: (id: string, transcript: string) => req<T.AnalysisJob>("POST", `/api/v1/analyses/${id}/transcript`, { transcript }),
    saveReport: (id: string) => req<void>("POST", `/api/v1/analyses/${id}/save`),
    unsaveReport: (id: string) => req<void>("DELETE", `/api/v1/analyses/${id}/save`),
    listSaved: (cursor?: string) => req<T.Paginated<T.AnalysisJob>>("GET", `/api/v1/reports?saved=true${cursor ? `&cursor=${encodeURIComponent(cursor)}` : ""}`),
    shareReport: (id: string) => req<{ share_token: string }>("POST", `/api/v1/analyses/${id}/share`),
    unshareReport: (id: string) => req<void>("DELETE", `/api/v1/analyses/${id}/share`),
    getSharedReport: (token: string) => req<T.Report>("GET", `/api/v1/shared/${token}`),
    submitCorrection: (id: string, b: T.CorrectionRequest) => req<void>("POST", `/api/v1/analyses/${id}/corrections`, b),
    checkClaim: (b: T.ClaimCheckRequest) => req<T.ClaimCheckResponse>("POST", "/api/v1/claims/check", b),
    getAnalysisStatus: (id: string) => req<T.AnalysisJob>("GET", `/api/v1/analyses/${id}/status`),
    checkCredential: (b: T.CredentialCheckRequest) => req<T.CredentialCheckResponse>("POST", "/api/v1/credentials/verify", b),
    checkSupplement: (b: T.SupplementCheckRequest) => req<T.SupplementReport>("POST", "/api/v1/products/check", b),
    submitPersonalDataRequest: (b: T.PersonalDataRequest) => req<void>("POST", "/api/v1/personal-data-requests", b),
    me: () => req<T.UserProfile>("GET", "/api/v1/me"),
    updatePreferences: (b: Partial<T.NotificationPreferences>) => req<T.UserProfile>("PATCH", "/api/v1/me/preferences", b),
    exportMyData: () => req<unknown>("GET", "/api/v1/me/export"),
    deleteMe: () => req<void>("DELETE", "/api/v1/me"),
    evidenceSources: () => req<T.EvidenceSourceStatus[]>("GET", "/api/v1/evidence/sources"),
  };
}
export type TruvexaClient = ReturnType<typeof createClient>;
