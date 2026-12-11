import { createHmac, timingSafeEqual } from "node:crypto";

export const SESSION_COOKIE = "vt_tilastot";
export const SESSION_MAX_AGE = 60 * 60 * 24 * 14;

export function dashboardPassword() {
  return String(process.env.ANALYTICS_PASSWORD || "");
}

/** Compare without leaking the password or its length through timing. */
export function passwordMatches(input, expected) {
  const a = createHmac("sha256", "vt-tilastot-password").update(String(input)).digest();
  const b = createHmac("sha256", "vt-tilastot-password")
    .update(String(expected))
    .digest();
  return timingSafeEqual(a, b);
}

export function sessionToken(password) {
  return createHmac("sha256", String(password)).update("vt-tilastot-v1").digest("hex");
}

export function tokensMatch(left, right) {
  const a = Buffer.from(String(left));
  const b = Buffer.from(String(right));
  if (a.length === 0 || a.length !== b.length) return false;
  return timingSafeEqual(a, b);
}

export function sessionCookieOptions(secure) {
  return {
    httpOnly: true,
    sameSite: "lax",
    secure: Boolean(secure),
    path: "/",
    maxAge: SESSION_MAX_AGE,
  };
}
