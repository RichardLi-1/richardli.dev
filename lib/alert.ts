// Posts a problem to Richard's alerts channel on Discord (the DISCORD_ALERT_WEBHOOK_URL env var).
//
// Use it wherever server code catches a failure and carries on (empty results, a fallback,
// skipping a step): a caught error that's only console.error'd goes unseen, because nobody
// reads Vercel's logs. That's how the chatbot's search failed for two months, and how the chat
// log's Discord webhook was deleted without anyone noticing.
//
// The same alert goes out at most once every 10 minutes per server instance, so something
// that fails on every request (a deleted webhook, a database that's down) can't flood the
// channel. (Each Vercel instance keeps its own memory, so a busy site may send a few.)
// The chat route has its own louder alert for "the chatbot is down" (alertDiscord there).

const QUIET_MS = 10 * 60 * 1000
const lastSent = new Map<string, number>() // alert title → when it was last sent

export async function sendAlert(title: string, detail: string): Promise<void> {
  const url = process.env.DISCORD_ALERT_WEBHOOK_URL
  if (!url) return // a fresh clone without the env var: nothing to send to

  const now = Date.now()
  if (now - (lastSent.get(title) ?? 0) < QUIET_MS) return
  lastSent.set(title, now)

  try {
    const res = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        embeds: [
          {
            title: `⚠️ ${title}`,
            color: 0xfee75c, // Discord yellow: something's wrong, the site is still up
            description: "```" + detail.slice(0, 3900) + "```", // a description holds 4096 characters
            timestamp: new Date().toISOString(),
          },
        ],
      }),
    })
    if (!res.ok) console.error(`Discord alert webhook answered ${res.status}`)
  } catch (err) {
    // The alerts channel itself is unreachable: there's nowhere left to report it
    console.error("Failed to send Discord alert:", err)
  }
}
