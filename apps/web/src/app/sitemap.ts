import type { MetadataRoute } from "next";
import { SITE_URL } from "@/lib/env";

const PATHS = ["/", "/about", "/pricing", "/evidence", "/supplements", "/search", "/community", "/community/guidelines", "/community/safety", "/privacy", "/terms", "/medical-disclaimer", "/corrections", "/login", "/signup"];

export default function sitemap(): MetadataRoute.Sitemap {
  return PATHS.map((p) => ({ url: `${SITE_URL}${p}`, changeFrequency: "weekly" as const, priority: p === "/" ? 1 : 0.6 }));
}
