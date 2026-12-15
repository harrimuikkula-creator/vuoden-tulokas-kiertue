import { NextRequest, NextResponse } from "next/server";
import { discordNotificationsEnabled } from "@/lib/analytics/engine.mjs";
import { addSubscriber } from "@/lib/ticketNotify/store.mjs";
import {
  normalizeEmail,
  sanitizeShowId,
} from "@/lib/ticketNotify/validate.mjs";
import { postDiscordEmbed } from "@/lib/sitePulse/discordWebhook";

export const runtime = "nodejs";

const DEDUPE_MS = 30 * 1000;
const recent = new Map<string, number>();

function json(status: number, body: Record<string, unknown>) {
  return NextResponse.json(body, { status });
}

function prune(now = Date.now()) {
  for (const [key, expiresAt] of recent) {
    if (expiresAt <= now) recent.delete(key);
  }
}

export async function POST(request: NextRequest) {
  try {
    let parsed: Record<string, unknown> = {};
    try {
      parsed = (await request.json()) as Record<string, unknown>;
    } catch {
      parsed = {};
    }

    // Honeypot — bots fill hidden fields
    if (String(parsed.website || "").trim()) {
      return json(200, { ok: true });
    }

    const email = normalizeEmail(parsed.email);
    const showId = sanitizeShowId(parsed.showId);
    const city = String(parsed.city || "").slice(0, 120);
    const venue = String(parsed.venue || "").slice(0, 120);
    const date = String(parsed.date || "").slice(0, 40);

    if (!email) return json(400, { error: "Virheellinen sähköposti" });
    if (!showId) return json(400, { error: "Puuttuva keikka" });

    const now = Date.now();
    prune(now);
    const dedupeKey = `${showId}:${email}`;
    if (recent.has(dedupeKey)) {
      return json(200, { ok: true, already: true });
    }
    recent.set(dedupeKey, now + DEDUPE_MS);

    const result = await addSubscriber({
      showId,
      email,
      city,
      venue,
      date,
    });

    if (!result.already && discordNotificationsEnabled()) {
      const place = [venue, city].filter(Boolean).join(", ") || showId;
      try {
        await postDiscordEmbed({
          username: "Vuoden Tulokas",
          content: `🎭 **Vuoden Tulokas** · 🔔 Lippuilmoitus pyydetty · ${place}`,
          title: "🎭 Vuoden Tulokas · ilmoittautuminen",
          color: 0x2b45a2,
          fields: [
            {
              name: "Keikka",
              value: `${place}${date ? ` · ${date}` : ""}`,
            },
            { name: "Sähköposti", value: email },
          ],
          footerText: "standuptulokkaat.fi • ticket-notify",
        });
      } catch (error) {
        console.warn("ticket-notify: discord failed", error);
      }
    }

    return json(200, { ok: true, already: result.already });
  } catch (error) {
    console.error("ticket-notify failed", error);
    return json(500, {
      error: error instanceof Error ? error.message : "Tallennus epäonnistui",
    });
  }
}
