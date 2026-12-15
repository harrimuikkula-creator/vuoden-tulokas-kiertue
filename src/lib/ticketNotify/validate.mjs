const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/**
 * @param {unknown} value
 * @returns {string | null} normalized email or null
 */
export function normalizeEmail(value) {
  const email = String(value ?? "")
    .trim()
    .toLowerCase()
    .slice(0, 254);
  if (!email || email.length < 5 || !EMAIL_RE.test(email)) return null;
  return email;
}

/**
 * @param {unknown} value
 * @returns {string}
 */
export function sanitizeShowId(value) {
  return String(value ?? "")
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9._-]+/g, "-")
    .slice(0, 80);
}
