import { NextRequest, NextResponse } from "next/server";
import { SESSION_COOKIE, sessionCookieOptions } from "@/lib/analytics/auth.mjs";
import { tilastotRedirect } from "@/lib/analytics/redirect";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: NextRequest) {
  const response = NextResponse.redirect(tilastotRedirect(request), 303);
  response.cookies.set(SESSION_COOKIE, "", {
    ...sessionCookieOptions(process.env.NODE_ENV === "production"),
    maxAge: 0,
  });
  response.headers.set("Cache-Control", "no-store");
  return response;
}
