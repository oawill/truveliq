/** Holds a link received via truvexa://check?url=... while the user is signed out. */
let pendingUrl: string | null = null;
export const setPendingUrl = (u: string | null) => { pendingUrl = u; };
export const takePendingUrl = () => { const u = pendingUrl; pendingUrl = null; return u; };
