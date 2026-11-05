import { NextResponse, type NextRequest } from "next/server";
import { createServerClient, type CookieOptions } from "@supabase/ssr";
import { DEV_AUTH_ENABLED, DEV_COOKIE, HAS_SUPABASE, SUPABASE_ANON_KEY, SUPABASE_URL } from "@/lib/env";

const PROTECTED = [
  "/check", "/analyzing", "/report", "/dashboard", "/history", "/saved",
  "/verify-doctor", "/supplements/check", "/settings", "/admin",
  "/community/share", "/community/my-stories", "/evidence-watch", "/notifications",
];

export async function middleware(req: NextRequest) {
  const { pathname, search } = req.nextUrl;
  const isProtected = PROTECTED.some((p) => pathname === p || pathname.startsWith(`${p}/`));
  let res = NextResponse.next({ request: req });
  let authed = false;

  if (HAS_SUPABASE) {
    const supabase = createServerClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
      cookies: {
        getAll: () => req.cookies.getAll(),
        setAll: (list: CookieSet[]) => {
          list.forEach(({ name, value }) => req.cookies.set(name, value));
          res = NextResponse.next({ request: req });
          list.forEach(({ name, value, options }) => res.cookies.set(name, value, options));
        },
      },
    });
    try {
      const { data } = await supabase.auth.getUser();
      authed = Boolean(data.user);
    } catch {
      authed = false;
    }
  } else if (DEV_AUTH_ENABLED) {
    authed = Boolean(req.cookies.get(DEV_COOKIE)?.value && decodeURIComponent(req.cookies.get(DEV_COOKIE)!.value).startsWith("dev:"));
  }

  if (isProtected && !authed) {
    const url = req.nextUrl.clone();
    url.pathname = "/login";
    url.search = `?next=${encodeURIComponent(pathname + search)}`;
    return NextResponse.redirect(url);
  }
  return res;
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|icon.svg|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico)$).*)"],
};

type CookieSet = { name: string; value: string; options: CookieOptions };
