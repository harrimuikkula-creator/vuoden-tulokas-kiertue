/**
 * Send ticket-available emails via Resend HTTP API.
 * Requires RESEND_API_KEY. Optional RESEND_FROM_EMAIL (verified domain).
 */

function env(name) {
  try {
    if (typeof Netlify !== "undefined" && Netlify?.env?.get) {
      const v = Netlify.env.get(name);
      if (v) return v;
    }
  } catch {
    // Outside Netlify function runtime.
  }
  return process.env[name] || "";
}

export function getResendApiKey() {
  return env("RESEND_API_KEY").trim();
}

export function getFromEmail() {
  return (
    env("RESEND_FROM_EMAIL").trim() ||
    "Vuoden Tulokas <onboarding@resend.dev>"
  );
}

/**
 * @param {{
 *   to: string,
 *   show: { city: string, venue: string, date: string, ticketUrl: string },
 * }} opts
 */
export function buildTicketEmail({ to, show }) {
  const place = [show.venue, show.city].filter(Boolean).join(", ") || "keikka";
  const when = show.date ? ` ${show.date}` : "";
  const subject = `Liput auki: ${place}${when}`;
  const text = [
    `Hei!`,
    ``,
    `Liput Vuoden Tulokas Stand Up -kiertueen keikalle ovat nyt myynnissä.`,
    ``,
    `Keikka: ${place}${when}`,
    `Liput: ${show.ticketUrl}`,
    ``,
    `Tervetuloa nauramaan!`,
    `Vuoden Tulokas Stand Up -kiertue`,
    `https://standuptulokkaat.fi`,
  ].join("\n");

  const html = `
    <p>Hei!</p>
    <p>Liput <strong>Vuoden Tulokas Stand Up -kiertueen</strong> keikalle ovat nyt myynnissä.</p>
    <p>
      <strong>Keikka:</strong> ${escapeHtml(place)}${escapeHtml(when)}<br />
      <a href="${escapeAttr(show.ticketUrl)}">Osta liput</a>
    </p>
    <p>Tervetuloa nauramaan!<br />Vuoden Tulokas Stand Up -kiertue<br />
    <a href="https://standuptulokkaat.fi">standuptulokkaat.fi</a></p>
  `.trim();

  return { to, subject, text, html };
}

function escapeHtml(value) {
  return String(value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function escapeAttr(value) {
  return escapeHtml(value).replace(/'/g, "&#39;");
}

/**
 * @param {{
 *   to: string,
 *   subject: string,
 *   text: string,
 *   html: string,
 * }} email
 * @returns {Promise<{ ok: boolean, status: number, error?: string }>}
 */
export async function sendTicketEmail(email) {
  const apiKey = getResendApiKey();
  if (!apiKey) {
    return { ok: false, status: 0, error: "RESEND_API_KEY missing" };
  }

  const response = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      from: getFromEmail(),
      to: [email.to],
      subject: email.subject,
      text: email.text,
      html: email.html,
    }),
  });

  if (!response.ok) {
    const body = await response.text().catch(() => "");
    return {
      ok: false,
      status: response.status,
      error: body.slice(0, 300) || `HTTP ${response.status}`,
    };
  }

  return { ok: true, status: response.status };
}
