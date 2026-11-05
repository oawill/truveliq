import type { Platform } from "@truvexa/shared";

export const PLATFORM_LABEL: Record<Platform, string> = {
  youtube: "YouTube",
  tiktok: "TikTok",
  instagram: "Instagram",
  facebook: "Facebook",
};

const HOSTS: Array<[Platform, RegExp]> = [
  ["youtube", /(^|\.)youtube\.com$|(^|\.)youtu\.be$/],
  ["tiktok", /(^|\.)tiktok\.com$/],
  ["instagram", /(^|\.)instagram\.com$/],
  ["facebook", /(^|\.)facebook\.com$|(^|\.)fb\.watch$|(^|\.)fb\.com$/],
];

export type UrlCheck = { ok: true; platform: Platform; url: string } | { ok: false; message: string };

/** Client-side convenience validation only; the API re-validates. */
export function validatePlatformUrl(raw: string): UrlCheck {
  const input = raw.trim();
  if (!input) return { ok: false, message: "Paste a link to a video or post first." };
  const withScheme = /^https?:\/\//i.test(input) ? input : `https://${input}`;
  let u: URL;
  try {
    u = new URL(withScheme);
  } catch {
    return { ok: false, message: "That doesn't look like a valid link. Check it and try again." };
  }
  if (!u.hostname.includes(".")) return { ok: false, message: "That doesn't look like a valid link." };
  const host = u.hostname.toLowerCase();
  const hit = HOSTS.find(([, re]) => re.test(host));
  if (!hit) {
    return { ok: false, message: "Truveliq currently supports YouTube, TikTok, Instagram, and Facebook links." };
  }
  return { ok: true, platform: hit[0], url: u.toString() };
}
