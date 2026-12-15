import { buildTicketEmail, getResendApiKey, sendTicketEmail } from "./email.mjs";
import { fetchShowsForNotify } from "./shows.mjs";
import {
  getWaitlist,
  listWaitlists,
  markNotifiedInLog,
  saveWaitlist,
} from "./store.mjs";

/**
 * When a show gets a ticket URL, email everyone on that show's waitlist.
 *
 * @param {{
 *   spreadsheetId?: string,
 *   postDiscord?: (payload: object) => Promise<boolean>,
 * }} [opts]
 */
export async function dispatchTicketNotifications(opts = {}) {
  const spreadsheetId =
    opts.spreadsheetId ||
    process.env.GOOGLE_SHEETS_ID ||
    "";
  const shows = await fetchShowsForNotify(spreadsheetId);
  if (!shows.length) {
    return { ok: true, shows: 0, notified: 0, skipped: "no-shows" };
  }

  const byId = new Map(shows.map((show) => [show.id, show]));
  const waitlists = await listWaitlists();
  const apiKey = getResendApiKey();
  let notified = 0;
  let emailed = 0;
  const errors = [];

  // Also check waitlists for shows that appear in sheet (in case list missed a key)
  const showIds = new Set([
    ...waitlists.map((w) => w.showId),
    ...shows.map((s) => s.id),
  ]);

  for (const showId of showIds) {
    const show = byId.get(showId);
    if (!show?.ticketUrl) continue;

    const waitlist =
      waitlists.find((w) => w.showId === showId) || (await getWaitlist(showId));
    if (!waitlist) continue;

    const emails = Array.isArray(waitlist.emails)
      ? waitlist.emails.filter(Boolean)
      : [];
    if (!emails.length) continue;
    if (waitlist.notifiedTicketUrl === show.ticketUrl) continue;

    if (!apiKey) {
      errors.push({ showId, error: "RESEND_API_KEY missing" });
      continue;
    }

    const pending = [];
    const sent = [];
    for (const to of emails) {
      const payload = buildTicketEmail({
        to,
        show: {
          city: show.city || waitlist.city || "",
          venue: show.venue || waitlist.venue || "",
          date: show.date || waitlist.date || "",
          ticketUrl: show.ticketUrl,
        },
      });
      const result = await sendTicketEmail(payload);
      if (result.ok) {
        emailed += 1;
        sent.push(to);
      } else {
        pending.push(to);
        errors.push({ showId, email: to, error: result.error });
      }
    }

    // Durable backup: keep every address in `log` even after clearing the live queue.
    const withLog = markNotifiedInLog(waitlist, sent, show.ticketUrl);
    await saveWaitlist({
      ...withLog,
      showId,
      city: show.city || waitlist.city || "",
      venue: show.venue || waitlist.venue || "",
      date: show.date || waitlist.date || "",
      emails: pending,
      notifiedTicketUrl:
        pending.length === 0 ? show.ticketUrl : waitlist.notifiedTicketUrl,
      updatedAt: new Date().toISOString(),
    });

    if (sent.length > 0 && typeof opts.postDiscord === "function") {
      const place =
        [show.venue, show.city].filter(Boolean).join(", ") || showId;
      try {
        await opts.postDiscord({
          username: "Vuoden Tulokas",
          content: `🎭 **Vuoden Tulokas** · ✉️ Lippuilmoitukset lähetetty · ${place}`,
          title: "🎭 Vuoden Tulokas · lippuilmoitukset",
          color: 0x1e3278,
          fields: [
            { name: "Keikka", value: place },
            {
              name: "Lähetetty",
              value: String(sent.length),
              inline: true,
            },
            {
              name: "Jonossa jäljellä",
              value: String(pending.length),
              inline: true,
            },
            { name: "Liput", value: show.ticketUrl },
            {
              name: "Sähköpostit (backup)",
              value: formatEmailBackup(sent),
            },
          ],
          footerText: "standuptulokkaat.fi • ticket-notify",
        });
      } catch (error) {
        console.warn("ticket-notify: discord failed", error);
      }
    }

    if (pending.length === 0 && sent.length > 0) {
      notified += 1;
    }
  }

  return {
    ok: errors.length === 0,
    shows: shows.length,
    notified,
    emailed,
    errors: errors.slice(0, 20),
  };
}

/** Discord embed field max is 1024 chars. */
function formatEmailBackup(emails) {
  const lines = emails.map((email) => String(email));
  let text = lines.join("\n");
  if (text.length <= 1000) return text || "—";
  const kept = [];
  let used = 0;
  for (const line of lines) {
    const next = used + line.length + 1;
    if (next > 900) break;
    kept.push(line);
    used = next;
  }
  const rest = lines.length - kept.length;
  return `${kept.join("\n")}\n… +${rest} muuta`;
}
