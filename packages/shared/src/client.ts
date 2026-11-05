import type * as T from "./types";
import type * as C from "./community";
import type * as W from "./watch";

export interface ClientOptions {
  baseUrl: string;
  getToken: () => Promise<string | null> | string | null;
}

export class TruveliqApiError extends Error {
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
      throw new TruveliqApiError(res.status, code, message);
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
    // ---- Phase 2: Community Evidence Network ----
    listSupplements: (q?: string, cursor?: string) => req<T.Paginated<C.SupplementSummary>>("GET", `/api/v1/supplements?${new URLSearchParams({ ...(q ? { q } : {}), ...(cursor ? { cursor } : {}) })}`),
    getSupplement: (slug: string) => req<C.SupplementProfile>("GET", `/api/v1/supplements/${encodeURIComponent(slug)}`),
    listSupplementExperiences: (slug: string, outcome?: C.ExperienceOutcome, cursor?: string) => req<T.Paginated<C.Experience>>("GET", `/api/v1/supplements/${encodeURIComponent(slug)}/experiences?${new URLSearchParams({ ...(outcome ? { outcome } : {}), ...(cursor ? { cursor } : {}) })}`),
    listCommunityFeed: (cursor?: string, outcome?: C.ExperienceOutcome) => req<T.Paginated<C.Experience>>("GET", `/api/v1/community/experiences?${new URLSearchParams({ ...(cursor ? { cursor } : {}), ...(outcome ? { outcome } : {}) })}`),
    createExperience: (b: C.ExperienceInput) => req<C.MyExperience>("POST", "/api/v1/community/experiences", b),
    myExperiences: () => req<C.MyExperience[]>("GET", "/api/v1/community/my-experiences"),
    updateExperience: (id: string, b: Partial<C.ExperienceInput>) => req<C.MyExperience>("PATCH", `/api/v1/community/experiences/${id}`, b),
    deleteExperience: (id: string) => req<void>("DELETE", `/api/v1/community/experiences/${id}`),
    reportExperience: (id: string, b: Omit<C.CommunityReportInput, "experience_id">) => req<void>("POST", `/api/v1/community/experiences/${id}/report`, b),
    reportAdverseEvent: (b: C.AdverseEventInput) => req<C.AdverseEventResponse>("POST", "/api/v1/community/adverse-events", b),
    safetyGuidance: (country: string) => req<C.SafetyGuidance>("GET", `/api/v1/community/safety-guidance?country=${encodeURIComponent(country)}`),
    // ---- Phase 3: Evidence Watch ----
    watchDashboard: () => req<W.WatchDashboard>("GET", "/api/v1/watch/dashboard"),
    listSubscriptions: () => req<W.WatchSubscription[]>("GET", "/api/v1/watch/subscriptions"),
    follow: (b: W.FollowRequest) => req<W.WatchSubscription>("POST", "/api/v1/watch/subscriptions", b),
    unfollow: (id: string) => req<void>("DELETE", `/api/v1/watch/subscriptions/${id}`),
    listResearchUpdates: (p: { q?: string; source?: W.MonitoredSource; change_type?: W.ChangeType; supplement?: string; followed_only?: boolean; sort?: "newest" | "oldest"; cursor?: string } = {}) =>
      req<T.Paginated<W.ResearchUpdate>>("GET", `/api/v1/watch/updates?${new URLSearchParams(Object.entries(p).filter(([, v]) => v !== undefined && v !== "").map(([k, v]) => [k, String(v)]))}`),
    listSafetyAlerts: (p: { q?: string; authority?: string; jurisdiction?: string; supplement?: string; followed_only?: boolean; status?: string; sort?: "newest" | "oldest"; cursor?: string } = {}) =>
      req<T.Paginated<W.SafetyAlert>>("GET", `/api/v1/watch/alerts?${new URLSearchParams(Object.entries(p).filter(([, v]) => v !== undefined && v !== "").map(([k, v]) => [k, String(v)]))}`),
    getResearchUpdate: (id: string) => req<W.ResearchUpdate>("GET", `/api/v1/watch/updates/${id}`),
    getSafetyAlert: (id: string) => req<W.SafetyAlert>("GET", `/api/v1/watch/alerts/${id}`),
    watchSources: () => req<W.SourceMonitorStatus[]>("GET", "/api/v1/watch/sources"),
    assessmentHistory: (slug: string) => req<W.AssessmentVersion[]>("GET", `/api/v1/supplements/${encodeURIComponent(slug)}/assessment-history`),
    listNotifications: (unreadOnly?: boolean, cursor?: string) => req<T.Paginated<W.Notification>>("GET", `/api/v1/notifications?${new URLSearchParams({ ...(unreadOnly ? { unread: "true" } : {}), ...(cursor ? { cursor } : {}) })}`),
    markNotificationRead: (id: string) => req<void>("POST", `/api/v1/notifications/${id}/read`),
    markAllNotificationsRead: () => req<void>("POST", "/api/v1/notifications/read-all"),
    getWatchPreferences: () => req<W.WatchNotificationPreferences>("GET", "/api/v1/notifications/preferences"),
    updateWatchPreferences: (b: W.WatchNotificationPreferences) => req<W.WatchNotificationPreferences>("PUT", "/api/v1/notifications/preferences", b),
    registerPushToken: (b: W.PushTokenRequest) => req<void>("POST", "/api/v1/notifications/push-tokens", b),
    removePushToken: (token: string) => req<void>("DELETE", `/api/v1/notifications/push-tokens/${encodeURIComponent(token)}`),
    addExperienceFollowUp: (id: string, b: W.ExperienceFollowUpInput) => req<W.ExperienceRevision>("POST", `/api/v1/community/experiences/${id}/follow-ups`, b),
    experienceRevisions: (id: string) => req<W.ExperienceRevision[]>("GET", `/api/v1/community/experiences/${id}/revisions`),
    me: () => req<T.UserProfile>("GET", "/api/v1/me"),
    updatePreferences: (b: Partial<T.NotificationPreferences>) => req<T.UserProfile>("PATCH", "/api/v1/me/preferences", b),
    exportMyData: () => req<unknown>("GET", "/api/v1/me/export"),
    deleteMe: () => req<void>("DELETE", "/api/v1/me"),
    evidenceSources: () => req<T.EvidenceSourceStatus[]>("GET", "/api/v1/evidence/sources"),
  };
}
export type TruveliqClient = ReturnType<typeof createClient>;
/** Backward-compatible aliases for the pre-rebrand names. */
export const TruvexaApiError = TruveliqApiError;
export type TruvexaClient = TruveliqClient;
