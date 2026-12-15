import { addSubscriber } from '../../src/lib/ticketNotify/store.mjs'
import {
  normalizeEmail,
  sanitizeShowId,
} from '../../src/lib/ticketNotify/validate.mjs'
import { postDiscordEmbed } from './lib/discordWebhook.mjs'

const DEDUPE_MS = 30 * 1000
const recent = new Map()

function json(statusCode, body) {
  return new Response(JSON.stringify(body), {
    status: statusCode,
    headers: { 'Content-Type': 'application/json' },
  })
}

function prune(now = Date.now()) {
  for (const [key, expiresAt] of recent) {
    if (expiresAt <= now) recent.delete(key)
  }
}

function readBody(raw) {
  let parsed = {}
  try {
    parsed = JSON.parse(raw || '{}')
  } catch {
    parsed = {}
  }
  return {
    email: parsed.email,
    showId: parsed.showId,
    city: String(parsed.city || '').slice(0, 120),
    venue: String(parsed.venue || '').slice(0, 120),
    date: String(parsed.date || '').slice(0, 40),
    website: String(parsed.website || ''), // honeypot
  }
}

export default async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response(null, { status: 204 })
  }
  if (req.method !== 'POST') {
    return json(405, { error: 'Method not allowed' })
  }

  try {
    const body = readBody(await req.text())
    if (body.website) {
      return json(200, { ok: true })
    }

    const email = normalizeEmail(body.email)
    const showId = sanitizeShowId(body.showId)
    if (!email) return json(400, { error: 'Virheellinen sähköposti' })
    if (!showId) return json(400, { error: 'Puuttuva keikka' })

    const now = Date.now()
    prune(now)
    const dedupeKey = `${showId}:${email}`
    if (recent.has(dedupeKey)) {
      return json(200, { ok: true, already: true })
    }
    recent.set(dedupeKey, now + DEDUPE_MS)

    const result = await addSubscriber({
      showId,
      email,
      city: body.city,
      venue: body.venue,
      date: body.date,
    })

    if (!result.already) {
      const place =
        [body.venue, body.city].filter(Boolean).join(', ') || showId
      try {
        await postDiscordEmbed({
          username: 'Vuoden Tulokas',
          content: `🎭 **Vuoden Tulokas** · 🔔 Lippuilmoitus pyydetty · ${place}`,
          title: '🎭 Vuoden Tulokas · ilmoittautuminen',
          color: 0x2b45a2,
          fields: [
            { name: 'Keikka', value: `${place}${body.date ? ` · ${body.date}` : ''}` },
            { name: 'Sähköposti', value: email },
          ],
          footerText: 'standuptulokkaat.fi • ticket-notify',
        })
      } catch (error) {
        console.warn('ticket-notify-subscribe: discord failed', error)
      }
    }

    return json(200, { ok: true, already: result.already })
  } catch (error) {
    console.error('ticket-notify-subscribe failed', error)
    return json(500, {
      error: error instanceof Error ? error.message : 'Tallennus epäonnistui',
    })
  }
}

