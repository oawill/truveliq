import type { MetadataRoute } from "next";
import { SITE_URL } from "@/lib/env";

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [{ userAgent: "*", allow: "/", disallow: ["/dashboard", "/history", "/saved", "/settings", "/admin", "/check", "/analyzing", "/report", "/evidence-watch", "/notifications", "/community/my-stories", "/community/share", "/verify-doctor", "/supplements/check", "/shared/", "/auth/"] }],
    sitemap: `${SITE_URL}/sitemap.xml`,
    host: SITE_URL,
  };
}
