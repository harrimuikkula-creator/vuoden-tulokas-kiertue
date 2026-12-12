import { discordNotificationsEnabled } from '../../src/lib/analytics/engine.mjs'
import { storeClick } from '../../src/lib/analytics/store.mjs'
import { postDiscordEmbed } from './lib/discordWebhook.mjs'
import { readGeo } from './lib/visitSummary.mjs'
import {
  formatComedianTable,
  formatPlatformTable,
  formatTicketTable,
  incrementClickStats,
} from './lib/clickStats.mjs'

const ALLOWED_KINDS = new Set(['ticket', 'social', 'clip', 'comedian', 'button'])
const DEDUPE_MS = 45 * 1000
const recentClicks = new Map()

function json(statusCode, body) {
  return new Response(JSON.stringify(body), {
    status: statusCode,
    headers: {
      'Content-Type': 'application/json',
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Headers': 'Content-Type',
    },
  })
}

function headerMap(headers) {
  const map = {}
  headers.forEach((value, key) => {
    map[key.toLowerCase()] = value
  })
  return map
}

function readClientIp(headers) {
  const nf = String(headers['x-nf-client-connection-ip'] || '').trim()
  if (nf) return nf
  const forwarded = String(headers['x-forwarded-for'] || '')
    .split(',')[0]
    .trim()
  if (forwarded) return forwarded
  return String(headers['x-real-ip'] || '').trim()
}

function pruneDedupe(now = Date.now()) {
  for (const [key, expiresAt] of recentClicks) {
    if (expiresAt <= now) recentClicks.delete(key)
  }
}

function readBody(raw) {
  let parsed = {}
  try {
    parsed = JSON.parse(raw || '{}')
  } catch {
    parsed = {}
  }

  const kind = String(parsed.kind || '').trim()
  const meta =
    parsed.meta && typeof parsed.meta === 'object' && !Array.isArray(parsed.meta)
      ? Object.fromEntries(
          Object.entries(parsed.meta)
            .slice(0, 8)
            .map(([key, value]) => [
              String(key).slice(0, 40),
              String(value ?? '').slice(0, 200),
            ]),
        )
      : {}

  return {
    kind,
    label: String(parsed.label || '').slice(0, 200),
    href: String(parsed.href || '').slice(0, 500),
    pageUrl: String(parsed.pageUrl || '').slice(0, 500),
    referrer: String(parsed.referrer || '').slice(0, 500),
    meta,
  }
}

function formatTime(date = new Date()) {
  return new Intl.DateTimeFormat('fi-FI', {
    timeZone: 'Europe/Helsinki',
    day: 'numeric',
    month: 'numeric',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(date)
}

function buildAlert(client, stats) {
  const time = formatTime()
  const comedianTable = formatComedianTable(stats)
  const platformTable = formatPlatformTable(stats)
  const ticketTable = formatTicketTable(stats)

  if (client.kind === 'ticket') {
    const city = client.meta.city || ''
    const venue = client.meta.venue || ''
    const date = client.meta.date || ''
    const place = [venue, city].filter(Boolean).join(', ') || client.label || '—'
    return {
      username: 'Vuoden Tulokas',
      content: `🎭 **Vuoden Tulokas** · 🎫 Lippuklikki · ${place}`,
      title: '🎭 Vuoden Tulokas · liput',
      color: 0x1e3278,
      fields: [
        { name: 'Nyt', value: `${place}${date ? ` · ${date}` : ''}` },
        { name: 'Aika', value: time, inline: true },
        {
          name: 'Liput yhteensä',
          value: String(stats?.totals?.ticket || 0),
          inline: true,
        },
        { name: 'Keikat', value: ticketTable },
        { name: 'Koomikot × alustat', value: comedianTable },
        { name: 'Alustat', value: platformTable },
      ],
      footerText: 'standuptulokkaat.fi • clicks',
    }
  }

  if (client.kind === 'clip') {
    const comedian = client.meta.comedian || client.label || '—'
    const clipLabel = client.meta.clip || 'Klippi'
    return {
      username: 'Vuoden Tulokas',
      content: `🎭 **Vuoden Tulokas** · ▶️ Klippi · ${comedian}`,
      title: '🎭 Vuoden Tulokas · klippi',
      color: 0x1e3278,
      fields: [
        { name: 'Nyt', value: `${comedian} · ${clipLabel}` },
        { name: 'Aika', value: time, inline: true },
        {
          name: 'Klipit yhteensä',
          value: String(stats?.totals?.clip || 0),
          inline: true,
        },
        { name: 'Koomikot × alustat', value: comedianTable },
        { name: 'Alustat', value: platformTable },
        { name: 'Liput', value: ticketTable },
      ],
      footerText: 'standuptulokkaat.fi • clicks',
    }
  }

  const comedian = client.meta.comedian || client.label || '—'
  const platform = client.meta.platform || 'some'
  return {
    username: 'Vuoden Tulokas',
    content: `🎭 **Vuoden Tulokas** · 📱 ${platform} · ${comedian}`,
    title: '🎭 Vuoden Tulokas · some',
    color: 0x1e3278,
    fields: [
      { name: 'Nyt', value: `${comedian} · ${platform}` },
      { name: 'Aika', value: time, inline: true },
      {
        name: 'Klikit yhteensä',
        value: String(
          (stats?.totals?.social || 0) + (stats?.totals?.clip || 0),
        ),
        inline: true,
      },
      { name: 'Koomikot × alustat', value: comedianTable },
      { name: 'Alustat', value: platformTable },
      { name: 'Liput', value: ticketTable },
    ],
    footerText: 'standuptulokkaat.fi • clicks',
  }
}

export default async (req, context) => {
  if (req.method === 'OPTIONS') {
    return new Response(null, {
      status: 204,
      headers: {
        'Access-Control-Allow-Origin': '*',
        'Access-Control-Allow-Headers': 'Content-Type',
        'Access-Control-Allow-Methods': 'POST, OPTIONS',
      },
    })
  }
  if (req.method !== 'POST') {
    return json(405, { error: 'Method not allowed' })
  }

  try {
    const client = readBody(await req.text())
    if (!ALLOWED_KINDS.has(client.kind)) {
      return json(400, { error: 'Unsupported click kind' })
    }
    if (!client.href && !client.label) {
      return json(400, { error: 'Missing click target' })
    }

    const headers = headerMap(req.headers)
    const ip = readClientIp(headers) || 'unknown'
    const dedupeKey = `${ip}:${client.kind}:${client.href || client.label}`
    const now = Date.now()
    pruneDedupe(now)
    if (recentClicks.has(dedupeKey)) {
      return json(200, { ok: true, discord: false, skipped: 'duplicate' })
    }
    recentClicks.set(dedupeKey, now + DEDUPE_MS)

    const userAgent = headers['user-agent'] || ''
    try {
      await storeClick({
        kind: client.kind,
        label: client.label,
        href: client.href,
        meta: client.meta,
        pageUrl: client.pageUrl,
        referrer: client.referrer,
        userAgent,
        headers,
        ip,
        geo: readGeo(context, headers),
      })
    } catch (storeError) {
      console.warn('site-click: analytics store failed', storeError)
    }

    const legacyKind =
      client.kind === 'ticket' || client.kind === 'social' || client.kind === 'clip'
    let stats = null
    if (legacyKind) {
      try {
        stats = await incrementClickStats({
          kind: client.kind,
          comedian: client.meta.comedian || '',
          platform: client.meta.platform || client.meta.clip || '',
          venue: client.meta.venue || '',
          city: client.meta.city || '',
          showLabel: client.label || '',
        })
      } catch (statsError) {
        console.warn('site-click: click totals failed', statsError)
      }
    }

    let discordOk = false
    if (legacyKind && stats && discordNotificationsEnabled()) {
      try {
        discordOk = await postDiscordEmbed(buildAlert(client, stats))
      } catch (discordError) {
        console.warn('site-click: discord failed', discordError)
      }
    }

    return json(200, {
      ok: true,
      discord: discordOk,
      totals: stats?.totals || null,
    })
  } catch (error) {
    console.error('site-click failed', error)
    return json(500, { error: error?.message || 'Failed to record click' })
  }
}
