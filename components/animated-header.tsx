"use client"
import { useState, useEffect, useRef } from "react"
import type { CSSProperties, ComponentProps, ComponentType, ElementType, ReactNode } from "react"
import Link from "next/link"
// Glisse: Apple-style "Liquid Glass" components (https://glisse.kelvinzhang.ca).
// <Glass> is a plain <div> that refracts what's behind it; <Button> is a glass button;
// <SegmentedControl> is iOS 26's segmented control; <Menu> is a glass pop-up menu.
// Experimental: everything glass on this branch comes from here.
import { Button, Glass, Menu, SegmentedControl } from "glisse"
import type { MenuEntry } from "glisse"
import { usePathname, useRouter } from "next/navigation"
import { X, Sun, Moon, Linkedin, Github, Mail, Contrast, MessageCircle, Volume2, VolumeX, Play, ExternalLink, Sparkles } from "lucide-react"
import { HDR_STATE_EVENT, hdrPreferenceOn, setHdrPreference } from "@/lib/hdr-support"
import dynamic from "next/dynamic"
// The chat (markdown rendering, link cards, the chat logic) only downloads the
// first time someone opens it, instead of on every page load with the header.
// 📖 Learn: next/dynamic
const ChatBox = dynamic(() => import("@/components/chat-box").then((m) => m.ChatBox), { ssr: false })
import { COLLAPSE_CHAT_EVENT, EXPAND_CHAT_EVENT } from "@/components/agent-orb"
import { trackEvent } from "@/lib/track"

// The X (formerly Twitter) logo. It's inline because lucide's `X` is the close icon and its
// `Twitter` is the old bird. fill="currentColor" makes it follow the link's text color.
// 📖 Learn: SVG currentColor
export function XLogo({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
      <path d="M18.901 1.153h3.68l-8.04 9.19L24 22.846h-7.406l-5.8-7.584-6.638 7.584H.474l8.6-9.83L0 1.154h7.594l5.243 6.932ZM17.61 20.644h2.039L6.486 3.24H4.298Z" />
    </svg>
  )
}

// Tooltip that appears below any element on hover (desktop only — no touch support needed)
function Tip({ label, children }: { label: string; children: React.ReactNode }) {
  const tipRef = useRef<HTMLSpanElement>(null)
  return (
    <span
      style={{ position: "relative", display: "inline-flex" }}
      onMouseEnter={() => { if (tipRef.current) tipRef.current.style.opacity = "1" }}
      onMouseLeave={() => { if (tipRef.current) tipRef.current.style.opacity = "0" }}
    >
      {children}
      <span ref={tipRef} style={{
        position: "absolute", top: "calc(100% + 6px)", left: "50%",
        transform: "translateX(-50%)",
        background: "var(--card-bg)", border: "1px solid var(--border-2)",
        color: "var(--text-2)", fontSize: 11,
        fontFamily: "var(--font-ui)", letterSpacing: "0.04em",
        padding: "4px 8px", borderRadius: 8, whiteSpace: "nowrap",
        pointerEvents: "none", boxShadow: "0 4px 12px rgba(0,0,0,0.3)",
        opacity: 0, transition: "opacity 0.12s",
        zIndex: 100,
      }}>
        {label}
      </span>
    </span>
  )
}
// Sounds the panel can play — label shown to user + audio src (local or remote)
const SOUNDS = [
  { label: "Navigation",        src: "/sounds/windows-navigation-start.mp3" },
  { label: "Windows XP Startup", src: "https://hebbkx1anhila5yf.public.blob.vercel-storage.com/ytmp3free.cc_microsoft-windows-xp-startup-sound-youtubemp3free.org-jm7S6oGjDVJxF19pr1JBJX95evAsxg.mp3" },
  { label: "Windows XP Error",  src: "https://hebbkx1anhila5yf.public.blob.vercel-storage.com/Windows%20XP%20Error-8o0fMisJfb1IUupzn1eg9cQWGg7uGA.mp3" },
  { label: "Cha-ching",         src: "/sounds/cha ching.mp3" },
]

// Panel component — positioned absolutely so it drops below the trigger button.
// Props are passed down from AnimatedHeader's state instead of using a separate context.
function SoundPanel({ soundEnabled, onToggle, onClose }: { soundEnabled: boolean; onToggle: () => void; onClose: () => void }) {
  return (
    <div
      style={{
        position: "absolute", top: "calc(100% + 10px)", right: 0,
        width: 220, padding: "10px 0",
        borderRadius: 16, zIndex: 200,
        background: "var(--card-bg)", border: "1px solid var(--border-2)",
        boxShadow: "0 8px 32px rgba(0,0,0,0.3)",
        animation: "dropdownEnter 0.15s ease",
      }}
      // Clicking inside the panel shouldn't close it via the outside-click handler
      onMouseDown={e => e.stopPropagation()}
    >
      {/* Mute toggle row */}
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", padding: "6px 14px 8px" }}>
        <span style={{ fontFamily: "var(--font-ui)", fontSize: 11, color: "var(--text-3)", letterSpacing: "0.06em", textTransform: "uppercase" }}>Sounds</span>
        <button
          onClick={onToggle}
          style={{
            display: "inline-flex", alignItems: "center", gap: 4,
            padding: "3px 8px", borderRadius: 8,
            background: soundEnabled ? "var(--surface-hover)" : "var(--surface)",
            border: "1px solid var(--border-2)",
            color: soundEnabled ? "var(--text)" : "var(--text-4)",
            fontSize: 11, fontFamily: "var(--font-ui)",
            cursor: "pointer", transition: "background 0.15s, color 0.15s",
          }}
        >
          {soundEnabled ? <Volume2 style={{ width: 11, height: 11 }} /> : <VolumeX style={{ width: 11, height: 11 }} />}
          {soundEnabled ? "On" : "Off"}
        </button>
      </div>
      <div style={{ height: 1, background: "var(--border-2)", margin: "0 10px 6px" }} />
      {/* Playable sound rows */}
      {SOUNDS.map(({ label, src }) => (
        <button
          key={src}
          onClick={() => { new Audio(src).play().catch(() => {}); onClose() }}
          style={{
            display: "flex", alignItems: "center", gap: 10,
            width: "100%", padding: "7px 14px",
            background: "transparent", border: "none",
            color: "var(--text-2)", fontSize: 12,
            fontFamily: "var(--font-ui)", letterSpacing: "0.02em",
            cursor: "pointer", textAlign: "left",
          }}
          // Hover background comes from the iPad cursor's platter (components/ipad-cursor.tsx)
        >
          <Play style={{ width: 11, height: 11, color: "var(--text-4)", flexShrink: 0 }} />
          {label}
        </button>
      ))}
    </div>
  )
}

import { useWindowsXP } from "@/contexts/windows-xp-context"
import { useTheme } from "next-themes"
import posthog from "posthog-js"

// ── Site links ──
// The pages the segmented control switches between. `value` is what Glisse tracks as
// selected; `href` makes each segment a real link (see NavSegmentedControl below).
// `mobileLabel` replaces `label` in the phone bar. Glisse makes every segment as
// wide as the longest label, and the phone bar can't fit three "Experiments"-wide
// segments next to "Richard Li". So there it reads "Exp…" while the wordmark is
// full, and grows into "Experiments" as the wordmark folds to "RL": the room the
// name gives up goes to the segments (globals.css, .label-fold).
// The "…" is aria-hidden, so screen readers always hear "Experiments".
const NAV_LINKS: Array<{ value: string; label: string; href: string; mobileLabel?: ReactNode }> = [
  { value: "home", label: "Home", href: "/" },
  {
    value: "experiments", label: "Experiments", href: "/experiments",
    mobileLabel: (
      <span className="morph-label">
        Exp<span className="fold label-fold">eriments</span><span className="fold label-ellipsis" aria-hidden="true">…</span>
      </span>
    ),
  },
  { value: "transit", label: "Transit", href: "/transit/fanning" },
]

// The nav value the last header on screen had selected, so the next page's
// header can animate from it (see "The highlight fades out" in AnimatedHeader).
// A variable at the top of a module lives as long as the browser tab: moving
// between pages in the app keeps the same JavaScript running, so it survives
// one header unmounting and the next one mounting.
// undefined = no header has shown yet. On the first page load there's nothing
// to animate from, and that also keeps the browser's first render identical to
// the server's (the server never runs effects, so it always sees undefined).
// 📖 Learn: module scope vs component state, hydration
let lastShownNav: string | null | undefined = undefined

// Shared by the desktop controls bubble (as icon links) and the mobile "…" menu (as rows).
// `event` is the name trackEvent has always logged for each one.
const SOCIAL_LINKS = [
  { platform: "email", label: "Email", event: "✉️ Email clicked", Icon: Mail, iconClass: "w-4 h-4", newTab: false,
    href: "mailto:r575li@uwaterloo.ca?subject=Greetings!&body=Hi%20Richard%2C%0A%0A%0A%5BYour%20Name%5D" },
  { platform: "github", label: "GitHub", event: "🐙 GitHub clicked", Icon: Github, iconClass: "w-4 h-4", newTab: true,
    href: "https://github.com/RichardLi-1" },
  { platform: "linkedin", label: "LinkedIn", event: "🔗 LinkedIn clicked", Icon: Linkedin, iconClass: "w-4 h-4", newTab: true,
    href: "https://www.linkedin.com/in/richardli0/" },
  // w-3.5, not w-4: this solid logo fills its whole box, while lucide's outlines have padding built in
  { platform: "x", label: "X", event: "𝕏 X clicked", Icon: XLogo, iconClass: "w-3.5 h-3.5", newTab: true,
    href: "https://x.com/transitfanner" },
]

function trackSocialClick(link: (typeof SOCIAL_LINKS)[number], location: string) {
  trackEvent(link.event, { location })
  posthog.capture("social_link_clicked", { platform: link.platform, location })
}

// The gap between the mobile chat sheet and the screen's sides and bottom, as
// iOS 26's sheets float. Used for the sheet's position, its slide in and out,
// and to lift the nav bar clear of it.
const SHEET_INSET = 8

// ── A segmented control that navigates ──
// Glisse's SegmentedControl is made for picking an option: its TypeScript types only
// allow { value, label } items, and each segment is a <button role="radio">.
// But it shares its code with Glisse's TabBar, and that shared code draws any item
// that has an `href` as a link instead, using the `link` component you pass (Next's
// <Link> here). So the segments are real <a href> links, which gets back what a
// button-based nav would lose:
//   • Cmd/Ctrl/Shift-click opens a new tab (Glisse steps aside when a modifier is held)
//   • Next prefetches each page, and links can be copied or read by screen readers,
//     crawlers and the site's agent
//   • dragging the thumb onto a segment and letting go clicks that segment's link
// This alias only widens the types to say so. `as unknown as`: TypeScript refuses a
// direct `as` between types it thinks don't overlap, and going through `unknown`
// tells it we know better. The catch: we rely on something Glisse's types don't
// promise (checked in glisse 1.0.2), so after upgrading Glisse, check the nav
// segments are still <a> tags.
// 📖 Learn: TypeScript type assertions, ComponentProps<typeof X>
type NavSegmentedControlProps = Omit<ComponentProps<typeof SegmentedControl>, "items"> & {
  items: Array<{ value: string; label: ReactNode; href: string }>
  link?: ElementType
}
const NavSegmentedControl = SegmentedControl as unknown as ComponentType<NavSegmentedControlProps>

// Props passed in by each page to customize the header's nav links and context
interface AnimatedHeaderProps {
  rightLinks?: Array<{ href: string; text: string; external?: boolean }> // Extra links appended to mobile pill nav (e.g. live demo, source)
  isHomepage?: boolean  // Switches nav to homepage-specific items (e.g. Transit emphasis)
  currentPage?: string  // Current route path — used to decide which nav items to show
}

export function AnimatedHeader({
  rightLinks = [],
  isHomepage = false,
  currentPage = "",
}: AnimatedHeaderProps) {
  // Hide the header entirely when rendered inside the split-pane project iframe (?panel=1)
  const [isPanel, setIsPanel] = useState(false)
  useEffect(() => { if (window.location.search.includes("panel=1")) setIsPanel(true) }, [])

  // Mobile only: true while you scroll down, which folds the wordmark from "Richard Li" to "RL"
  const [isCompact, setIsCompact] = useState(false)
  // The mobile bar, so its folding text can be measured (see the effect below)
  const mobileBarRef = useRef<HTMLDivElement>(null)
  // True when viewport width < 768px — switches between desktop sticky header and mobile bottom pill
  const [isMobile, setIsMobile] = useState(false)
  // Prevents the theme toggle from rendering on the server (avoids hydration mismatch with next-themes)
  // 📖 Learn: hydration mismatch — https://nextjs.org/docs/messages/react-hydration-error
  const [mounted, setMounted] = useState(false)
  // Briefly true after theme toggle to fire the bounce animation on the sun/moon icon
  const [themeBounce, setThemeBounce] = useState(false)

  // ── Chat window state ──
  const [isChatOpen, setIsChatOpen] = useState(false)
  // The mobile menu's "Turn HDR off / on": only shown where the glow can actually work, which
  // components/hdr-glow.tsx works out and marks on <html data-hdr-capable>. Both sides send
  // HDR_STATE_EVENT when something changes, so this re-reads then.
  const [hdrCapable, setHdrCapable] = useState(false)
  const [hdrOn, setHdrOn] = useState(true)
  useEffect(() => {
    const read = () => {
      setHdrCapable(document.documentElement.dataset.hdrCapable === "true")
      setHdrOn(hdrPreferenceOn())
    }
    read()
    window.addEventListener(HDR_STATE_EVENT, read)
    return () => window.removeEventListener(HDR_STATE_EVENT, read)
  }, [])
  const [chatPos, setChatPos] = useState({ x: 0, y: 0 })              // top-left position of the floating window
  const [chatSize, setChatSize] = useState({ w: 520, h: 540 })        // current dimensions
  const [chatDragOffset, setChatDragOffset] = useState({ x: 0, y: 0 }) // cursor offset from window corner at drag start
  const [isDraggingChat, setIsDraggingChat] = useState(false)
  const [isResizingChat, setIsResizingChat] = useState(false)
  const [resizeStart, setResizeStart] = useState({ x: 0, y: 0, w: 520, h: 540 }) // snapshot of size + cursor at resize start
  // Ensures the window is only centered on the very first open, not re-centered on re-renders
  const chatInitialized = useRef(false)

  // soundEnabled persists in localStorage so the nav sound respects the user's preference across pages.
  // Default true — new visitors hear the sound; they can mute from the panel.
  const [soundEnabled, setSoundEnabled] = useState(true)
  const [showSoundPanel, setShowSoundPanel] = useState(false)

  useEffect(() => {
    const stored = localStorage.getItem("soundEnabled")
    if (stored !== null) setSoundEnabled(stored === "true")
  }, [])

  const toggleSound = () => {
    setSoundEnabled(v => {
      localStorage.setItem("soundEnabled", String(!v))
      return !v
    })
  }

  // ── Mobile sheet swipe-to-dismiss ──
  // Using refs (not state) so touch drag doesn't trigger React re-renders at 60fps.
  // 📖 Learn: direct DOM mutation vs. setState for animation — https://developer.mozilla.org/en-US/docs/Web/API/HTMLElement/style
  const mobileSheetRef = useRef<HTMLDivElement>(null)
  const pillNavRef = useRef<HTMLDivElement>(null)  // ref to the pill nav wrapper so it can follow the sheet drag
  const sheetDragStartY = useRef(0)
  const sheetDragStartTime = useRef(0)

  const audioRef = useRef<HTMLAudioElement>(null)
  const pathname = usePathname()
  const router = useRouter() // for in-site links opened from the mobile menu

  // Play a navigation sound on every page transition except the very first load.
  // sessionStorage persists across navigations within a tab (unlike useRef, which resets on remount).
  // 📖 Learn: sessionStorage vs localStorage — sessionStorage clears when the tab closes
  useEffect(() => {
    if (sessionStorage.getItem("nav_visited")) {
      if (soundEnabled) audioRef.current?.play().catch(() => {})
    } else {
      sessionStorage.setItem("nav_visited", "1")
    }
  }, [pathname, soundEnabled])

  const { isHighContrast, toggleHighContrast } = useWindowsXP()
  const { theme, setTheme } = useTheme()
  const handleThemeToggle = () => {
    setTheme(theme === "dark" ? "light" : "dark")
    setThemeBounce(true)
    setTimeout(() => setThemeBounce(false), 400)
  }

  // Set mounted = true after first client render so theme-dependent UI can appear safely
  useEffect(() => { setMounted(true) }, [])
  // The header bars stay hidden until this has run (globals.css, "The header waits for its
  // glass"): by now Glisse's components, which are children here and so mount first, have
  // put in their styles and measured themselves. Set once; it stays for later page changes.
  useEffect(() => { document.documentElement.dataset.glassReady = "" }, [])

  // Keep isMobile in sync with window width; cleans up the listener on unmount
  useEffect(() => {
    const handleResize = () => setIsMobile(window.innerWidth < 768)
    handleResize()
    window.addEventListener("resize", handleResize)
    return () => window.removeEventListener("resize", handleResize)
  }, [])

  // Track scrolling: isCompact folds the mobile wordmark into "RL".
  // The bar folds once you've scrolled down a little and stays folded until you're
  // back at the very top: scrolling up partway doesn't unfold it.
  // Two thresholds, not one: it folds past 48px but only unfolds at 8px or less.
  // Between them it keeps whatever it was, so a page resting right on a threshold
  // can't make it flicker. The 8px of slack covers iOS's rubber-band bounce and
  // fractional scroll positions, so "the top" doesn't have to be exactly 0.
  // `compact` mirrors the state inside this closure, where reading isCompact would
  // give a stale value.
  // 📖 Learn: stale closures in useEffect, hysteresis
  useEffect(() => {
    const scrollShell = document.querySelector<HTMLElement>(".app-scroll-shell")
    const getScrollTop = () => (scrollShell ? scrollShell.scrollTop : window.scrollY)
    let compact = false

    const handleScroll = () => {
      const top = getScrollTop()
      if (top <= 8) compact = false      // back at the top: full name
      else if (top > 48) compact = true  // scrolled down: "RL"
      setIsCompact(compact)
    }

    handleScroll()

    const scrollTarget: Window | HTMLElement = scrollShell ?? window
    scrollTarget.addEventListener("scroll", handleScroll, { passive: true })
    return () => scrollTarget.removeEventListener("scroll", handleScroll)
  }, [])

  // Text in the mobile bar that folds away: "ichard " and "i" in the wordmark
  // (leaving "RL"), and "eriments" / "…" in the Experiments segment. A fold animates
  // max-width, and CSS can't animate to or from `auto`, so each fold's real width is
  // measured here and handed to CSS as --fold-width (globals.css, .fold).
  // The UI font is the system's, so it's ready at once; measuring again after
  // document.fonts.ready only matters if the bar ever uses a web font again.
  // 📖 Learn: why `auto` can't be transitioned, document.fonts.ready, scrollWidth
  useEffect(() => {
    if (!isMobile) return
    const measure = () => {
      mobileBarRef.current?.querySelectorAll<HTMLElement>(".fold").forEach((fold) => {
        // scrollWidth is the text's full width, even while the fold is squeezed to 0
        fold.style.setProperty("--fold-width", `${fold.scrollWidth}px`)
      })
    }
    measure()
    document.fonts.ready.then(measure)
  }, [isMobile])

  // Close the sound panel when the user clicks anywhere outside of it
  useEffect(() => {
    if (!showSoundPanel) return
    const close = () => setShowSoundPanel(false)
    document.addEventListener("mousedown", close)
    return () => document.removeEventListener("mousedown", close)
  }, [showSoundPanel])

  // The agent orb (components/agent-orb.tsx) shrinks the chat away when the bot
  // starts acting on the page, and brings it back when the orb is expanded.
  useEffect(() => {
    const collapse = () => setIsChatOpen(false)
    const expand = () => setIsChatOpen(true)
    window.addEventListener(COLLAPSE_CHAT_EVENT, collapse)
    window.addEventListener(EXPAND_CHAT_EVENT, expand)
    return () => {
      window.removeEventListener(COLLAPSE_CHAT_EVENT, collapse)
      window.removeEventListener(EXPAND_CHAT_EVENT, expand)
    }
  }, [])

  // Center the chat window on first open; skip re-centering on subsequent opens
  useEffect(() => {
    if (isChatOpen && !chatInitialized.current) {
      chatInitialized.current = true
      setChatPos({
        x: Math.max(20, (window.innerWidth - 520) / 2),
        y: Math.max(20, (window.innerHeight - 560) / 2),
      })
    }
  }, [isChatOpen])

  // While dragging: track mouse globally so the window follows even if cursor leaves the title bar
  useEffect(() => {
    if (!isDraggingChat) return
    const handleMove = (e: MouseEvent) => {
      setChatPos({
        x: Math.max(0, e.clientX - chatDragOffset.x),
        y: Math.max(0, e.clientY - chatDragOffset.y),
      })
    }
    const handleUp = () => setIsDraggingChat(false)
    document.addEventListener("mousemove", handleMove)
    document.addEventListener("mouseup", handleUp)
    return () => {
      document.removeEventListener("mousemove", handleMove)
      document.removeEventListener("mouseup", handleUp)
    }
  }, [isDraggingChat, chatDragOffset])

  // While resizing: compute new dimensions from how far the cursor has moved since resize started
  useEffect(() => {
    if (!isResizingChat) return
    const handleMove = (e: MouseEvent) => {
      setChatSize({
        w: Math.max(320, resizeStart.w + (e.clientX - resizeStart.x)),
        h: Math.max(240, resizeStart.h + (e.clientY - resizeStart.y)),
      })
    }
    const handleUp = () => setIsResizingChat(false)
    document.addEventListener("mousemove", handleMove)
    document.addEventListener("mouseup", handleUp)
    return () => {
      document.removeEventListener("mousemove", handleMove)
      document.removeEventListener("mouseup", handleUp)
    }
  }, [isResizingChat, resizeStart])

  // Is this nav link the page we're on? (used to bold the current link)
  // Home must match exactly, since "/" is the start of every path. Other links match
  // their whole section, so /transit/hypo-maps still marks "Transit" (href /transit/fanning).
  const isActiveLink = (href: string) => {
    if (href === "/") return pathname === "/"
    const section = "/" + href.split("/")[1] // "/transit/fanning" → "/transit"
    return pathname.startsWith(section)
  }

  // Which segment is lit: the NAV_LINKS entry for the section you're in, or none
  // (null) on pages outside them, such as a project page. Glisse hides the thumb then.
  const activeNav = NAV_LINKS.find((link) => isActiveLink(link.href))?.value ?? null

  // ── The highlight fades out (and back in) between pages ──
  // Each page renders its own header, so opening a case study from Home swaps in
  // a new header with no tab selected, and the highlight used to vanish in one
  // frame. Instead, a header that opens right after a tab page (or right before
  // one) starts on the previous page's selection and switches a moment later,
  // which gives Glisse a change to animate:
  //   Home → case study: starts on "home", then null   → the highlight fades out
  //   case study → Home: starts on null, then "home"   → it fades back in
  // Tab to tab (Home → Experiments) starts on the new tab, as before: the old
  // header has already slid its highlight there.
  const [startNav] = useState<string | null>(() => {
    const previous = lastShownNav
    const isLeavingOrEntering = previous !== undefined && (previous === null) !== (activeNav === null)
    return isLeavingOrEntering ? previous : activeNav
  })
  // What the segmented controls show (instead of activeNav directly)
  const [shownNav, setShownNav] = useState<string | null>(startNav)
  // True from mount until the fade has finished; see navStyle below
  const [isSwitching, setIsSwitching] = useState(startNav !== activeNav)

  useEffect(() => {
    lastShownNav = activeNav
    if (shownNav === activeNav) return
    // Two animation frames: the first lets the browser paint the starting state,
    // the second makes the change. Changing it straight away would land in the
    // same frame as the first paint, leaving nothing to animate from.
    // 📖 Learn: requestAnimationFrame
    let secondFrame = 0
    let doneTimer = 0
    const firstFrame = requestAnimationFrame(() => {
      secondFrame = requestAnimationFrame(() => {
        setShownNav(activeNav)
        // A little longer than the 220ms fade in globals.css
        doneTimer = window.setTimeout(() => setIsSwitching(false), 300)
      })
    })
    return () => {
      cancelAnimationFrame(firstFrame)
      cancelAnimationFrame(secondFrame)
      clearTimeout(doneTimer)
    }
  }, [activeNav])

  // While it switches, tell the CSS which tab the highlight sits on (0 = Home),
  // so it shrinks around that tab and not around the first one (globals.css,
  // "Nav highlight"). Left unset the rest of the time, so the thumb keeps
  // Glisse's own transform-origin when you press and drag it.
  // 📖 Learn: CSS custom properties set from inline styles
  const switchingTab = shownNav ?? activeNav ?? startNav
  const navStyle = isSwitching
    ? ({ "--nav-thumb-index": Math.max(0, NAV_LINKS.findIndex((link) => link.value === switchingTab)) } as CSSProperties)
    : undefined

  // Return nothing if inside the project split-pane iframe
  if (isPanel) return null

  // ── Mobile bottom bar ──
  // Three pieces of glass in one row, pinned to the bottom of the screen: the
  // wordmark (folds to "RL" while you scroll down), the segmented nav, and a "…"
  // menu holding the social links and settings.
  // This is a plain function that returns JSX, called as {renderMobileBar()}, not
  // a component used as <MobileBar />. A component defined inside AnimatedHeader is
  // a brand-new component on every render, so React would throw the whole bar away
  // and rebuild it whenever any state here changes (every scroll-direction flip).
  // The fold animation and Glisse's segmented control both need the same elements
  // to stay on screen to animate.
  // 📖 Learn: why not to define components inside other components
  const renderMobileBar = () => {
    // Glisse's menu rows are buttons with an onSelect, not links, so links open from code
    const openInNewTab = (url: string) => window.open(url, "_blank", "noopener,noreferrer")

    // Extra links a page passes in (e.g. a project's Website). yrhacks passes an
    // empty href, which would open a blank tab, so empty ones are skipped.
    const pageLinks: MenuEntry[] = rightLinks
      .filter((link) => link.href !== "")
      .map((link) => ({
        label: link.text,
        icon: <ExternalLink />,
        onSelect: () => {
          if (link.external) openInNewTab(link.href)
          else router.push(link.href)
        },
      }))

    const menuItems: MenuEntry[] = [
      ...pageLinks,
      ...(pageLinks.length > 0 ? ["separator" as const] : []),
      {
        label: "Ask Richard",
        icon: <MessageCircle />,
        onSelect: () => { setIsChatOpen(true); trackEvent("💬 Chat opened", { location: "mobile pill" }) },
      },
      "separator",
      ...SOCIAL_LINKS.map((link) => ({
        label: link.label,
        icon: <link.Icon />,
        onSelect: () => {
          trackSocialClick(link, "mobile pill")
          if (link.newTab) openInNewTab(link.href)
          else window.location.href = link.href // mailto: opens the mail app
        },
      })),
      "separator",
      {
        label: theme === "dark" ? "Light mode" : "Dark mode",
        icon: theme === "dark" ? <Sun /> : <Moon />,
        onSelect: () => { setTheme(theme === "dark" ? "light" : "dark"); trackEvent("🌓 Theme toggled", { from: theme ?? "dark", location: "mobile pill" }) },
      },
      {
        label: "High contrast",
        icon: <Contrast />,
        onSelect: () => { toggleHighContrast(); trackEvent("◑ High contrast toggled", { location: "mobile pill" }) },
      },
      // Only where the glow can work (an HDR iPhone or iPad in Safari 26.2+, for now).
      // Named for what tapping does, like "Light mode" above.
      ...(hdrCapable
        ? [{
            label: hdrOn ? "Turn HDR off" : "Turn HDR on",
            icon: <Sparkles />,
            onSelect: () => { setHdrPreference(!hdrOn); trackEvent("✨ HDR toggled", { to: hdrOn ? "off" : "on", location: "mobile pill" }) },
          }]
        : []),
      // Sound toggle — hidden for now, like the desktop sound panel button. Un-comment to re-enable.
      // { label: soundEnabled ? "Mute sounds" : "Unmute sounds", icon: soundEnabled ? <VolumeX /> : <Volume2 />, onSelect: toggleSound },
    ]

    return (
      // data-compact switches the fold on (globals.css, .mobile-bar[data-compact])
      <div ref={mobileBarRef} className="mobile-bar max-w-xl mx-auto" data-compact={isCompact ? "" : undefined}>
        {/* interactive: the glass lights up and swells under your finger, like an iOS control */}
        <Glass interactive className="glass-control" style={{ borderRadius: 20 }}>
          {/* Reads "Richard Li" to screen readers either way: the folded letters stay in the page */}
          <Link href="/" className="nav-logo mobile-wordmark-link">
            R<span className="fold wordmark-fold">{"ichard "}</span>L<span className="fold wordmark-fold">i</span>
          </Link>
        </Glass>

        <nav aria-label="Site">
          <NavSegmentedControl
            className="nav-segmented-mobile"
            size="lg"
            // mobileLabel where there is one ("Exp…" ↔ "Experiments"), else the usual label
            items={NAV_LINKS.map((link) => ({ value: link.value, href: link.href, label: link.mobileLabel ?? link.label }))}
            value={shownNav}
            style={navStyle}
            link={Link}
            // Glisse labels the control a radiogroup. These are links inside a <nav>,
            // so clear that role: props given here are applied after Glisse's own.
            role={undefined}
          />
        </nav>

        {/* align="end": the menu grows from the button's right edge. It opens upward
            by itself when there's no room below, as here at the bottom of the screen. */}
        <Menu aria-label="Links and settings" align="end" items={menuItems} />
      </div>
    )
  }

  return (
    <>
      {/* Hidden audio element — src swapped at runtime for the nav click sound.
          preload="none" so the browser does NOT initialize the audio output route on load
          (that route activation is what makes macOS take over connected AirPods). The file
          is fetched lazily on the first .play() call during navigation instead. */}
      <audio ref={audioRef} src="/sounds/windows-navigation-start.mp3" preload="none" style={{ display: "none" }} />

      {/* ── Mobile: fixed bottom pill ── */}
      {/* h-5 spacer pushes page content up so it isn't hidden behind the fixed pill */}
      {isMobile && (
        <div className="h-5">
          <div
            ref={pillNavRef}
            className="fixed left-0 right-0 p-4 z-[70]"
            style={{
              // With the chat open, sit just above the sheet: its 50vh plus the gap under it
              bottom: isChatOpen ? `calc(50vh + ${SHEET_INSET}px)` : 0,
              transition: "bottom 0.32s cubic-bezier(0.32, 0.72, 0, 1)",
            }}
          >
            {renderMobileBar()}
          </div>
        </div>
      )}

      {/* ── Chat window: bottom sheet on mobile, draggable window on desktop ── */}
      {isChatOpen && isMobile && (
        // Mobile: a bottom sheet that slides up over the bottom half of the screen.
        // z-index 62 keeps it above page content but below the pill nav (z-index 70).
        // It floats like an iOS 26 sheet: SHEET_INSET in from the sides and bottom,
        // rounded all the way round. 36px corners follow the curve of the phone's
        // screen (about 44px on iPhones, minus the 8px gap), as iOS's concentric
        // corners do.
        // variant="regular" is Glisse's version of Apple's regular glass: translucent,
        // frosted (16px) so text on it stays readable over anything. It used to be
        // painted over with the site's 85%-opaque --glass-bg, which made it a solid card.
        // No inline backdropFilter or background shorthand: Glisse draws its
        // refraction and lit rim in those, so overriding them would switch the glass off.
        <Glass
          ref={mobileSheetRef}
          variant="regular"
          className="spec-surface" // corner highlights (globals.css)
          data-agent-ignore // the agent never points at the chat itself (lib/agent-page-map.ts)
          style={{
            position: "fixed",
            bottom: SHEET_INSET, left: SHEET_INSET,
            width: `calc(100% - ${SHEET_INSET * 2}px)`,
            height: "50vh",
            zIndex: 62,
            display: "flex", flexDirection: "column",
            borderRadius: 36,
            boxShadow: "0 8px 40px rgba(0,0,0,0.25)",
            overflow: "hidden",
            // slideUpSheet (globals.css) starts the sheet this far below its resting
            // place, so it begins fully off screen
            "--sheet-inset": `${SHEET_INSET}px`,
            animation: "slideUpSheet 0.32s cubic-bezier(0.32, 0.72, 0, 1)",
          } as CSSProperties} // the cast lets a CSS variable sit among normal style keys
        >
          {/* Title bar — swipe down here to dismiss the sheet.
              Touch handlers update the sheet + pill transforms directly via refs (no setState)
              so we get 60fps drag without React re-renders on every touchmove.
              📖 Learn: cubic-bezier spring — https://cubic-bezier.com/#.34,1.56,.64,1 */}
          <div
            onTouchStart={(e) => {
              sheetDragStartY.current = e.touches[0].clientY
              sheetDragStartTime.current = Date.now()
              // Disable CSS transitions while finger is down so the sheet follows instantly
              if (mobileSheetRef.current) mobileSheetRef.current.style.transition = "none"
              if (pillNavRef.current) pillNavRef.current.style.transition = "none"
            }}
            onTouchMove={(e) => {
              const dy = e.touches[0].clientY - sheetDragStartY.current
              // Only allow dragging downward (dy > 0); ignore upward swipes
              if (dy > 0) {
                if (mobileSheetRef.current) mobileSheetRef.current.style.transform = `translateY(${dy}px)`
                if (pillNavRef.current) pillNavRef.current.style.transform = `translateY(${dy}px)`
              }
            }}
            onTouchEnd={(e) => {
              const dy = e.changedTouches[0].clientY - sheetDragStartY.current
              const velocity = dy / (Date.now() - sheetDragStartTime.current) // px/ms
              const dismiss = "cubic-bezier(0.32, 0.72, 0, 1)"
              // Spring overshoot (for the sheet): goes slightly past translateY(0) then settles.
              // This overshoots upward which is fine on a bottom-pinned sheet.
              const sheetSpring = "cubic-bezier(0.34, 1.56, 0.64, 1)"
              // Plain deceleration (for the pill nav): no overshoot.
              // The spring curve would make the pill briefly shoot above its rest position and
              // then fall back down, which reads as a confusing "up then down" jitter in mid-screen.
              // 📖 Learn: iOS deceleration curve — cubic-bezier(0.25, 0.46, 0.45, 0.94)
              const pillEase = "cubic-bezier(0.25, 0.46, 0.45, 0.94)"
              if (dy > 80 || velocity > 0.4) {
                // Animate out, then actually close
                if (mobileSheetRef.current) {
                  mobileSheetRef.current.style.transition = `transform 0.28s ${dismiss}`
                  mobileSheetRef.current.style.transform = `translateY(calc(100% + ${SHEET_INSET}px))`
                }
                if (pillNavRef.current) {
                  pillNavRef.current.style.transition = `transform 0.28s ${dismiss}`
                  pillNavRef.current.style.transform = "translateY(100%)"
                }
                setTimeout(() => {
                  setIsChatOpen(false)
                  // Reset transforms so the elements are clean when next opened
                  if (mobileSheetRef.current) { mobileSheetRef.current.style.transform = ""; mobileSheetRef.current.style.transition = "" }
                  if (pillNavRef.current) { pillNavRef.current.style.transform = ""; pillNavRef.current.style.transition = "" }
                }, 280)
              } else {
                // Sheet snaps back with spring (upward overshoot looks natural on a bottom sheet)
                if (mobileSheetRef.current) {
                  mobileSheetRef.current.style.transition = `transform 0.4s ${sheetSpring}`
                  mobileSheetRef.current.style.transform = "translateY(0)"
                }
                // Pill snaps back with plain ease-out — no overshoot so it doesn't jitter
                if (pillNavRef.current) {
                  pillNavRef.current.style.transition = `transform 0.35s ${pillEase}`
                  pillNavRef.current.style.transform = "translateY(0)"
                }
              }
            }}
            style={{
              display: "flex", alignItems: "center", justifyContent: "space-between",
              padding: "12px 16px",
              borderBottom: "1px solid var(--border-2)",
              flexShrink: 0,
              cursor: "grab",
              touchAction: "none", // prevents the browser's own scroll-on-drag from competing
            }}
          >
            <div style={{ display: "flex", flexDirection: "column", gap: 1 }}>
              <span style={{ fontFamily: "var(--font-ui)", fontSize: 13, color: "var(--text)", letterSpacing: "0.03em" }}>Richard</span>
              <span style={{ fontFamily: "var(--font-ui)", fontSize: 11, color: "var(--text-4)", letterSpacing: "0.04em" }}>Powered by Claude Haiku</span>
            </div>
            {/* A Glisse glass button: icon only, so it's a 40px circle (like an iOS sheet's X) */}
            <Button icon={<X className="w-4 h-4" />} onClick={() => setIsChatOpen(false)} aria-label="Close chat" />
          </div>
          <div style={{ flex: 1, overflow: "hidden", padding: "16px 18px", minHeight: 0 }}>
            <ChatBox fullHeight />
          </div>
        </Glass>
      )}

      {isChatOpen && !isMobile && (
        // Desktop: draggable + resizable floating window (unchanged behaviour)
        // A Glisse <Glass> window in the same regular glass as the mobile sheet above.
        <Glass
          variant="regular"
          data-agent-ignore // the agent never points at the chat itself (lib/agent-page-map.ts)
          className="squircle spec-surface"
          style={{
            position: "fixed",
            left: chatPos.x,
            top: chatPos.y,
            zIndex: 61,
            width: chatSize.w,
            height: chatSize.h,
            display: "flex", flexDirection: "column",
            boxShadow: "0 24px 60px rgba(0,0,0,0.4)",
            overflow: "hidden",
            // Disable text selection while dragging/resizing to avoid accidental highlights
            userSelect: isDraggingChat || isResizingChat ? "none" : "auto",
          } as CSSProperties}
        >
          {/* Title bar — mousedown here starts a drag */}
          <div
            onMouseDown={e => {
              setChatDragOffset({ x: e.clientX - chatPos.x, y: e.clientY - chatPos.y })
              setIsDraggingChat(true)
            }}
            style={{
              display: "flex", alignItems: "center", justifyContent: "space-between",
              padding: "12px 16px",
              borderBottom: "1px solid var(--border-2)",
              cursor: isDraggingChat ? "grabbing" : "grab",
              flexShrink: 0,
              userSelect: "none",
            }}
          >
            <div style={{ display: "flex", flexDirection: "column", gap: 1 }}>
              <span style={{ fontFamily: "var(--font-ui)", fontSize: 14, color: "var(--text)"}}>Richard</span>
              {/* <span style={{ fontFamily: "var(--font-ui)", fontSize: 10, color: "var(--text-4)", letterSpacing: "0.04em" }}>Powered by Claude Haiku</span>8*/}
            </div>
            {/* stopPropagation prevents the close button click from also starting a drag */}
            <Button
              icon={<X className="w-4 h-4" />}
              onMouseDown={e => e.stopPropagation()}
              onClick={() => setIsChatOpen(false)}
              aria-label="Close chat"
            />
          </div>
          {/* Chat body — flex: 1 so it fills remaining height; minHeight: 0 prevents flex overflow */}
          <div style={{ flex: 1, overflow: "hidden", padding: "16px 18px", minHeight: 0 }}>
            <ChatBox fullHeight />
          </div>
          {/* SE corner resize handle — mousedown here starts a resize */}
          <div
            onMouseDown={e => {
              e.stopPropagation()
              setResizeStart({ x: e.clientX, y: e.clientY, w: chatSize.w, h: chatSize.h })
              setIsResizingChat(true)
            }}
            style={{
              position: "absolute", bottom: 0, right: 0,
              width: 18, height: 18,
              cursor: "se-resize",
              background: "linear-gradient(-45deg, var(--text-5) 30%, transparent 30%)",
              borderBottomRightRadius: 20,
            }}
          />
        </Glass>
      )}

      {/* ── Desktop: sticky top header ── */}
      {/* Not shown on mobile — renderMobileBar() handles mobile instead */}
      {!isMobile && (
        <header
          className="sticky top-0 z-50"
          style={{
            height: "64px",
            display: "flex",
            alignItems: "center",
            // No bottom border: the glass pills separate the header from the page on their own
          }}
        >
          {/* Three columns, after wallwave's top bar: wordmark left, nav centred on the
              window, controls right (globals.css, .desktop-bar) */}
          <div className="desktop-bar">
            {/* ── Left: wordmark ── */}
            {/* Always glass, even at the top of the page, to match the nav and controls
                beside it. High contrast is handled by the html.hc rules in globals.css. */}
            <Glass className="glass-control" style={{ borderRadius: 20 }}>
              {/* The Link fills the pill (not just the text), so the iPad pointer's
                  platter takes the pill's shape and the whole pill is clickable */}
              <Link href="/" style={{
                textDecoration: "none",
                display: "flex",
                alignItems: "center",
                gap: "10px",
                padding: "8px 12px",
                borderRadius: "20px",
              }}>
                {/* hdr-text + data-glow="hover": on HDR screens in dark mode the name lights up
                    while hovered, instead of fading (globals.css, "Glowing words") */}
                <span className="nav-logo hdr-text" data-text="Richard Li" data-glow="hover">Richard Li</span>
              </Link>
              <span className="hdr-light" aria-hidden="true" /> {/* brighter-than-white light on HDR screens (globals.css) */}
            </Glass>

            {/* ── Centre: the nav, as an iOS segmented control ── */}
            {/* <nav>: marks these as the site navigation for screen readers and AI agents */}
            <nav aria-label="Site">
              <NavSegmentedControl
                className="nav-segmented"
                size="lg"
                items={NAV_LINKS}
                value={shownNav}
                style={navStyle}
                link={Link}
                // Glisse labels the control a radiogroup. These are links inside a <nav>,
                // so clear that role: props given here are applied after Glisse's own.
                role={undefined}
              />
            </nav>

            {/* ── Right: social links + settings, on their own piece of glass ── */}
            <Glass className="glass-control" style={{ borderRadius: 20 }}>
              <ul className="controls-bubble">
                {SOCIAL_LINKS.map((link) => (
                  <li key={link.platform}>
                    <Tip label={link.label}>
                      <a
                        onClick={() => trackSocialClick(link, "desktop nav")}
                        href={link.href}
                        target={link.newTab ? "_blank" : undefined}
                        rel={link.newTab ? "noopener noreferrer" : undefined}
                        className="nav-item"
                        style={{ padding: "4px 8px" }}
                        aria-label={link.label}
                      >
                        <link.Icon className={link.iconClass} />
                      </a>
                    </Tip>
                  </li>
                ))}
                {/* A hairline between the links out and the settings */}
                <li aria-hidden="true" className="controls-divider" />
                {/* Theme-dependent buttons only render after mount */}
                {mounted && (
                  <>
                    <li>
                      <Tip label={theme === "dark" ? "Light mode" : "Dark mode"}>
                        <button onClick={() => { handleThemeToggle(); trackEvent("🌓 Theme toggled", { from: theme ?? "dark", location: "desktop nav" }) }} className="nav-item" style={{ padding: "4px 6px" }} aria-label="Toggle theme">
                          <span style={{ display: "inline-block", animation: themeBounce ? "iconBounce 0.4s cubic-bezier(0.34,1.56,0.64,1)" : "none" }}>
                            {theme === "dark" ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
                          </span>
                        </button>
                      </Tip>
                    </li>
                    <li>
                      <Tip label="High contrast">
                        <button onClick={() => { toggleHighContrast(); trackEvent("◑ High contrast toggled", { location: "desktop nav" }) }} className="nav-item" style={{ padding: "4px 6px" }} aria-label="Toggle high contrast">
                          <Contrast className="w-4 h-4" />
                        </button>
                      </Tip>
                    </li>
                    <li>
                      <Tip label="Ask Richard">
                        <button onClick={() => { isChatOpen ? setIsChatOpen(false) : setIsChatOpen(true); trackEvent("💬 Chat opened", { location: "desktop nav" }) }} className="nav-item" style={{ padding: "4px 6px" }} aria-label="Open chat">
                          <MessageCircle className="w-4 h-4" />
                        </button>
                      </Tip>
                    </li>
                  {/* Sound panel button — hidden for now
                  <li style={{ position: "relative" }}>
                    <Tip label={soundEnabled ? "Sounds" : "Sounds (muted)"}>
                      <button
                        onClick={() => setShowSoundPanel(v => !v)}
                        className="nav-item"
                        style={{ padding: "4px 6px", color: soundEnabled ? "var(--text-2)" : "var(--text-4)" }}
                        aria-label="Sound settings"
                      >
                        {soundEnabled ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4" />}
                      </button>
                    </Tip>
                    {showSoundPanel && (
                      <SoundPanel
                        soundEnabled={soundEnabled}
                        onToggle={toggleSound}
                        onClose={() => setShowSoundPanel(false)}
                      />
                    )}
                  </li>
                  */}
                </>
              )}
              </ul>
              {/* fill-only: this glass holds several buttons, so its rim doesn't light up for one of them */}
              <span className="hdr-light" data-fill-only="" aria-hidden="true" />
            </Glass>
          </div>
        </header>
      )}
    </>
  )
}
