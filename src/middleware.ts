import { NextResponse, type NextRequest } from "next/server";
import { updateSession } from "@/lib/supabase/middleware";

/**
 * Pages that need a logged-in user. This is the first layer of protection;
 * every protected page also checks on the server (requireUser / requireAdmin),
 * and the database enforces its own Row Level Security policies.
 */
const PROTECTED_PREFIXES = ["/dashboard", "/publish", "/requests", "/history", "/notifications", "/profile", "/admin", "/reset-password"];

export async function middleware(request: NextRequest) {
  const { response, user } = await updateSession(request);
  const { pathname, search } = request.nextUrl;

  const isProtected = PROTECTED_PREFIXES.some((p) => pathname === p || pathname.startsWith(`${p}/`));
  if (isProtected && !user) {
    const url = request.nextUrl.clone();
    url.pathname = pathname === "/reset-password" ? "/forgot-password" : "/login";
    url.search = "";
    if (pathname === "/reset-password") url.searchParams.set("expired", "1");
    else url.searchParams.set("next", `${pathname}${search}`);
    const redirect = NextResponse.redirect(url);
    // Keep any refreshed session cookies
    response.cookies.getAll().forEach((c) => redirect.cookies.set(c));
    return redirect;
  }

  return response;
}

export const config = {
  // Skip static files and images
  matcher: ["/((?!_next/static|_next/image|favicon.ico|icon.svg|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)"],
};
