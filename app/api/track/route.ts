import type { NextRequest } from "next/server"
import { scoreVisit } from "@/lib/human-score"
import { sendAlert } from "@/lib/alert"

// POST /api/track
// Body: { event: string, meta?: Record<string, string> }
//
// Why a server route instead of calling Discord directly from the browser?
// The webhook URL is a secret — anyone with it can post to your Discord.
// By routing through here, the URL lives only in process.env (server memory)
// and never appears in the JavaScript bundle the browser downloads.
// 📖 Learn: Next.js Route Handlers — https://nextjs.org/docs/app/building-your-application/routing/route-handlers

export async function POST(req: NextRequest) {
  const webhookUrl = process.env.DISCORD_WEBHOOK_URL

  // If the env var isn't set (e.g. in a fresh clone), silently do nothing
  // rather than crashing — tracking is non-critical.
  if (!webhookUrl) {
    return new Response(null, { status: 204 })
  }

  // Parse the event name and any extra metadata the client sent.
  // humanSignals is optional: only page visits and bounces send it.
  const { event, meta = {}, humanSignals } = await req.json()

  // Enrich events with geolocation from edge/proxy headers when available.
  // Why server-side? It avoids exposing API keys and removes client latency.
  // 📖 Learn: reverse-proxy geolocation headers (x-vercel-ip-*)
  const headers = req.headers
  const forwardedFor = headers.get("x-forwarded-for")
  const edgeIp = forwardedFor?.split(",")[0]?.trim()
  const country = headers.get("x-vercel-ip-country") || headers.get("cf-ipcountry")
  const region = headers.get("x-vercel-ip-country-region") || headers.get("x-vercel-region")
  const city = headers.get("x-vercel-ip-city")
  const latitude = headers.get("x-vercel-ip-latitude")
  const longitude = headers.get("x-vercel-ip-longitude")
  const postalCode = headers.get("x-vercel-ip-postal-code")
  const timezone = headers.get("x-vercel-ip-timezone")

  // Human-likelihood score: combines what the browser reported with this
  // request's own headers (see lib/human-score.ts for every rule and weight).
  // The typeof check guards against a hand-crafted POST sending junk here.
  const human =
    humanSignals && typeof humanSignals === "object" ? scoreVisit(humanSignals, headers) : null
  const humanMeta: Record<string, string> = human
    ? {
        [human.label === "likely bot" ? "🤖 Human likelihood" : "🧍 Human likelihood"]:
          `**${human.score}/100** (${human.label})`,
        "🧾 Why": human.reasons.join(", ") || "no signals either way",
      }
    : {}

  const enrichedMeta: Record<string, string> = {
    ...humanMeta, // first, so it's the line right under the event title
    ...(meta as Record<string, string>),
    ...(edgeIp ? { "🌐 Edge IP": edgeIp } : {}),
    ...(country ? { "🌍 Country": country } : {}),
    ...(region ? { "🗺️ Region": region } : {}),
    ...(city ? { "🏙️ City": city } : {}),
    ...(latitude && longitude ? { "📍 Coordinates": `${latitude}, ${longitude}` } : {}),
    ...(postalCode ? { "📮 Postal": postalCode } : {}),
    ...(timezone ? { "🕒 Timezone": timezone } : {}),
  }

  // Build a human-readable message from the event + metadata fields
  const metaLines = Object.entries(enrichedMeta)
    .map(([k, v]) => `${k}: ${v}`)
    .join("\n")

  const message = [`🔔 ${event}`, metaLines].filter(Boolean).join("\n")

  // A chat exchange (from components/chat-box.tsx) goes as an embed: a reply can be longer
  // than the 2000 characters plain `content` allows, while an embed's description holds 4096.
  // (Embed *fields* hold only 1024, so the conversation goes in the description.)
  // 📖 Learn: Discord embed limits
  let body: unknown = { content: message }
  if (event === "chatbot") {
    const user = String((meta as Record<string, unknown>).user ?? "").slice(0, 1000)
    const assistant = String((meta as Record<string, unknown>).assistant ?? "").slice(0, 2900)
    const where = [city, region, country].filter(Boolean).join(", ")
    body = {
      embeds: [
        {
          title: "🤖 Chatbot Activity",
          color: 0x5865f2,
          description: `**📝 User**\n${user}\n\n**💬 Assistant**\n${assistant}`,
          footer: { text: where ? `📍 ${where}` : "📍 location unknown" },
          timestamp: new Date().toISOString(),
        },
      ],
    }
  }

  try {
    const res = await fetch(webhookUrl, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    })
    // fetch only throws when the network fails. A deleted webhook (404) or a message Discord
    // refuses (400) comes back as an ordinary answer, so it has to be checked here, or the
    // logging stops without anyone knowing (as happened to the old chat webhook).
    if (!res.ok) {
      await sendAlert(
        "Visitor tracking can't post to Discord",
        `DISCORD_WEBHOOK_URL answered ${res.status} for a "${event}" event.\n${(await res.text()).slice(0, 500)}\n\n` +
          `If it's 404, the webhook was deleted: make a new one in Discord and update DISCORD_WEBHOOK_URL in Vercel.`,
      )
    }
  } catch (err) {
    // The client isn't told (tracking is best-effort), but Richard is
    console.error("Failed to forward event to Discord:", err)
    await sendAlert("Visitor tracking can't reach Discord", String(err))
  }

  // 204 No Content — the client doesn't need a response body
  return new Response(null, { status: 204 })
}
