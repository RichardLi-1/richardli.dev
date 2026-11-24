"use client"
import { useState, useEffect, useRef } from "react"
import type { CSSProperties } from "react"
import Link from "next/link"
// Glisse: Apple-style "Liquid Glass" components (https://glisse.kelvinzhang.ca).
// <Glass> is a plain <div> that refracts what's behind it; <Button> is a glass button.
// Experimental: everything glass on this branch comes from here.
import { Button, Glass } from "glisse"
import { usePathname } from "next/navigation"
import { ArrowLeft, Home, X, Sun, Moon, Linkedin, Github, Mail, Contrast, MessageCircle, Volume2, VolumeX, Play } from "lucide-react"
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
        fontFamily: "'Toronto Subway', sans-serif", letterSpacing: "0.04em",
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
        <span style={{ fontFamily: "'Toronto Subway', sans-serif", fontSize: 11, color: "var(--text-3)", letterSpacing: "0.06em", textTransform: "uppercase" }}>Sounds</span>
        <button
          onClick={onToggle}
          style={{
            display: "inline-flex", alignItems: "center", gap: 4,
            padding: "3px 8px", borderRadius: 8,
            background: soundEnabled ? "var(--surface-hover)" : "var(--surface)",
            border: "1px solid var(--border-2)",
            color: soundEnabled ? "var(--text)" : "var(--text-4)",
            fontSize: 11, fontFamily: "'Toronto Subway', sans-serif",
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
            fontFamily: "'Toronto Subway', sans-serif", letterSpacing: "0.02em",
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

interface NavItem {
  href: string
  label: string
  external?: boolean
  active?: boolean
}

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

  // Tracks whether the user has scrolled past 10px — triggers the glass pill style on desktop
  const [isScrolled, setIsScrolled] = useState(false)
  // True when viewport width < 768px — switches between desktop sticky header and mobile bottom pill
  const [isMobile, setIsMobile] = useState(false)
  // Prevents the theme toggle from rendering on the server (avoids hydration mismatch with next-themes)
  // 📖 Learn: hydration mismatch — https://nextjs.org/docs/messages/react-hydration-error
  const [mounted, setMounted] = useState(false)
  // Briefly true after theme toggle to fire the bounce animation on the sun/moon icon
  const [themeBounce, setThemeBounce] = useState(false)

  // ── Chat window state ──
  const [isChatOpen, setIsChatOpen] = useState(false)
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

  // Keep isMobile in sync with window width; cleans up the listener on unmount
  useEffect(() => {
    const handleResize = () => setIsMobile(window.innerWidth < 768)
    handleResize()
    window.addEventListener("resize", handleResize)
    return () => window.removeEventListener("resize", handleResize)
  }, [])

  // Track scroll position to toggle the glass pill style on the desktop header
  useEffect(() => {
    const scrollShell = document.querySelector<HTMLElement>(".app-scroll-shell")
    const getScrollTop = () => (scrollShell ? scrollShell.scrollTop : window.scrollY)
    const handleScroll = () => setIsScrolled(getScrollTop() > 10)

    handleScroll()

    const scrollTarget: Window | HTMLElement = scrollShell ?? window
    scrollTarget.addEventListener("scroll", handleScroll, { passive: true })
    return () => scrollTarget.removeEventListener("scroll", handleScroll)
  }, [])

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

  // Builds the nav link list for the mobile pill.
  // Always Home + any extra links the page passed in via the `rightLinks` prop (e.g. live demo, source repo).
  const getNavItems = (): NavItem[] => {
    return [
      //{ href: "/", label: "Home" },
      //{ href: "/#projects", label: "Projects" },
      //{ href: "/experiments", label: "Experiments" }, // hidden on mobile so the pill fits; still in desktop nav
      { href: "/transit/fanning", label: "Transit" },
      //{ href: "/about", label: "About" },
      ...rightLinks.map(l => ({ href: l.href, label: l.text, external: l.external })),
    ]
  }

  const navItems = getNavItems()

  // Is this nav link the page we're on? (used to bold the current link)
  // Home must match exactly, since "/" is the start of every path. Other links match
  // their whole section, so /transit/hypo-maps still marks "Transit" (href /transit/fanning).
  const isActiveLink = (href: string) => {
    if (href === "/") return pathname === "/"
    const section = "/" + href.split("/")[1] // "/transit/fanning" → "/transit"
    return pathname.startsWith(section)
  }

  // Return nothing if inside the project split-pane iframe
  if (isPanel) return null

  // ── Mobile bottom pill ──
  // This is a fixed pill pinned to the bottom of the viewport on mobile.
  // It's a separate component defined inline so it can close over all the state above.
  // The pill itself is a Glisse <Glass>; header-pill stays for its text colours
  // and high-contrast rules (globals.css). Its old blur/border/shadow are gone:
  // the glass draws its own frost, edge and shadow.
  const PillNav = () => (
    <nav aria-label="Site" className="max-w-xl mx-auto">
     <Glass className="header-pill rounded-full h-[54px]">
      <div className="flex items-center justify-between gap-2 p-3">
        {/* Left side: "RL" logo on homepage, back arrow on detail pages, nothing otherwise */}
        {isHomepage ? (
          <Link href="/" style={{ fontFamily: "'Toronto Subway', 'Toronto Subway', sans-serif", fontSize: "14px", color: "var(--text)", textDecoration: "none" }}>
            RL
          </Link>
        ) : (
          <Link href={"/"} style={{ color: "var(--text-3)", display: "flex", alignItems: "center" }}>
            <ArrowLeft className="h-4 w-4" />
          </Link>
        )}

        {/* Right side: nav links + social icons + toggles */}
        <div className="flex items-center gap-2">
          {/* Nav links from getNavItems(), but drop LinkedIn/GitHub (hardcoded as icons below) and Contact */}
          {navItems.filter(item => !["linkedin", "github", "contact"].includes(item.label.toLowerCase())).map((item, i) => (
            <a
              key={i}
              href={item.href}
              target={item.external ? "_blank" : undefined}
              rel={item.external ? "noopener noreferrer" : undefined}
              className="nav-item"
              aria-current={isActiveLink(item.href) ? "page" : undefined}
              style={{ fontSize: "14px", padding: "4px 8px", fontWeight: isActiveLink(item.href) ? "bold" : undefined }}
            >
              {/* Render a home icon instead of the word "Home" to save space */}
              {item.label === "Home" ? <Home className="w-3 h-3" /> : item.label}
            </a>
          ))}
          {/* Social icons — always shown regardless of page */}
          <a onClick={() => { trackEvent("🔗 LinkedIn clicked", { location: "mobile pill" }); posthog.capture("social_link_clicked", { platform: "linkedin", location: "mobile pill" }) }} href="https://www.linkedin.com/in/richardli0/" target="_blank" rel="noopener noreferrer" className="nav-item" style={{ padding: "3px 4px" }} aria-label="LinkedIn"><Linkedin className="w-4 h-4" /></a>
          <a onClick={() => { trackEvent("🐙 GitHub clicked", { location: "mobile pill" }); posthog.capture("social_link_clicked", { platform: "github", location: "mobile pill" }) }} href="https://github.com/RichardLi-1" target="_blank" rel="noopener noreferrer" className="nav-item" style={{ padding: "3px 4px" }} aria-label="GitHub"><Github className="w-4 h-4" /></a>
          {/* Theme-dependent buttons only render after mount to avoid hydration mismatch */}
          {mounted && (
            <>
              <button
                onClick={() => { setTheme(theme === "dark" ? "light" : "dark"); trackEvent("🌓 Theme toggled", { from: theme ?? "dark", location: "mobile pill" }) }}
                className="nav-item"
                style={{ padding: "3px 4px" }}
                aria-label="Toggle theme"
              >
                {theme === "dark" ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
              </button>
              <button
                onClick={() => { toggleHighContrast(); trackEvent("◑ High contrast toggled", { location: "mobile pill" }) }}
                className="nav-item"
                style={{ padding: "3px 4px" }}
                aria-label="Toggle high contrast"
              >
                <Contrast className="w-4 h-4" />
              </button>
              <button
                onClick={() => { setIsChatOpen(true); trackEvent("💬 Chat opened", { location: "mobile pill" }) }}
                className="nav-item"
                style={{ padding: "3px 4px" }}
                aria-label="Open chat"
              >
                <MessageCircle className="w-4 h-4" />
              </button>
              {/* Sound panel button — hidden for now
              <div style={{ position: "relative" }}>
                <button
                  onClick={() => setShowSoundPanel(v => !v)}
                  className="nav-item"
                  style={{ padding: "4px 6px", color: soundEnabled ? "var(--text-2)" : "var(--text-4)" }}
                  aria-label="Sound settings"
                >
                  {soundEnabled ? <Volume2 className="w-3 h-3" /> : <VolumeX className="w-3 h-3" />}
                </button>
                {showSoundPanel && (
                  <SoundPanel
                    soundEnabled={soundEnabled}
                    onToggle={toggleSound}
                    onClose={() => setShowSoundPanel(false)}
                  />
                )}
              </div>
              */}
            </>
          )}
        </div>
      </div>
     </Glass>
    </nav>
  )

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
              bottom: isChatOpen ? "50vh" : 0,
              transition: "bottom 0.32s cubic-bezier(0.32, 0.72, 0, 1)",
            }}
          >
            <PillNav />
          </div>
        </div>
      )}

      {/* ── Chat window: bottom sheet on mobile, draggable window on desktop ── */}
      {isChatOpen && isMobile && (
        // Mobile: fixed bottom sheet, slides up to cover the bottom half of the screen.
        // z-index 62 keeps it above page content but below the pill nav (z-index 70).
        // borderRadius only on top corners — it's flush with the bottom edge.
        // A Glisse <Glass> sheet. It keeps the site's mostly-opaque --glass-bg so the
        // chat text stays readable, and sets the frost through --lg-blur (Glisse's
        // default is a clear 3px). No inline backdropFilter: Glisse puts its
        // refraction filter in that same property, so overriding it would switch the
        // glass off. backgroundColor, not background: the shorthand would also wipe
        // the lit rim Glisse draws as a background-image.
        <Glass
          ref={mobileSheetRef}
          data-agent-ignore // the agent never points at the chat itself (lib/agent-page-map.ts)
          style={{
            position: "fixed",
            bottom: 0, left: 0,
            width: "100%",
            height: "50vh",
            zIndex: 62,
            display: "flex", flexDirection: "column",
            backgroundColor: "var(--glass-bg)",
            "--lg-blur": "20px",
            borderRadius: "20px 20px 0 0",
            boxShadow: "0 -8px 40px rgba(0,0,0,0.35)",
            overflow: "hidden",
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
                  mobileSheetRef.current.style.transform = "translateY(100%)"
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
              <span style={{ fontFamily: "'Toronto Subway', sans-serif", fontSize: 13, color: "var(--text)", letterSpacing: "0.03em" }}>Richard</span>
              <span style={{ fontFamily: "'Toronto Subway', sans-serif", fontSize: 11, color: "var(--text-4)", letterSpacing: "0.04em" }}>Powered by Claude Haiku</span>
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
        // A Glisse <Glass> window, set up like the mobile sheet above (readable
        // --glass-bg fill, frost via --lg-blur, no inline backdropFilter/border).
        <Glass
          data-agent-ignore // the agent never points at the chat itself (lib/agent-page-map.ts)
          className="squircle"
          style={{
            position: "fixed",
            left: chatPos.x,
            top: chatPos.y,
            zIndex: 61,
            width: chatSize.w,
            height: chatSize.h,
            display: "flex", flexDirection: "column",
            backgroundColor: "var(--glass-bg)",
            "--lg-blur": "24px",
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
              <span style={{ fontFamily: "'Toronto Subway', sans-serif", fontSize: 14, color: "var(--text)"}}>Richard</span>
              {/* <span style={{ fontFamily: "'Toronto Subway', sans-serif", fontSize: 10, color: "var(--text-4)", letterSpacing: "0.04em" }}>Powered by Claude Haiku</span>8*/}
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
      {/* Not shown on mobile — PillNav handles mobile instead */}
      {!isMobile && (
        <header
          className="sticky top-0 z-50"
          style={{
            height: "64px",
            display: "flex",
            alignItems: "center",
            // Hide the bottom border once scrolled — the glass pill provides enough visual separation
            borderBottom: isScrolled ? "0px" : "1px solid var(--border-2)",
          }}
        >
          <div style={{ flex: 1, display: "flex", alignItems: "center", justifyContent: "space-between", height: "100%", padding: "0 32px" }}>
            {/* ── Left pill: wordmark ── */}
            {/* A Glisse <Glass> pill that only shows its glass once you scroll:
                data-resting hides it at the top of the page (globals.css). The
                <Glass> stays mounted either way, so nothing inside re-renders from
                scratch when you cross the scroll threshold. High contrast is handled
                by the html.hc rules in globals.css. */}
            <Glass data-resting={isScrolled ? undefined : ""} style={{ borderRadius: 20 }}>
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
                <span className="nav-logo">Richard Li</span>
              </Link>
            </Glass>

            {/* ── Right pill: nav links + icon buttons + toggles ── */}
            {/* Desktop nav is hardcoded (Home, Work, Transit) — it doesn't use getNavItems() */}
            {/* <nav>: marks these as the site navigation for screen readers and AI agents */}
            <nav aria-label="Site">
            {/* Same scroll-in Glisse glass as the wordmark pill */}
            <Glass data-resting={isScrolled ? undefined : ""} style={{ borderRadius: 20 }}>
            <ul style={{
              display: "flex",
              alignItems: "center",
              gap: "4px",
              listStyle: "none",
              margin: 0,
              padding: "8px 12px",
            }}>
              {[
                { href: "/", label: "Home" },
                // { href: "/#projects", label: "Projects" },
                { href: "/experiments", label: "Experiments" },
                { href: "/transit/fanning", label: "Transit" },
                // { href: "/about", label: "About" },
              ].map((item, i) => (
                <li key={i}>
                  {/* aria-current tells screen readers this link is the page you're on */}
                  <a
                    href={item.href}
                    className="nav-item"
                    aria-current={isActiveLink(item.href) ? "page" : undefined}
                    style={{ fontWeight: isActiveLink(item.href) ? "bold" : undefined }}
                  >
                    {item.label}
                  </a>
                </li>
              ))}
              <li style={{ display: "flex", alignItems: "center", gap: "2px" }}>
                <Tip label="Email"><a onClick={() => { trackEvent("✉️ Email clicked", { location: "desktop nav" }); posthog.capture("social_link_clicked", { platform: "email", location: "desktop nav" }) }} href="mailto:r575li@uwaterloo.ca?subject=Greetings!&body=Hi%20Richard%2C%0A%0A%0A%5BYour%20Name%5D" className="nav-item" style={{ padding: "4px 8px" }} aria-label="Email"><Mail className="w-4 h-4" /></a></Tip>
                <Tip label="GitHub"><a onClick={() => { trackEvent("🐙 GitHub clicked", { location: "desktop nav" }); posthog.capture("social_link_clicked", { platform: "github", location: "desktop nav" }) }} href="https://github.com/RichardLi-1" target="_blank" rel="noopener noreferrer" className="nav-item" style={{ padding: "4px 8px" }} aria-label="GitHub"><Github className="w-4 h-4" /></a></Tip>
                <Tip label="LinkedIn"><a onClick={() => { trackEvent("🔗 LinkedIn clicked", { location: "desktop nav" }); posthog.capture("social_link_clicked", { platform: "linkedin", location: "desktop nav" }) }} href="https://www.linkedin.com/in/richardli0/" target="_blank" rel="noopener noreferrer" className="nav-item" style={{ padding: "4px 8px" }} aria-label="LinkedIn"><Linkedin className="w-4 h-4" /></a></Tip>
              </li>
              {/* Theme-dependent buttons only render after mount */}
              {mounted && (
                <>
                  <li>
                    <Tip label={theme === "dark" ? "Light mode" : "Dark mode"}>
                {/* w-3.5, not w-4: this solid logo fills its whole box, while lucide's outlines have padding built in, so 14px looks the same size as its neighbours */}
                <Tip label="X"><a onClick={() => { trackEvent("𝕏 X clicked", { location: "desktop nav" }); posthog.capture("social_link_clicked", { platform: "x", location: "desktop nav" }) }} href="https://x.com/transitfanner" target="_blank" rel="noopener noreferrer" className="nav-item" style={{ padding: "4px 8px" }} aria-label="X"><XLogo className="w-3.5 h-3.5" /></a></Tip>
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
            </Glass>
            </nav>
          </div>
        </header>
      )}
    </>
  )
}
