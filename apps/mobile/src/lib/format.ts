export function fmtDate(iso: string | null | undefined): string {
  if (!iso) return "Not available";
  const d = new Date(iso);
  if (isNaN(d.getTime())) return "Not available";
  return d.toLocaleDateString(undefined, { year: "numeric", month: "short", day: "numeric" });
}
export function fmtDateTime(iso: string | null | undefined): string {
  if (!iso) return "Not available";
  const d = new Date(iso);
  if (isNaN(d.getTime())) return "Not available";
  return d.toLocaleString(undefined, { year: "numeric", month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" });
}
export function fmtTimestamp(sec: number | null | undefined): string | null {
  if (sec == null) return null;
  const s = Math.max(0, Math.floor(sec));
  const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), r = s % 60;
  const mm = String(m).padStart(h ? 2 : 1, "0"), rr = String(r).padStart(2, "0");
  return h ? `${h}:${mm}:${rr}` : `${mm}:${rr}`;
}
export const errMsg = (e: unknown): string => {
  if (e instanceof Error) {
    // fetch() rejects with TypeError when the API cannot be reached at all.
    if (e instanceof TypeError || /network request failed|failed to fetch|load failed/i.test(e.message)) {
      return "We can't reach Truveliq right now. Check your connection and try again.";
    }
    return e.message;
  }
  return "Something went wrong. Please try again.";
};
