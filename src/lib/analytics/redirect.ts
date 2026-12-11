import { NextRequest } from "next/server";

const HOST = /^[A-Za-z0-9.-]+(?::\d{1,5})?$/;

/**
 * Stay on the host the browser actually used.
 * Next's nextUrl can point at localhost while the user opened 127.0.0.1,
 * and a host-only session cookie would not survive that redirect.
 */
export function tilastotRedirect(
  request: NextRequest,
  search: Record<string, string> = {},
) {
  const forwardedHost = firstHeader(request, "x-forwarded-host");
  const hostHeader = firstHeader(request, "host");
  const host = HOST.test(forwardedHost)
    ? forwardedHost
    : HOST.test(hostHeader)
      ? hostHeader
      : request.nextUrl.host;
  const forwardedProto = firstHeader(request, "x-forwarded-proto");
  const proto =
    forwardedProto === "http" || forwardedProto === "https"
      ? forwardedProto
      : request.nextUrl.protocol.replace(":", "") || "http";
  const url = new URL(`${proto}://${host}/tilastot`);
  for (const [key, value] of Object.entries(search)) {
    url.searchParams.set(key, value);
  }
  return url;
}

function firstHeader(request: NextRequest, name: string) {
  return request.headers.get(name)?.split(",")[0]?.trim() || "";
}
