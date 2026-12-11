import { NextRequest, NextResponse } from "next/server";
import {
  SESSION_COOKIE,
  dashboardPassword,
  passwordMatches,
  sessionCookieOptions,
  sessionToken,
} from "@/lib/analytics/auth.mjs";
import { tilastotRedirect } from "@/lib/analytics/redirect";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: NextRequest) {
  const form = await request.formData();
  const password = String(form.get("password") || "");
  const expected = dashboardPassword();
  const secure = process.env.NODE_ENV === "production";

  if (!expected || !passwordMatches(password, expected)) {
    await new Promise((resolve) => setTimeout(resolve, 400));
    const response = NextResponse.redirect(
      tilastotRedirect(request, { virhe: "1" }),
      303,
    );
    response.headers.set("Cache-Control", "no-store");
    return response;
  }

  const response = NextResponse.redirect(tilastotRedirect(request), 303);
  response.cookies.set(
    SESSION_COOKIE,
    sessionToken(expected),
    sessionCookieOptions(secure),
  );
  response.headers.set("Cache-Control", "no-store");
  return response;
}
