"use client"

/* ──────────────────────────────────────────────────────────────────────────
 * Agent orb (experimental "Let Richard drive" mode)
 *
 * When the chatbot starts acting on the site, the chat window shrinks into a
 * glowing orb. The orb is both:
 *   - the input: a softly blinking caret sits inside it; typing makes it bounce
 *     and stretch into a capsule holding your text (Enter sends)
 *   - the pointer: it flies to whatever it's showing, with Richard's reply in a
 *     speech bubble attached, and highlights it for a moment
 *
 * Tours: the bot plans the stops (start_tour), and the orb drives them: it opens
 * each page, waits for it to render, and quietly asks the bot to present it (a
 * hidden "site" message, sent with the new page's contents). Once the bot has
 * pointed things out, the orb gives you time to read and moves on. The bubble shows
 * which stop you're on, with buttons to skip ahead or end the tour. Typing anything,
 * Escape, the ×, or opening another page yourself ends it too. The last stop stays
 * up until you press Finish.
 * (The bot used to open each next page itself, but Haiku often forgot, which
 * stalled tours after one stop.)
 *
 * Lives in the root layout (never unmounts), so it survives page changes. The
 * conversation itself is in lib/chat-store.ts, shared with the chat window.
 * ────────────────────────────────────────────────────────────────────────── */

import { useEffect, useRef, useState } from "react"
import { usePathname, useRouter } from "next/navigation"
import { Maximize2, X } from "lucide-react"
import { SITE_PAGES, type AgentAction } from "@/lib/agent"
import { runChatTurn } from "@/lib/chat-client"
import { getMessages, useChatMessages } from "@/lib/chat-store"

// ── Tuning ───────────────────────────────────────────────────────────────────
const ORB_SIZE = 52
const MAX_CAPSULE_WIDTH = 320
const BUBBLE_WIDTH = 300
const FLIGHT_MS = 700 // matches the transition in globals.css (.agent-orb-anchor)
const POINT_HOLD_MS = 1400 // how long it lingers on something it points at
const HIGHLIGHT_MS = 1500 // matches the agent-highlight animation in globals.css
const RETURN_HOME_MS = 1600 // idle this long after acting → fly back to the dock
const ARRIVE_DELAY_MS = 700 // let a new page render before presenting it
const BETWEEN_STOPS_MS = 1200 // pause after presenting a stop, before the next one
const ARRIVE_TIMEOUT_MS = 6000 // a tour page that hasn't opened by now: try again, then skip it
// Time to read a tour stop's text before the orb moves on. 55ms a character is
// about 200 words a minute, a relaxed pace: the bubble moves while the orb points,
// which makes it slower to read. (It was 45ms capped at 7s, which cut off any
// reply over ~155 characters; replies in testing were 120 to 290.)
const READ_MS_PER_CHAR = 55
const READ_MIN_MS = 3000
const READ_MAX_MS = 11000
const GAP = 14 // px between the orb and what it points at
const MOBILE_NAV_CLEARANCE = 96 // px kept free at the bottom on phones, where the nav pill sits

// ── Talking to the orb from outside React ───────────────────────────────────
// The chat window (in the header) and the orb (in the layout) are in different
// React trees, so the chat hands actions over through this module-level handle.
// The header owns the chat window's open state, so the orb asks it to close or
// open through window events.
export const COLLAPSE_CHAT_EVENT = "agent:collapse-chat"
export const EXPAND_CHAT_EVENT = "agent:expand-chat"

let orbHandle: { start: (actions: AgentAction[]) => Promise<void> } | null = null

/**
 * Shrinks into the orb and performs `actions`. Resolves once they're done (a
 * tour keeps going after that). Used by the chat window, and by WebMCP tools
 * (components/webmcp-tools.tsx) so an outside AI's actions are visible too.
 * Returns false if the orb isn't mounted (e.g. XP mode).
 */
export async function startAgentRun(actions: AgentAction[]): Promise<boolean> {
  if (!orbHandle) return false
  await orbHandle.start(actions)
  return true
}

interface Point {
  x: number
  y: number
}

/** The page paths a tour visits, and which one it's on. */
interface Tour {
  stops: string[]
  index: number
}

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))
const clamp = (n: number, min: number, max: number) => Math.min(max, Math.max(min, n))

/** Markdown → plain text for the bubble (link cards, bold and code don't fit in it). */
function toPlain(markdown: string): string {
  return markdown
    .replace(/\[([^\]]+)\]\([^)]+\)/g, "$1")
    .replace(/[*_`#>]/g, "")
    .trim()
}

/**
 * Waits until `el` stops moving (a smooth scroll has finished), up to 3s. The limit
 * was 1.2s, but a long smooth scroll on a phone (7000px down /amd) took 1.5s, so
 * the orb flew to where the heading was mid-scroll and pointed at empty space.
 */
async function waitForSettle(el: HTMLElement) {
  let last = el.getBoundingClientRect().top
  let still = 0
  const until = performance.now() + 3000
  while (still < 4 && performance.now() < until) {
    await new Promise(requestAnimationFrame)
    const top = el.getBoundingClientRect().top
    still = Math.abs(top - last) < 0.5 ? still + 1 : 0
    last = top
  }
}

/** Scrolls `el` into view if it isn't already, then waits for the scroll to end. */
async function ensureVisible(el: HTMLElement, smooth: boolean) {
  const rect = el.getBoundingClientRect()
  const inView = rect.top >= 60 && rect.bottom <= window.innerHeight - 120
  if (inView) return
  el.scrollIntoView({ behavior: smooth ? "smooth" : "auto", block: "center" })
  await waitForSettle(el)
}

/**
 * Scrolls a section's heading to about a quarter of the way down the screen:
 * clear of the sticky header, with the section's content in view below it.
 * (block: "start" alone put headings at the very top, under the header.)
 */
async function scrollToReadingSpot(el: HTMLElement, smooth: boolean) {
  // scroll-margin-top is the space scrollIntoView leaves above the element. It's
  // set just for this scroll, then put back. scrollIntoView (rather than
  // window.scrollTo) because this site scrolls .app-scroll-shell, not the window,
  // and scrollIntoView finds whichever box actually scrolls.
  // 📖 Learn: CSS scroll-margin
  const before = el.style.scrollMarginTop
  el.style.scrollMarginTop = `${Math.round(window.innerHeight * 0.25)}px`
  el.scrollIntoView({ behavior: smooth ? "smooth" : "auto", block: "start" })
  await waitForSettle(el)
  el.style.scrollMarginTop = before
}

const isHeading = (el: HTMLElement) => /^H[1-4]$/.test(el.tagName) || el.classList.contains("section-label")

/**
 * What to point at for a section: its heading. A whole section can be taller than
 * the screen (the home page's Work grid is ~1400px, ~1800px on a phone), so a ring
 * around it had its edges off screen and looked like nothing was highlighted.
 */
function headingOf(section: HTMLElement): HTMLElement {
  if (isHeading(section)) return section
  return section.querySelector<HTMLElement>("h1, h2, h3, h4, .section-label") ?? section
}

/**
 * The box to point at. For a heading, just its text: a heading is as wide as the
 * column, so a ring around the element itself would be mostly empty space, and
 * the orb would have no room beside it.
 */
function boxOf(el: HTMLElement): DOMRect {
  if (!isHeading(el)) return el.getBoundingClientRect()
  // A Range around the heading's contents measures the text, not the block
  // 📖 Learn: Range.getBoundingClientRect
  const range = document.createRange()
  range.selectNodeContents(el)
  return range.getBoundingClientRect()
}

/** How long to leave a reply on screen: longer text gets longer, within limits. */
const readingTime = (text: string) => clamp(text.length * READ_MS_PER_CHAR, READ_MIN_MS, READ_MAX_MS)

/** A page's short name: "Case study: Transit Planner" → "Transit Planner", "Home: hero, …" → "Home". */
function pageName(path: string): string {
  const label = SITE_PAGES.find((p) => p.path === path)?.label ?? path
  return label.replace(/^Case study: /, "").split(":")[0]
}

/** A ring around `el` that fades in and out (CSS animation), then removes itself. */
function highlight(el: HTMLElement) {
  const pad = 6
  const ring = document.createElement("div")
  ring.className = "agent-highlight"
  const radius = parseFloat(getComputedStyle(el).borderTopLeftRadius) || 8
  ring.style.borderRadius = `${radius + pad}px`
  // Measured every frame, not once, so the ring stays on `el` if the visitor scrolls
  const follow = () => {
    // The page changed under it (the visitor clicked away): `el` is gone, and its
    // box would read as 0×0 in the top-left corner, so drop the ring now
    if (!el.isConnected) {
      ring.remove()
      return
    }
    const rect = boxOf(el)
    Object.assign(ring.style, {
      left: `${rect.left - pad}px`,
      top: `${rect.top - pad}px`,
      width: `${rect.width + pad * 2}px`,
      height: `${rect.height + pad * 2}px`,
    })
    if (ring.isConnected) requestAnimationFrame(follow)
  }
  document.body.appendChild(ring)
  follow()
  setTimeout(() => ring.remove(), HIGHLIGHT_MS)
}

/** Where the orb should sit to point at `rect`: beside it if there's room, else below. */
function spotNextTo(rect: DOMRect): Point {
  const r = ORB_SIZE / 2
  // Lowest the orb may sit: on phones, above the nav pill instead of on top of it
  const bottomInset = window.innerWidth < 768 ? MOBILE_NAV_CLEARANCE : 8
  const maxY = window.innerHeight - r - bottomInset
  const y = clamp(rect.top + rect.height / 2, r + 8, maxY)
  if (rect.right + GAP + ORB_SIZE < window.innerWidth - 8) return { x: rect.right + GAP + r, y }
  if (rect.left - GAP - ORB_SIZE > 8) return { x: rect.left - GAP - r, y }
  return {
    x: clamp(rect.left + rect.width / 2, r + 8, window.innerWidth - r - 8),
    y: clamp(rect.bottom + GAP + r, r + 8, maxY),
  }
}

export function AgentOrb() {
  const router = useRouter()
  const pathname = usePathname()
  const [messages] = useChatMessages()

  const [visible, setVisible] = useState(false)
  const [spot, setSpot] = useState<Point | null>(null) // null = resting at the dock
  const [dock, setDock] = useState<Point>({ x: 0, y: 0 })
  const [input, setInput] = useState("")
  const [inputWidth, setInputWidth] = useState(0)
  const [thinking, setThinking] = useState(false)
  // The bubble only shows replies from this point in the conversation on, so a
  // new step (next tour stop, a new question) never shows the previous step's
  // text while the next reply is on its way.
  const [bubbleFrom, setBubbleFrom] = useState(0)
  /** Clears the bubble: everything said so far is from an earlier step. */
  const newStep = () => setBubbleFrom(getMessages().length)

  const orbRef = useRef<HTMLFormElement>(null)
  const inputRef = useRef<HTMLInputElement>(null)
  // Bumped whenever the visitor takes over: anything holding an older token stops
  const runToken = useRef(0)
  // The tour in progress: its stops (page paths) and which one we're on
  const tour = useRef<Tour | null>(null)
  // The same tour as state, so the bubble redraws when it changes. The ref is what the
  // async code reads: after an `await`, state would still hold the old render's value.
  // 📖 Learn: refs vs state in async callbacks (stale closures)
  const [shownTour, setShownTour] = useState<Tour | null>(null)
  const setTour = (next: Tour | null) => {
    tour.current = next
    setShownTour(next)
  }
  // Cancels the reply that's on its way, when the visitor skips past it
  const request = useRef<AbortController | null>(null)
  const [failed, setFailed] = useState(false) // the last message never reached the server
  // True while the orb flies home at the end of a tour: no bubble, just the orb
  const [flyingHome, setFlyingHome] = useState(false)
  // Set while the orb is waiting for a tour stop's page to finish loading
  const awaitingArrival = useRef(false)
  const reducedMotion = useRef(false)

  // Dock: bottom centre, above the mobile nav pill
  useEffect(() => {
    reducedMotion.current = window.matchMedia("(prefers-reduced-motion: reduce)").matches
    // The dock follows the *visible* part of the page. On phones the keyboard
    // covers the bottom of the screen without shrinking innerHeight, so an orb
    // pinned to innerHeight would sit behind it while you type. visualViewport
    // is the area actually on screen, so the orb rides up above the keyboard.
    // 📖 Learn: VisualViewport API
    const viewport = window.visualViewport
    const place = () => {
      const width = viewport?.width ?? window.innerWidth
      const bottom = viewport ? viewport.offsetTop + viewport.height : window.innerHeight
      const keyboardOpen = viewport ? window.innerHeight - viewport.height > 150 : false
      // Above the mobile nav pill normally; just above the keyboard when it's open
      const lift = keyboardOpen ? 44 : width < 768 ? 132 : 64
      setDock({ x: (viewport?.offsetLeft ?? 0) + width / 2, y: bottom - lift })
    }
    place()
    window.addEventListener("resize", place)
    viewport?.addEventListener("resize", place)
    viewport?.addEventListener("scroll", place)
    return () => {
      window.removeEventListener("resize", place)
      viewport?.removeEventListener("resize", place)
      viewport?.removeEventListener("scroll", place)
    }
  }, [])

  /** Starts a new run (a visitor message or a hand-over from the chat window). */
  const begin = () => ++runToken.current
  const alive = (token: number) => token === runToken.current

  const flyTo = async (point: Point | null) => {
    setSpot(point)
    await sleep(reducedMotion.current ? 0 : FLIGHT_MS)
  }

  /** A quick squash, like a finger tapping. `scale` is separate from the flight's transform. */
  const press = async () => {
    orbRef.current?.animate([{ scale: "1" }, { scale: "0.8" }, { scale: "1" }], { duration: 240, easing: "ease-out" })
    await sleep(170)
  }

  const findTarget = (id: string) => document.querySelector<HTMLElement>(`[data-agent-id="${CSS.escape(id)}"]`)

  /** After acting, drift back to the dock (unless something else has started). */
  const restSoon = async (token: number) => {
    await sleep(RETURN_HOME_MS)
    if (alive(token)) setSpot(null)
  }

  /**
   * Goes to another page. If there's a visible link to it, fly there and press
   * it, so it opens the way a visitor's click would (e.g. the homepage cards'
   * launch animation). Otherwise just navigate.
   */
  const navigateTo = async (path: string, token: number) => {
    const link = Array.from(document.querySelectorAll<HTMLAnchorElement>(`a[href="${path}"]`)).find((a) => {
      const rect = a.getBoundingClientRect()
      return !a.closest("[data-agent-ignore]") && rect.width > 0 && rect.top >= 0 && rect.bottom <= window.innerHeight
    })
    if (!link) {
      router.push(path)
      return
    }
    const rect = link.getBoundingClientRect()
    await flyTo({ x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 })
    if (!alive(token)) return
    await press()
    link.click()
  }

  // ── Doing things ──
  /**
   * Performs a reply's actions in order. While presenting a tour stop, page
   * changes are ignored: the orb, not the bot, decides when to move on.
   */
  const runActions = async (actions: AgentAction[], token: number, presenting = false) => {
    const smooth = !reducedMotion.current
    for (const action of actions) {
      if (!alive(token)) return
      switch (action.type) {
        case "point_at": {
          const el = findTarget(action.target)
          if (!el) break
          await ensureVisible(el, smooth)
          if (!alive(token)) return
          await flyTo(spotNextTo(boxOf(el)))
          highlight(el)
          await sleep(POINT_HOLD_MS)
          break
        }
        case "scroll_to": {
          const section = document.getElementById(action.section)
          if (!section) break
          const el = headingOf(section)
          await scrollToReadingSpot(el, smooth)
          if (!alive(token)) return
          await flyTo(spotNextTo(boxOf(el)))
          highlight(el)
          await sleep(POINT_HOLD_MS)
          break
        }
        case "click": {
          const el = findTarget(action.target)
          if (!el) break
          await ensureVisible(el, smooth)
          if (!alive(token)) return
          const rect = el.getBoundingClientRect()
          await flyTo({ x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 })
          await press()
          el.click()
          await sleep(600)
          break
        }
        case "open_page": {
          if (presenting || action.path === window.location.pathname) break
          await navigateTo(action.path, token)
          return // nothing can follow a page change
        }
        case "start_tour": {
          if (presenting) break
          setTour({ stops: action.stops, index: 0 })
          await goToStop(token)
          return
        }
      }
    }
  }

  /** Sends a turn in agent mode and returns the reply (null on any failure). */
  const turn = async (text: string, hidden: boolean) => {
    newStep() // the bubble shows "…" until this reply starts streaming
    setThinking(true)
    setFailed(false)
    const mine = new AbortController()
    request.current = mine
    try {
      return await runChatTurn({ text, agent: true, hidden, signal: mine.signal })
    } catch {
      if (!mine.signal.aborted) setFailed(true) // network error: say so, so they can retry
      return null
    } finally {
      // If a newer turn has started, "thinking" is about that one now: leave it on
      if (request.current === mine) setThinking(false)
    }
  }

  /** A visitor message or a chat hand-over: do the actions, then rest unless a tour took over. */
  const act = async (actions: AgentAction[], token: number) => {
    await runActions(actions, token)
    if (alive(token) && !tour.current && !awaitingArrival.current) restSoon(token)
  }

  /**
   * End of a tour: the orb flies back into the chat icon in the header (where
   * the chat came from), shrinks into it and disappears, and the icon pops as
   * if it caught it. Falls back to resting at the dock if there's no icon.
   */
  const returnToIcon = async (token: number) => {
    // The chat's home: the chat button in the desktop header, or on phones the nav
    // pill's ⋯ menu, which has "Ask Richard" in it. (Phones used to fall back to the
    // dock, so pressing Finish there only made the tour's buttons disappear.)
    const homes = document.querySelectorAll<HTMLElement>('button[aria-label="Open chat"], [aria-label="Links and settings"]')
    const icon = Array.from(homes).find((el) => {
      const rect = el.getBoundingClientRect()
      return rect.width > 0 && rect.height > 0 // the one that's on screen
    })
    if (!icon) {
      setSpot(null)
      return
    }
    setFlyingHome(true) // the bubble goes first, so just the orb flies home
    const rect = icon.getBoundingClientRect()
    await flyTo({ x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 })
    if (!alive(token)) return
    if (!reducedMotion.current) {
      await orbRef.current
        ?.animate([{ scale: "1", opacity: 1 }, { scale: "0.2", opacity: 0 }], { duration: 260, easing: "ease-in", fill: "forwards" })
        .finished.catch(() => {})
      icon.animate([{ scale: "1" }, { scale: "1.25" }, { scale: "1" }], { duration: 320, easing: "ease-out" })
    }
    if (!alive(token)) return
    setVisible(false)
    setSpot(null)
    setFlyingHome(false)
    newStep() // next time the orb appears, it starts with an empty bubble
  }

  // ── Tours ──
  /** Opens the current tour stop; presentStop runs once it has loaded. */
  const goToStop = async (token: number) => {
    const stop = tour.current?.stops[tour.current.index]
    if (!stop || !alive(token)) return
    if (stop === window.location.pathname) {
      presentStop(token) // already here
      return
    }
    awaitingArrival.current = true
    newStep() // no stale text from the last stop while the next page loads
    await navigateTo(stop, token)

    // Don't wait forever. If the page hasn't opened, go there directly; if that fails too,
    // skip it. Comparing the tour object makes sure we're still on this stop: every move
    // makes a new one, so a timer left over from an earlier stop does nothing.
    const here = tour.current
    const stuck = () => alive(token) && awaitingArrival.current && tour.current === here
    await sleep(ARRIVE_TIMEOUT_MS)
    if (!stuck()) return
    router.push(stop)
    await sleep(ARRIVE_TIMEOUT_MS)
    if (!stuck()) return
    awaitingArrival.current = false
    advance(token)
  }

  /** On to the next stop, or home to the chat icon after the last one. */
  const advance = (token: number) => {
    const current = tour.current
    if (!current || !alive(token)) return
    if (current.index >= current.stops.length - 1) {
      setTour(null)
      returnToIcon(token)
      return
    }
    setTour({ ...current, index: current.index + 1 })
    goToStop(token)
  }

  /** The Next button: drop whatever is happening at this stop and move on. */
  const skipStop = () => {
    request.current?.abort()
    awaitingArrival.current = false
    advance(begin()) // a new token stops the current stop's actions
  }

  /** Asks the bot to present this stop, lets it point things out, then moves on. */
  const presentStop = async (token: number) => {
    const current = tour.current
    if (!current || !alive(token)) return
    const isLast = current.index === current.stops.length - 1
    setSpot(null)
    // "Under 35 words": longer replies overflowed the bubble on phones. "Only say
    // you'll show something if you call the tool": Haiku sometimes wrote "let me
    // show you X" and then did nothing.
    const result = await turn(
      `(site: tour stop ${current.index + 1} of ${current.stops.length}; the visitor is now on ${window.location.pathname}. ` +
        `Present this page in one or two short sentences (under 35 words), then point_at or scroll_to its best highlight. ` +
        `Only say you'll show something if you call the tool for it in this reply. Don't open other pages.` +
        (isLast ? " This is the last stop: end with one short sentence wrapping up the tour.)" : ")"),
      true,
    )
    if (!alive(token) || tour.current !== current) return
    if (!result) {
      setTour(null) // no reply (offline, rate limited): stop here instead of flying on in silence
      return
    }
    const repliedAt = performance.now()
    if (result.actions.length) await runActions(result.actions, token, true)
    // The last stop stays up until the visitor presses Finish (or ends the tour).
    // It used to close itself after the reading time, so the wrap-up, often the
    // longest text of the tour, vanished while people were still reading it.
    if (isLast) {
      if (alive(token)) setSpot(null) // back to the dock, with the bubble and its Finish button
      return
    }
    // Pointing at things uses up some of the reading time; wait out the rest
    const left = readingTime(result.content) - (performance.now() - repliedAt)
    await sleep(Math.max(left, BETWEEN_STOPS_MS))
    if (!alive(token) || tour.current !== current) return
    advance(token)
  }

  // A tour stop's page has loaded: give it a moment to render, then present it
  useEffect(() => {
    if (!awaitingArrival.current) {
      // The page changed, but not because the orb opened it: the visitor clicked a
      // link mid-tour. They've taken over, so end the tour. (It used to carry on and,
      // a few seconds later, take them away from the page they had chosen.)
      if (tour.current && pathname !== tour.current.stops[tour.current.index]) endTour()
      return
    }
    // Skipping quickly can land on the page we skipped first: keep waiting for the right one
    if (tour.current && tour.current.stops[tour.current.index] !== pathname) return
    awaitingArrival.current = false
    const token = runToken.current
    const timer = setTimeout(() => presentStop(token), ARRIVE_DELAY_MS)
    return () => clearTimeout(timer)
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pathname])

  /** The visitor takes over: stop whatever the orb is doing, and any tour. */
  const interrupt = () => {
    runToken.current++
    setFlyingHome(false)
    setTour(null)
    awaitingArrival.current = false
  }

  /** Ends a tour but leaves the orb at the dock, ready for a question. */
  const endTour = () => {
    request.current?.abort()
    interrupt()
    newStep()
    setSpot(null)
  }

  // Escape ends a tour from anywhere on the page
  useEffect(() => {
    if (!shownTour) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") endTour()
    }
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [shownTour])

  // Let the chat window hand over actions (see startAgentRun). The handle goes
  // through a ref so it always calls this render's functions.
  const startRef = useRef<(actions: AgentAction[]) => Promise<void>>(async () => {})
  startRef.current = (actions) => {
    setVisible(true)
    setSpot(null)
    window.dispatchEvent(new Event(COLLAPSE_CHAT_EVENT))
    interrupt()
    return act(actions, begin())
  }
  useEffect(() => {
    orbHandle = { start: (actions) => startRef.current(actions) }
    return () => {
      orbHandle = null
    }
  }, [])

  // ── Input ──
  const onChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    interrupt()
    setInput(e.target.value)
    // Capsule width follows the text. measureText on a canvas, using the
    // input's own font, gives the width without rendering anything.
    // 📖 Learn: CanvasRenderingContext2D.measureText
    const ctx = document.createElement("canvas").getContext("2d")
    if (ctx) {
      ctx.font = getComputedStyle(e.target).font
      setInputWidth(ctx.measureText(e.target.value).width)
    }
    // A little bounce per keystroke (the `scale` property, separate from position)
    if (!reducedMotion.current) {
      orbRef.current?.animate([{ scale: "1" }, { scale: "1.06" }, { scale: "1" }], { duration: 220, easing: "ease-out" })
    }
  }

  const onSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    const text = input.trim()
    if (!text || thinking) return
    interrupt()
    const token = begin()
    setInput("")
    setInputWidth(0)
    const result = await turn(text, false)
    if (result?.actions.length && alive(token)) act(result.actions, token)
  }

  const close = () => {
    request.current?.abort()
    setFailed(false)
    interrupt()
    setVisible(false)
    setSpot(null)
  }

  const expand = () => {
    close()
    window.dispatchEvent(new Event(EXPAND_CHAT_EVENT))
  }

  if (!visible) return null

  const at = spot ?? dock
  // The orb stretches into a capsule to fit what's typed
  const width = input ? clamp(inputWidth + 44, ORB_SIZE, Math.min(MAX_CAPSULE_WIDTH, window.innerWidth - 32)) : ORB_SIZE
  // Latest visible reply, shown in the bubble
  const reply = messages.slice(bubbleFrom).reverse().find((m) => m.role === "assistant" && !m.hidden)
  // What the bubble says, in order of priority. An empty string hides the bubble.
  const getBubbleText = (): string => {
    if (flyingHome) return "" // just the orb flies home
    if (failed) return "That didn't go through. Try again?"
    if (reply?.content) return toPlain(reply.content)
    if (thinking) return "…"
    // Between stops, so the tour's buttons don't vanish while a page loads
    if (shownTour) return `Next up: ${pageName(shownTour.stops[shownTour.index])}`
    // Nothing to say (e.g. just after "End tour"): still show a bubble, because its
    // × is the only way to close the orb. Without it the orb stayed on screen with
    // no way to dismiss it.
    return "Ask me anything"
  }
  const bubbleText = getBubbleText()
  // Bubble above the orb, unless the orb is near the top; nudged sideways to stay on screen
  // (Top 40%, not just the top 200px: on a phone the bubble is nearly as wide as
  // the screen, so above the orb it covered the heading the orb was pointing at.)
  const bubbleBelow = at.y < window.innerHeight * 0.4
  // Never wider than the screen minus a 16px margin each side (small phones)
  const bubbleWidth = Math.min(BUBBLE_WIDTH, window.innerWidth - 32)
  const bubbleShift = clamp(at.x - bubbleWidth / 2, 16, window.innerWidth - 16 - bubbleWidth) - (at.x - bubbleWidth / 2)

  return (
    // data-agent-ignore: never list the orb itself as something to point at
    <div data-agent-ignore className="agent-orb-layer">
      <div
        className="agent-orb-anchor"
        style={{ transform: `translate3d(${at.x}px, ${at.y}px, 0)` }}
      >
        {bubbleText && (
          <div
            className="agent-orb-bubble"
            data-below={bubbleBelow}
            style={{ width: bubbleWidth, marginLeft: -bubbleWidth / 2 + bubbleShift }}
            aria-live="polite"
          >
            <div className="agent-orb-bubble-text">{bubbleText}</div>
            {shownTour && (
              <div className="agent-orb-tour">
                <span>
                  {shownTour.index + 1} of {shownTour.stops.length}
                </span>
                <button type="button" onClick={endTour}>End tour</button>
                <button type="button" onClick={skipStop}>
                  {shownTour.index === shownTour.stops.length - 1 ? "Finish" : "Next"}
                </button>
              </div>
            )}
            <div className="agent-orb-bubble-actions">
              <button type="button" onClick={expand} aria-label="Open full chat">
                <Maximize2 className="w-3 h-3" />
              </button>
              <button type="button" onClick={close} aria-label="Close Richard">
                <X className="w-3 h-3" />
              </button>
            </div>
          </div>
        )}
        <form
          ref={orbRef}
          className="agent-orb"
          data-thinking={thinking}
          style={{ width }}
          onSubmit={onSubmit}
          onClick={() => inputRef.current?.focus()}
        >
          <span className="agent-orb-glow" aria-hidden />
          <span className="agent-orb-core" aria-hidden />
          <input
            ref={inputRef}
            className="agent-orb-input"
            value={input}
            onChange={onChange}
            onKeyDown={(e) => {
              if (e.key === "Escape") inputRef.current?.blur()
            }}
            aria-label="Ask Richard"
            autoComplete="off"
          />
          {/* The "type here" hint: a softly blinking caret, until there's text */}
          {!input && <span className="agent-orb-caret" aria-hidden />}
        </form>
      </div>
    </div>
  )
}
