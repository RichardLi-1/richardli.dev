"use client"
import { useState, useRef, useEffect, useLayoutEffect, memo } from "react"
import type React from "react"
import Link from "next/link"
// Glisse liquid-glass controls (experimental, see components/animated-header.tsx),
// in place of the shadcn Button/Input this file used before
import { Button, Input, Switch } from "glisse"
import { Send, Info, ArrowUpRight, Mail, MousePointer2 } from "lucide-react"
import ReactMarkdown from "react-markdown"
import remarkGfm from "remark-gfm"
import { mainProjects } from "@/components/mainProjects"
import posthog from "posthog-js"
import { getMessages, useAgentMode, useChatMessages, type ChatMessage } from "@/lib/chat-store"
import { Q_PATTERN, runChatTurn } from "@/lib/chat-client"
import { startAgentRun } from "@/components/agent-orb"
import { DRIVE_MODE_ENABLED } from "@/lib/agent"

// Videos can't be used as <img> thumbnails — fall back to logo, then nothing.
function projectThumbnail(p: typeof mainProjects[number]): string | undefined {
  const isVideo = (s?: string) => s?.endsWith(".mov") || s?.endsWith(".mp4")
  if (!isVideo(p.image)) return p.image || undefined
  return p.logo || undefined
}

// Metadata for internal pages — used to render link cards in chat responses.
// When Claude references a page with a markdown link like [text](/path), the
// `a` component below intercepts it and renders this card instead of plain text.
// Work project entries are generated from mainProjects so they stay in sync automatically.
const PAGE_META: Record<string, { label: string; description: string; image?: string }> = {
  "/":                    { label: "Home",             description: "Hero, current roles, featured projects", image: "/images/website-thumbnail.png" },
  "/#projects":           { label: "Projects",         description: "Featured work on the homepage",         image: "/images/projects/transitplanner/banner.png" },
  "/transit/photography": { label: "Transit Photography", description: "Photos from the TTC and beyond",    image: "/images/projects/future-forward/workshop-1.jpeg" },
  "/transit/fanning":     { label: "Fanning Gallery",  description: "Fanning-style photo layout",           image: "/images/projects/future-forward/workshop-1.jpeg" },
  "/transit/hypo-maps":   { label: "Hypo Maps",        description: "Hypothetical transit map designs",     image: "/images/projects/transit/banner.png" },
  "/chat":                { label: "Chat",              description: "This chatbot" },
  "/more":                { label: "More",              description: "More about Richard" },
  // Spread project entries so adding a project to mainProjects.ts is all that's needed.
  ...Object.fromEntries(
    mainProjects.map(p => [
      `/${p.id}`,
      { label: p.title, description: p.description ?? "", image: projectThumbnail(p) },
    ])
  ),
}

// The iPad cursor (components/ipad-cursor.tsx) sizes its hover highlight from
// the <a>/<Link> itself. A plain inline <a> is only one line of text tall, so
// around these cards it drew a grey bar across their bottom edge. Giving each
// link the card's display + corner radius makes the link's box the card's box.
function PageCard({ href, children }: { href: string; children: React.ReactNode }) {
  const meta = PAGE_META[href]
  // If we don't recognise the path, fall back to a normal external link
  if (!meta) return (
    <a href={href} className="underline" style={{ color: "var(--text)" }} target="_blank" rel="noopener noreferrer">{children}</a>
  )
  return (
    // Block-level so it breaks out of the surrounding sentence onto its own line.
    // Using a div wrapper because Next.js Link can't be a block inside a <p>.
    <div style={{ margin: "8px 0" }}>
      <Link href={href} style={{ textDecoration: "none", display: "flex", borderRadius: 12 }}>
        <span style={{
          display: "inline-flex", alignItems: "center", gap: 0,
          borderRadius: 12, overflow: "hidden",
          background: "var(--surface)", border: "1px solid var(--border-2)",
          transition: "background 0.15s",
          width: "100%"
        }}
          onMouseEnter={e => (e.currentTarget.style.background = "var(--surface-hover)")}
          onMouseLeave={e => (e.currentTarget.style.background = "var(--surface)")}
        >
          {meta.image && (
            <img
              src={meta.image}
              alt=""
              style={{ width: 72, height: 52, objectFit: "cover", flexShrink: 0 }}
            />
          )}
          <span style={{ display: "flex", flexDirection: "column", gap: 2, padding: "8px 10px", flex: 1, minWidth: 0 }}>
            <span style={{ fontSize: 12, color: "var(--text)", fontFamily: "var(--font-ui)", letterSpacing: "0.02em", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{meta.label}</span>
            <span style={{ fontSize: 11, color: "var(--text-4)", fontFamily: "var(--font-ui)", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{meta.description}</span>
          </span>
          <span style={{ paddingRight: 10, flexShrink: 0 }}>
            <ArrowUpRight style={{ width: 12, height: 12, color: "var(--text-4)" }} />
          </span>
        </span>
      </Link>
    </div>
  )
}

// Curated metadata for known external URLs Claude might reference.
// For anything not listed here, ExternalCard falls back to showing the domain + favicon.
const KNOWN_LINKS: Record<string, { label: string; description: string }> = {
  "https://github.com/evanzyang91/transit-planner":  { label: "Transit Planner",         description: "Open source on GitHub — give it a star!" },
  "https://github.com/richardli":                    { label: "GitHub",                  description: "@richardli" },
  "https://linkedin.com/in/richardli":               { label: "LinkedIn",                description: "Richard Li" },
  "https://apps.apple.com/app/boink":                { label: "Bo!nk",                   description: "Windows Vista-inspired inkball game on the App Store" },
  "https://www.transitplanner.app/map":      { label: "Transit Planner App",     description: "Try the live app" },
  "https://youtu.be/Pkpd0WDR_sA":                   { label: "Father Figure Demo",      description: "Watch the Hack the North demo" },
  "https://devpost.com/software/transit-planner":    { label: "Transit Planner Devpost", description: "Hack Canada 2026 — Google AI Track winner" },
}

// Metadata for font cards rendered via the custom font: URL scheme.
// FontCard shows the typeface rendered in itself so the user immediately sees what it looks like.
const FONT_META: Record<string, { name: string; family: string; description: string }> = {
  "toronto-subway": { name: "Toronto Subway", family: "'Toronto Subway', sans-serif", description: "Body text, UI labels & nav" },
  "sfcamera":       { name: "SFCamera",       family: "'SFCamera', sans-serif",       description: "Hero headings (h1 only)" },
}

function FontCard({ href }: { href: string }) {
  const key = href.replace("font:", "")
  const meta = FONT_META[key]
  if (!meta) return null
  return (
    <div style={{ margin: "8px 0" }}>
      <span style={{
        display: "inline-flex", alignItems: "center", gap: 12,
        padding: "10px 14px", borderRadius: 12,
        background: "var(--surface)", border: "1px solid var(--border-2)",
        maxWidth: 280,
      }}>
        {/* Sample rendered in the actual font so it speaks for itself */}
        <span style={{
          fontFamily: meta.family, fontSize: 20, color: "var(--text)",
          lineHeight: 1, flexShrink: 0, letterSpacing: "0.02em",
        }}>
          Aa
        </span>
        <span style={{ display: "flex", flexDirection: "column", gap: 2, minWidth: 0 }}>
          <span style={{ fontSize: 12, color: "var(--text)", fontFamily: "var(--font-ui)", letterSpacing: "0.02em", whiteSpace: "nowrap" }}>{meta.name}</span>
          <span style={{ fontSize: 11, color: "var(--text-4)", fontFamily: "var(--font-ui)", whiteSpace: "nowrap" }}>{meta.description}</span>
        </span>
      </span>
    </div>
  )
}

function ExternalCard({ href, children }: { href: string; children: React.ReactNode }) {
  const known = KNOWN_LINKS[href]
  // Use Google's favicon service to get the site icon — works for any domain
  const domain = new URL(href).hostname
  const favicon = `https://www.google.com/s2/favicons?domain=${domain}&sz=32`
  const label = known?.label ?? (children as string) ?? domain
  const description = known?.description ?? domain

  return (
    <div style={{ margin: "8px 0" }}>
      <a href={href} target="_blank" rel="noopener noreferrer" style={{ textDecoration: "none", display: "inline-flex", borderRadius: 12 }}>
        <span style={{
          display: "inline-flex", alignItems: "center", gap: 10,
          padding: "8px 12px", borderRadius: 12,
          background: "var(--surface)", border: "1px solid var(--border-2)",
          transition: "background 0.15s", maxWidth: 280,
        }}
          onMouseEnter={e => (e.currentTarget.style.background = "var(--surface-hover)")}
          onMouseLeave={e => (e.currentTarget.style.background = "var(--surface)")}
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={favicon} alt="" style={{ width: 16, height: 16, borderRadius: 4, flexShrink: 0 }} />
          <span style={{ display: "flex", flexDirection: "column", gap: 2, minWidth: 0 }}>
            <span style={{ fontSize: 12, color: "var(--text)", fontFamily: "var(--font-ui)", letterSpacing: "0.02em", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{label}</span>
            <span style={{ fontSize: 11, color: "var(--text-4)", fontFamily: "var(--font-ui)", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{description}</span>
          </span>
          <ArrowUpRight style={{ width: 12, height: 12, color: "var(--text-4)", flexShrink: 0 }} />
        </span>
      </a>
    </div>
  )
}

function MusicCard({ href }: { href: string }) {
  return (
    <div style={{ margin: "10px 0", maxWidth: 400 }}>
      <iframe
        allow="autoplay *; encrypted-media *; fullscreen *; clipboard-write"
        style={{ width: "100%", overflow: "hidden", borderRadius: 12, border: "none" }}
        height="175"
        sandbox="allow-forms allow-popups allow-same-origin allow-scripts allow-storage-access-by-user-activation allow-top-navigation-by-user-activation"
        src={href}
      />
    </div>
  )
}

function EmailCard({ href }: { href: string }) {
  const email = href.replace("mailto:", "")
  return (
    <div style={{ margin: "8px 0" }}>
      <a href={href} style={{ textDecoration: "none", display: "inline-flex", borderRadius: 12 }}>
        <span style={{
          display: "inline-flex", alignItems: "center", gap: 10,
          padding: "8px 12px", borderRadius: 12,
          background: "var(--surface)", border: "1px solid var(--border-2)",
          transition: "background 0.15s",
        }}
          onMouseEnter={e => (e.currentTarget.style.background = "var(--surface-hover)")}
          onMouseLeave={e => (e.currentTarget.style.background = "var(--surface)")}
        >
          <Mail style={{ width: 14, height: 14, color: "var(--text-3)", flexShrink: 0 }} />
          <span style={{ display: "flex", flexDirection: "column", gap: 2 }}>
            <span style={{ fontSize: 12, color: "var(--text)", fontFamily: "var(--font-ui)", letterSpacing: "0.02em" }}>Email Richard</span>
            <span style={{ fontSize: 11, color: "var(--text-4)", fontFamily: "var(--font-ui)" }}>{email}</span>
          </span>
          <ArrowUpRight style={{ width: 12, height: 12, color: "var(--text-4)", flexShrink: 0 }} />
        </span>
      </a>
    </div>
  )
}

// tel: links open the native dialer on mobile — renders identically to EmailCard but with a phone icon.
function PhoneCard({ href }: { href: string }) {
  const number = href.replace("tel:", "")
  return (
    <div style={{ margin: "8px 0" }}>
      <a href={href} style={{ textDecoration: "none", display: "inline-flex", borderRadius: 12 }}>
        <span style={{
          display: "inline-flex", alignItems: "center", gap: 10,
          padding: "8px 12px", borderRadius: 12,
          background: "var(--surface)", border: "1px solid var(--border-2)",
          transition: "background 0.15s",
        }}
          onMouseEnter={e => (e.currentTarget.style.background = "var(--surface-hover)")}
          onMouseLeave={e => (e.currentTarget.style.background = "var(--surface)")}
        >
          {/* Using inline SVG so we don't need to add a new lucide import */}
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" style={{ color: "var(--text-3)", flexShrink: 0 }}>
            <path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07A19.5 19.5 0 0 1 4.69 13.1a19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 3.6 2h3a2 2 0 0 1 2 1.72c.127.96.361 1.903.7 2.81a2 2 0 0 1-.45 2.11L7.91 9.91a16 16 0 0 0 6.06 6.06l1.27-.85a2 2 0 0 1 2.11-.45c.907.339 1.85.573 2.81.7A2 2 0 0 1 22 16.92z"/>
          </svg>
          <span style={{ display: "flex", flexDirection: "column", gap: 2 }}>
            <span style={{ fontSize: 12, color: "var(--text)", fontFamily: "var(--font-ui)", letterSpacing: "0.02em" }}>Call Richard</span>
            <span style={{ fontSize: 11, color: "var(--text-4)", fontFamily: "var(--font-ui)" }}>{number}</span>
          </span>
          <ArrowUpRight style={{ width: 12, height: 12, color: "var(--text-4)", flexShrink: 0 }} />
        </span>
      </a>
    </div>
  )
}

// Messages live in a shared store (lib/chat-store.ts) so the agent orb sees the
// same conversation, and it survives page changes. Q_PATTERN (the [Q: ...]
// follow-up question Claude appends to every reply) moved to lib/chat-client.ts.
type Message = ChatMessage

// memo prevents re-renders when message content hasn't changed.
// This is critical for MusicCard: the Apple Music iframe reloads whenever
// its parent unmounts/remounts, which happens on every streaming chunk update
// without memoization. Completed messages freeze here and their iframes stay stable.
// 📖 Learn: React.memo — https://react.dev/reference/react/memo
const MessageItem = memo(function MessageItem({ message }: { message: Message }) {
  // Strip [Q: ...] from the display content — it will be shown as a chip instead.
  const displayContent = message.role === "assistant"
    ? message.content.replace(Q_PATTERN, "").trimEnd()
    : message.content

  return (
    <div className="space-y-0.5 mb-3">
      <div className="text-sm font-semibold" style={{ color: "var(--text)" }}>
        {message.role === "user" ? "You" : "Richard"}
      </div>
      <div style={{ color: "var(--text-2)" }}>
        {message.role === "assistant" ? (
          <ReactMarkdown
            className="prose prose-sm max-w-none"
            remarkPlugins={[remarkGfm]}
            components={{
              p: ({ children }) => <div className="mb-1 last:mb-0">{children}</div>,
              strong: ({ children }) => <strong className="font-bold" style={{ color: "#4ade80" }}>{children}</strong>,
              em: ({ children }) => <em className="italic" style={{ color: "var(--text-2)" }}>{children}</em>,
              ul: ({ children }) => <ul className="list-disc list-inside mb-2">{children}</ul>,
              ol: ({ children }) => <ol className="list-decimal list-inside mb-2">{children}</ol>,
              li: ({ children }) => <li className="mb-1">{children}</li>,
              code: ({ children }) => (
                <code className="px-1 py-0.5 rounded" style={{ background: "var(--surface)", color: "var(--text-2)" }}>{children}</code>
              ),
              a: ({ children, href = "" }) => href.startsWith("font:")
                ? <FontCard href={href} />
                : href.startsWith("tel:")
                ? <PhoneCard href={href} />
                : href.startsWith("/")
                ? <PageCard href={href}>{children}</PageCard>
                : href.startsWith("mailto:")
                  ? <EmailCard href={href} />
                  : href.includes("embed.music.apple.com")
                    ? <MusicCard href={href} />
                    : href.startsWith("http")
                    ? <ExternalCard href={href}>{children}</ExternalCard>
                    : <a href={href} className="underline" style={{ color: "var(--text)" }} target="_blank" rel="noopener noreferrer">{children}</a>,
            }}
          >
            {displayContent}
          </ReactMarkdown>
        ) : (
          <div className="whitespace-pre-wrap">{displayContent}</div>
        )}
      </div>
    </div>
  )
})

interface ChatBoxProps {
  fullHeight?: boolean
  initialMessage?: string
}

const placeholders = [
  "What's your favourite song?",
  "Show me Richard's transit photos",
  "What projects has Richard built?",
  "How do I get in touch with Richard?",
  "What's Bo!nk?",
  "Show me Richard's hypothetical transit maps",
  "Where can I see all of Richard's work?",
  "Can I hire Richard?",
  "What's Richard's favourite transit line?",
  "What's your favourite pangram?",
  "Show me something Richard has designed",
  "What did Richard win at DECA?",
  "Ask me about Transit Planner",
]

// sessionStorage key for the AI opening line. Reusing it across refreshes and page
// changes means one Haiku call per visitor session instead of one per page load.
const GREETING_CACHE_KEY = "chat_greeting"

export function ChatBox({ fullHeight = false, initialMessage }: ChatBoxProps) {
  // Shared + saved for this tab (see lib/chat-store.ts); same [value, setter] shape as useState
  const [messages, setMessages] = useChatMessages()
  // "Let Richard drive": experimental agent mode, off by default
  const [savedAgentMode, setAgentMode] = useAgentMode()
  // The switch's position is saved in the browser, so anyone who turned Drive on before
  // it was hidden would still have it on, with no switch to turn it off
  const agentMode = DRIVE_MODE_ENABLED && savedAgentMode
  const [input, setInput] = useState("")
  const [isLoading, setIsLoading] = useState(false)
  const [showInfo, setShowInfo] = useState(false)
  const [placeholderIndex, setPlaceholderIndex] = useState(0)
  // Stores the [Q: ...] follow-up question Claude appends to each response.
  // Shown as a tappable chip after the last assistant message.
  const [followUpQuestion, setFollowUpQuestion] = useState<string | null>(null)
  // True while the AI opening line streams in. Kept separate from isLoading so the
  // input stays enabled (and focused) — visitors can type, they just can't send yet.
  const [isGreeting, setIsGreeting] = useState(false)
  // Same Strict Mode double-fire guard as firedInitial, but for the greeting.
  const firedGreeting = useRef(false)
  // The scrolling message list. Kept scrolled to the bottom so the latest
  // message is visible as the chat grows.
  const listRef = useRef<HTMLDivElement>(null)
  // False until the list has been shown with something in it once
  const scrolledOnce = useRef(false)
  // firedInitial prevents the initial suggestion from being sent twice in
  // React Strict Mode (which intentionally mounts effects twice in development).
  const firedInitial = useRef(false)
  // infoRef wraps the info button + dropdown so we can detect outside clicks.
  const infoRef = useRef<HTMLDivElement>(null)
  // inputRef lets the document-level Tab handler focus the input when filling a placeholder.
  const inputRef = useRef<HTMLInputElement>(null)

  // Opening the chat with a saved conversation used to animate a scroll from the
  // very top to the bottom. Now the first time there's anything to show, it
  // jumps straight to the bottom before the browser paints (useLayoutEffect
  // runs after React updates the page but before it's drawn), so you never see
  // it move. New messages after that still glide in smoothly.
  // Scrolls the list itself rather than using scrollIntoView, which can also
  // scroll the page behind the chat.
  // 📖 Learn: useEffect vs useLayoutEffect
  useLayoutEffect(() => {
    const list = listRef.current
    if (!list) return
    if (!scrolledOnce.current) {
      if (messages.length === 0 && !isLoading) return // nothing to show yet (e.g. still hydrating)
      list.scrollTop = list.scrollHeight
      scrolledOnce.current = true
      return
    }
    list.scrollTo({ top: list.scrollHeight, behavior: "smooth" })
  }, [messages, isLoading])

  useEffect(() => {
    const interval = setInterval(() => setPlaceholderIndex(i => (i + 1) % placeholders.length), 3500)
    return () => clearInterval(interval)
  }, [])

  // Document-level Tab handler so the user doesn't need to focus the input first.
  // Only fires when there's a follow-up question and the input is empty.
  useEffect(() => {
    const handleTab = (e: KeyboardEvent) => {
      if (e.key !== "Tab" || input || isLoading) return
      e.preventDefault()
      if (followUpQuestion) {
        handleSuggestion(followUpQuestion)
      } else {
        // No follow-up chip — fill the input with the current placeholder and focus it
        setInput(placeholders[placeholderIndex])
        inputRef.current?.focus()
      }
    }
    document.addEventListener("keydown", handleTab)
    return () => document.removeEventListener("keydown", handleTab)
  }, [followUpQuestion, input, isLoading])

  useEffect(() => {
    if (initialMessage && !firedInitial.current) {
      firedInitial.current = true
      handleSuggestion(initialMessage)
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  // handleSuggestion is intentionally excluded from deps to avoid re-firing —
  // we only want this to run once when the component first mounts.
  }, [initialMessage])

  // Load the AI opening line once on mount. Skipped when the page passed in an
  // initialMessage, since the visitor has already asked something.
  useEffect(() => {
    // Also skipped when this tab already has a conversation (e.g. after a page change)
    if (initialMessage || firedGreeting.current || getMessages().length > 0) return
    firedGreeting.current = true
    loadGreeting()
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const loadGreeting = async () => {
    // 1. Reuse this session's greeting if we already generated one.
    // sessionStorage can throw (private mode, blocked storage), so wrap it.
    // 📖 Learn: sessionStorage vs localStorage — https://developer.mozilla.org/en-US/docs/Web/API/Window/sessionStorage
    try {
      const cached = sessionStorage.getItem(GREETING_CACHE_KEY)
      if (cached) {
        // Older cached greetings may still carry a followUp; it's ignored (see below)
        const { content } = JSON.parse(cached) as { content: string }
        setMessages([{ id: "greeting", role: "assistant", content }])
        return
      }
    } catch {
      // Fall through and fetch a fresh one.
    }

    // 2. Otherwise stream a new one. Same reader loop as handleSubmit, minus the
    // Discord/PostHog logging, since the visitor didn't actually send anything.
    setIsGreeting(true)
    try {
      const response = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ messages: [], greeting: true }),
      })
      // On rate limit / API errors, keep the static fallback line rather than showing error text.
      if (!response.ok || !response.body) return

      const reader = response.body.getReader()
      const decoder = new TextDecoder()
      let content = ""
      while (true) {
        const { done, value } = await reader.read()
        if (done) break
        content += decoder.decode(value, { stream: true })
        setMessages([{ id: "greeting", role: "assistant", content }])
      }

      // The greeting gets no follow-up chip, so the input's rotating placeholder
      // suggestions show instead. The prompt asks for no [Q: ...], but strip one
      // anyway in case the model adds it.
      const cleanContent = content.replace(Q_PATTERN, "").trimEnd()
      if (!cleanContent) {
        setMessages([])
        return
      }
      setMessages([{ id: "greeting", role: "assistant", content: cleanContent }])
      try {
        sessionStorage.setItem(GREETING_CACHE_KEY, JSON.stringify({ content: cleanContent }))
      } catch {
        // Not cached; we'll just generate another next load.
      }
    } catch {
      // Stream died mid-way (e.g. API error after streaming started): drop the partial text.
      setMessages([])
    } finally {
      setIsGreeting(false)
    }
  }

  // Close the info dropdown when the user clicks anywhere outside it.
  // mousedown fires before blur/focus so the dropdown closes before any other
  // click handler runs — avoids flicker from open → close → open.
  useEffect(() => {
    if (!showInfo) return
    const handleOutsideClick = (e: MouseEvent) => {
      if (infoRef.current && !infoRef.current.contains(e.target as Node)) {
        setShowInfo(false)
      }
    }
    document.addEventListener("mousedown", handleOutsideClick)
    return () => document.removeEventListener("mousedown", handleOutsideClick)
  }, [showInfo])

  const sendChatbotActivity = async (userMessage: string, assistantReply: string) => {
    if (window.location.hostname === "localhost") return
    if (localStorage.getItem("skip_tracking")) return
    try {
      // Using embeds instead of plain content: embed description allows up to 4096 chars,
      // vs. the 2000-char limit on plain content that forced the old 500-char truncation.
      await fetch(
        "https://discord.com/api/webhooks/1429248057027067925/Bmd9BlC5bE5QsPlskHhxiLjNjii9lVZ-C23wOmKF5tXLwugP_KRGyniYnIMTbZKtOLdX",
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            embeds: [
              {
                title: "🤖 Chatbot Activity",
                color: 0x5865f2,
                fields: [
                  { name: "📝 User", value: userMessage, inline: false },
                  { name: "💬 Assistant", value: assistantReply, inline: false },
                ],
                footer: { text: new Date().toLocaleString() },
              },
            ],
          }),
        },
      )
    } catch (err) {
      console.error("Failed to send chatbot activity to Discord:", err)
    }
  }

  const handleSubmit = async (e: React.FormEvent, overrideInput?: string) => {
    e.preventDefault()
    const text = overrideInput ?? input
    if (!text.trim() || isLoading || isGreeting) return

    setInput("")
    setIsLoading(true)
    setFollowUpQuestion(null) // clear the previous chip when a new message is sent

    posthog.capture("chat_message_sent", {
      message_length: text.length,
      conversation_turn: messages.filter((m) => !m.hidden).length / 2 + 1,
      agent_mode: agentMode,
    })

    try {
      // Streams the reply into the shared store as it arrives, and strips the
      // [Q: ...] follow-up (see lib/chat-client.ts). In agent mode it also sends
      // what's on screen, and the reply may come back with actions.
      const result = await runChatTurn({ text, agent: agentMode })
      if (result) {
        setFollowUpQuestion(result.followUp)
        sendChatbotActivity(text, result.content)
        // The bot wants to act on the page: shrink into the orb and let it
        if (result.actions.length) startAgentRun(result.actions)
      }
    } catch {
      setMessages((prev) => [
        ...prev,
        { id: (Date.now() + 1).toString(), role: "assistant", content: "Sorry, I encountered an error. Please try again." },
      ])
    } finally {
      setIsLoading(false)
    }
  }

  // handleSuggestion lets suggestion chips submit without a real form event.
  // We pass a fake event object with a no-op preventDefault to satisfy the
  // function signature without needing a separate code path.
  const handleSuggestion = (q: string, isFollowUp = false) => {
    if (isFollowUp) {
      posthog.capture("chat_followup_clicked", { question: q })
    }
    setInput(q)
    handleSubmit({ preventDefault: () => {} } as React.FormEvent, q)
  }

  return (
    // data-agent-ignore: the agent never points at the chat itself (lib/agent-page-map.ts)
    <div data-agent-ignore className="flex flex-col h-full" style={{ position: "relative" }}>
      {/* "Let Richard drive" (experimental): lets the bot open pages, scroll,
          point and click for you, as a flying orb (components/agent-orb.tsx) */}
      {/* An on/off setting, so it's a Glisse <Switch> (iOS-style glass toggle) with
          its label beside it. --lg-scale shrinks the switch (Glisse's default is
          0.375, about 60×25px) to fit this corner. onCheckedChange hands over the
          new on/off value directly. */}
      {DRIVE_MODE_ENABLED && <div
        title="Let Richard drive: he can open pages and point things out for you (experimental)"
        style={{
          position: "absolute", top: -2, right: 36, zIndex: 10,
          display: "inline-flex", alignItems: "center", gap: 6,
          fontSize: 10, letterSpacing: "0.04em",
          fontFamily: "var(--font-ui)",
          color: agentMode ? "var(--text-2)" : "var(--text-4)",
          transition: "color 0.15s",
        }}
      >
        <MousePointer2 style={{ width: 10, height: 10 }} />
        Drive
        <Switch
          checked={agentMode}
          onCheckedChange={(checked) => {
            setAgentMode(checked)
            posthog.capture("chat_agent_mode_toggled", { enabled: checked })
          }}
          aria-label="Let Richard drive"
          style={{ "--lg-scale": 0.3 } as React.CSSProperties} // cast: CSS variables aren't in React's style type
        />
      </div>}
      <div ref={infoRef} style={{ position: "absolute", top: -2, right: 10, zIndex: 10 }}>
        <button
          onClick={() => setShowInfo(v => !v)}
          style={{
            display: "inline-flex", alignItems: "center", justifyContent: "center",
            width: 20, height: 20, borderRadius: "50%",
            background: showInfo ? "var(--surface-hover)" : "var(--surface)",
            border: "1px solid var(--border-2)",
            color: "var(--text-4)", cursor: "pointer",
            transition: "background 0.15s, color 0.15s",
          }}
          onMouseEnter={e => { e.currentTarget.style.color = "var(--text-3)"; e.currentTarget.style.background = "var(--surface-hover)" }}
          onMouseLeave={e => { e.currentTarget.style.color = "var(--text-4)"; e.currentTarget.style.background = showInfo ? "var(--surface-hover)" : "var(--surface)" }}
        >
          <Info style={{ width: 10, height: 10 }} />
        </button>

        {showInfo && (
          <div style={{
            position: "absolute", top: "calc(100% + 8px)", right: 0,
            width: 240, padding: "10px 14px", borderRadius: 12,
            background: "var(--card-bg)", border: "1px solid var(--border-2)",
            boxShadow: "0 8px 24px rgba(0,0,0,0.25)",
            fontSize: 12, color: "var(--text-3)", lineHeight: 1.6,
            fontFamily: "var(--font-ui)", letterSpacing: "0.02em",
            animation: "dropdownEnter 0.15s ease",
          }}>
            Powered by <strong style={{ color: "var(--text-2)" }}>Claude, Voyage AI, and Supabase</strong> using <code style={{ background: "var(--surface)", padding: "1px 5px", borderRadius: 4, fontSize: 11 }}>claude-haiku-4-5</code> and RAG.
          </div>
        )}
      </div>
      <div
        ref={listRef}
        className="overflow-y-auto flex-1 pr-1"
        style={{ minHeight: 0, maxHeight: fullHeight ? undefined : "24rem" }}
      >
        {/* Static fallback: only shown if the AI greeting failed or was skipped */}
        {messages.length === 0 && !isGreeting && (
          <p className="text-sm" style={{ color: "var(--text-4)", marginRight: 8 }}>
            Ask me detailed questions about Richard's projects and experiences:
          </p>
        )}

        {/* hidden = sent by the site (e.g. "carry on the tour"), not the visitor */}
        {messages.filter((message) => !message.hidden).map((message) => (
          <MessageItem key={message.id} message={message} />
        ))}

        {(isLoading || (isGreeting && messages.length === 0)) && (
          <div className="text-sm" style={{ color: "var(--text-4)" }}>Richard is thinking...</div>
        )}
      </div>

      {/* Follow-up suggestion chip — appears after each response, disappears when the user sends a new message */}
      {!isLoading && followUpQuestion && (
        <div style={{ paddingBottom: 8 }}>
          {/* A Glisse glass button. Its usual fixed 40px height is relaxed to "auto"
              so a long question can wrap onto two lines; hover is Glisse's own. */}
          <Button
            onClick={() => handleSuggestion(followUpQuestion, true)}
            style={{
              height: "auto",
              minHeight: 36,
              padding: "8px 14px",
              fontSize: 12,
              fontFamily: "var(--font-ui)",
              letterSpacing: "0.02em",
              maxWidth: "100%",
              textAlign: "left",
            }}
          >
            <span style={{ display: "flex", alignItems: "center", gap: 8 }}>
              {followUpQuestion}
              <span className="hidden md:inline" style={{
                fontSize: 10,
                color: "var(--text-4)",
                background: "var(--card-bg)",
                border: "1px solid var(--border-2)",
                borderRadius: 6,
                padding: "1px 6px",
                fontFamily: "var(--font-ui)",
                letterSpacing: "0.04em",
                lineHeight: "16px",
                flexShrink: 0,
              }}>tab</span>
            </span>
          </Button>
        </div>
      )}

      <form onSubmit={handleSubmit} className="flex gap-1 pt-4 border-t mt-4" style={{ borderColor: "var(--border-2)" }}>
        <div className="flex-1 relative">
          {/* A Glisse <Input>: a glass capsule. onValueChange hands over the new text
              directly (not an event). ref still reaches the real <input>, so focusing
              it from code works as before. maxWidth: none lifts Glisse's 360px cap so
              it fills the chat's width. */}
          <Input
            ref={inputRef}
            autoFocus
            value={input}
            onValueChange={setInput}
            onKeyDown={(e) => {
              if (e.key === "Tab" && !input && !followUpQuestion) {
                e.preventDefault()
                setInput(placeholders[placeholderIndex])
              }
            }}
            placeholder={followUpQuestion ? "" : placeholders[placeholderIndex]}
            aria-label="Message Richard"
            style={{ maxWidth: "none" }}
            disabled={isLoading}
          />
          {/* Tab hint — invisible ghost text matches placeholder width, badge lands right after it.
              pl-[14px] matches the Glisse input's 14px inner padding so the badge lines up. */}
          {!followUpQuestion && !input && (
            <div className="hidden md:flex absolute inset-0 items-center pointer-events-none pl-[14px]">
              <span style={{ visibility: "hidden", fontSize: "0.875rem", whiteSpace: "nowrap" }}>
                {placeholders[placeholderIndex]}
              </span>
              <span style={{
                marginLeft: 6,
                fontSize: 10,
                color: "var(--text-4)",
                background: "var(--card-bg)",
                border: "1px solid var(--border-2)",
                borderRadius: 6,
                padding: "1px 6px",
                fontFamily: "var(--font-ui)",
                letterSpacing: "0.04em",
                lineHeight: "16px",
                flexShrink: 0,
              }}>tab</span>
            </div>
          )}
        </div>
        {/* A Glisse glass circle. Not variant="filled": that forces a white icon,
            which would vanish on this site's cream accent in dark mode. */}
        <Button type="submit" icon={<Send className="w-4 h-4" />} aria-label="Send message" disabled={isLoading || isGreeting} />
      </form>
    </div>
  )
}
