import { NextRequest, NextResponse } from "next/server";
import {
  SESSION_COOKIE,
  dashboardPassword,
  sessionToken,
  tokensMatch,
} from "@/lib/analytics/auth.mjs";
import { csvFilename, eventsToCsv, filterEvents } from "@/lib/analytics/engine.mjs";
import { readAllEvents } from "@/lib/analytics/store.mjs";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const password = dashboardPassword();
  const token = request.cookies.get(SESSION_COOKIE)?.value || "";
  if (!password || !tokensMatch(token, sessionToken(password))) {
    return new NextResponse("Kirjaudu sisään.", {
      status: 401,
      headers: {
        "Cache-Control": "no-store",
        "Content-Type": "text/plain; charset=utf-8",
      },
    });
  }

  const filters = {
    range: request.nextUrl.searchParams.get("range"),
    maa: request.nextUrl.searchParams.get("maa"),
    laite: request.nextUrl.searchParams.get("laite"),
  };
  let csv = "";
  try {
    csv = eventsToCsv(filterEvents(await readAllEvents(), filters));
  } catch (error) {
    console.error("tilastot: export failed", error);
    return new NextResponse("Vienti epäonnistui.", {
      status: 500,
      headers: {
        "Cache-Control": "no-store",
        "Content-Type": "text/plain; charset=utf-8",
      },
    });
  }

  return new NextResponse(csv, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="${csvFilename(filters)}"`,
      "Cache-Control": "no-store",
    },
  });
}
