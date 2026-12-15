import { discordNotificationsEnabled } from '../../src/lib/analytics/engine.mjs'
import { dispatchTicketNotifications } from '../../src/lib/ticketNotify/dispatch.mjs'
import { postDiscordEmbed } from './lib/discordWebhook.mjs'

/**
 * Polls the Shows sheet and emails waitlist subscribers when a ticket URL appears.
 * Runs on production publishes only (Netlify scheduled functions).
 */
export default async () => {
  try {
    const result = await dispatchTicketNotifications({
      postDiscord: discordNotificationsEnabled()
        ? (payload) => postDiscordEmbed(payload)
        : undefined,
    })
    console.log('ticket-notify-dispatch', JSON.stringify(result))
    return new Response(JSON.stringify(result), {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    })
  } catch (error) {
    console.error('ticket-notify-dispatch failed', error)
    return new Response(
      JSON.stringify({
        ok: false,
        error: error instanceof Error ? error.message : String(error),
      }),
      { status: 500, headers: { 'Content-Type': 'application/json' } },
    )
  }
}

export const config = {
  // Every 10 minutes UTC — catches Sheet ticketUrl updates reasonably fast.
  schedule: '*/10 * * * *',
}
