import type { Platform } from "@truvexa/shared";

const HOSTS: Record<Platform, string[]> = {
  youtube: ["youtube.com", "youtu.be", "youtube-nocookie.com"],
  tiktok: ["tiktok.com"],
  instagram: ["instagram.com", "instagr.am"],
  facebook: ["facebook.com", "fb.watch", "fb.com"],
};

export function detectPlatform(raw: string): { ok: true; url: string; platform: Platform } | { ok: false; error: string } {
  let text = raw.trim();
  if (!text) return { ok: false, error: "Paste a link to a video or post." };
  if (!/^https?:\/\//i.test(text)) text = `https://${text}`;
  let u: URL;
  try { u = new URL(text); } catch { return { ok: false, error: "That doesn't look like a valid link." }; }
  if (!u.hostname.includes(".")) return { ok: false, error: "That doesn't look like a valid link." };
  const host = u.hostname.toLowerCase();
  for (const p of Object.keys(HOSTS) as Platform[]) {
    if (HOSTS[p].some((h) => host === h || host.endsWith(`.${h}`))) return { ok: true, url: u.toString(), platform: p };
  }
  return { ok: false, error: "Truveliq supports YouTube, TikTok, Instagram, and Facebook links." };
}

export const PLATFORM_LABEL: Record<Platform, string> = { youtube: "YouTube", tiktok: "TikTok", instagram: "Instagram", facebook: "Facebook" };
