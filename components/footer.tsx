"use client"
import type React from "react"
import { useState, useEffect } from "react"
import { Github, Linkedin } from "lucide-react"
import { Glass } from "glisse"
import { Changelog, entries } from "@/components/changelog"
import { XLogo } from "@/components/animated-header"
import { trackEvent } from "@/lib/track"

const base: React.CSSProperties = { fontFamily: "var(--font-ui)", color: "var(--text-3)" }

const EMAIL = "r575li@uwaterloo.ca"

const ORB_SIZE = 40 // px, same height as the header's glass pills

// One "orb": its own piece of glass, in the header's glass (.glass-control) and at the
// header's size (40px tall, 20px corners), so a 40px-wide icon comes out as a circle.
// A <Glass> around the link, not Glisse's <Button>: Button can only be a <button>, and
// these need to stay real links (cmd-click, copy link, search engines).
// `interactive` makes it light up and swell when pressed, like the mobile header's name.
function Orb({ children }: { children: React.ReactNode }) {
  return (
    <Glass interactive className="glass-control shrink-0" style={{ borderRadius: ORB_SIZE / 2 }}>
      {children}
      <span className="hdr-light" aria-hidden="true" /> {/* brighter-than-white light on HDR screens (globals.css) */}
    </Glass>
  )
}

// Shared icon-link styling — mirrors the header's social buttons so footer feels of-a-piece.
// Hover lightens to --text (full opacity) for a subtle "press" effect on cold links.
function SocialIcon({
  href, label, external, onClick, children,
}: { href: string; label: string; external?: boolean; onClick?: () => void; children: React.ReactNode }) {
  return (
    <Orb>
      <a
        href={href}
        target={external ? "_blank" : undefined}
        rel={external ? "noopener noreferrer" : undefined}
        onClick={onClick}
        aria-label={label}
        style={{
          display: "inline-flex", alignItems: "center", justifyContent: "center",
          // Fills the orb, so the whole circle is clickable
          width: ORB_SIZE, height: ORB_SIZE, borderRadius: ORB_SIZE / 2,
          color: "var(--text-3)", transition: "color 0.15s",
        }}
        // Hover background comes from the iPad cursor's platter (components/ipad-cursor.tsx)
        onMouseEnter={e => { e.currentTarget.style.color = "var(--text)" }}
        onMouseLeave={e => { e.currentTarget.style.color = "var(--text-3)" }}
      >
        {children}
      </a>
    </Orb>
  )
}

export function Footer() {
  const [isPanel, setIsPanel] = useState(false)
  const [showChangelog, setShowChangelog] = useState(false)
  // True for 2s after the email is copied, so the button reads "Copied!"
  const [emailCopied, setEmailCopied] = useState(false)

  const copyEmail = async () => {
    trackEvent("✉️ Email clicked", { location: "footer" })
    try {
      // 📖 Learn: Clipboard API (navigator.clipboard), only works on https or localhost
      await navigator.clipboard.writeText(EMAIL)
      setEmailCopied(true)
      setTimeout(() => setEmailCopied(false), 2000) // flip back to the address after 2s
    } catch {
      // Clipboard blocked (permissions, old browser): open the mail app instead so the click still does something
      window.location.href = `mailto:${EMAIL}`
    }
  }

  // Hide the footer when rendered inside a split-pane project iframe (?panel=1) —
  // it looks wrong at the bottom of a narrow side panel.
  // Reads window.location in a useEffect to avoid SSR issues.
  useEffect(() => { if (window.location.search.includes("panel=1")) setIsPanel(true) }, [])
  if (isPanel) return null
  return (
    <>
      <footer className="w-full border-t px-[var(--page-gutter)] md:px-10 py-6 md:py-8" style={{ borderColor: "var(--border-2)", background: "var(--bg)" }}>
        {/* Top row: wordmark on left, socials on right (icons sit higher than the credits line) */}
        <div className="flex flex-col md:flex-row md:items-start md:justify-between gap-6 md:gap-8">
          <div className="flex flex-col gap-2 max-w-2xl">
            {/* Copyright wordmark — uppercase + tracked to match the rest of the brand styling.
                Year derives from `new Date().getFullYear()` so it self-updates each Jan 1.
                📖 Learn: this runs at both SSR and hydration; safe except for the few-hour
                window around midnight Dec 31 when server (UTC) and client (local TZ) might
                disagree on the year. Acceptable trade-off for a portfolio site. */}
            <span style={{ ...base, fontSize: "14px", color: "var(--text-2)", letterSpacing: "0.08em" }}>
              © RICHARD LI {new Date().getFullYear()}
            </span>
            <span style={{ ...base, fontSize: "14px", lineHeight: 1.4 }}>
              Inspired by iOS, iPadOS, and the Toronto Subway. Set in SFCamera and Toronto Subway.
            </span>
          </div>
        </div>

        {/* Bottom row: social icons on the left, version pill on the right.
            Removed the hairline divider above this row for a less boxy look —
            the social icons now provide the visual anchor on the bottom-left. */}
        {/* flex-wrap: on phones the orbs fill most of the row, so the version label drops
            to its own line instead of being squeezed or pushed off screen.
            📖 Learn: CSS flex-wrap */}
        <div className="mt-8 flex flex-wrap items-center justify-between gap-4">
          {/* Social icons — same handles/tracking as the desktop nav at animated-header.tsx:653-655 */}
          <div className="flex items-center gap-2 shrink-0">
            {/* Email shows as text and copies on click (instead of a mailto icon) */}
            <Orb>
              <button
                onClick={copyEmail}
                aria-live="polite" // screen readers announce the switch to "Copied!"
                style={{
                  ...base, fontSize: "14px",
                  background: "none", border: "none", cursor: "pointer", padding: "0 16px",
                  height: ORB_SIZE, borderRadius: ORB_SIZE / 2,
                  display: "inline-grid", alignItems: "center", transition: "color 0.15s",
                }}
                onMouseEnter={e => (e.currentTarget.style.color = "var(--text)")}
                onMouseLeave={e => (e.currentTarget.style.color = "var(--text-3)")}
              >
                {/* Both labels share one grid cell. The hidden one still takes up space, so the
                    button stays as wide as the email and the icons beside it don't jump.
                    📖 Learn: CSS grid stacking with grid-area: 1 / 1 */}
                <span style={{ gridArea: "1 / 1", visibility: emailCopied ? "hidden" : "visible" }}>{EMAIL}</span>
                <span style={{ gridArea: "1 / 1", visibility: emailCopied ? "visible" : "hidden" }}>Copied!</span>
              </button>
            </Orb>
            <SocialIcon
              href="https://github.com/RichardLi-1"
              label="GitHub"
              external
              onClick={() => trackEvent("🐙 GitHub clicked", { location: "footer" })}
            >
              <Github className="w-4 h-4" />
            </SocialIcon>
            <SocialIcon
              href="https://www.linkedin.com/in/richardli0/"
              label="LinkedIn"
              external
              onClick={() => trackEvent("🔗 LinkedIn clicked", { location: "footer" })}
            >
              <Linkedin className="w-4 h-4" />
            </SocialIcon>
            {/* Desktop only. The wrapper does the hiding because SocialIcon sets display as an
                inline style, which would beat a `hidden` class put on the link itself.
                📖 Learn: CSS specificity (inline styles vs classes) */}
            <span className="hidden md:inline-flex">
              <SocialIcon
                href="https://x.com/transitfanner"
                label="X"
                external
                onClick={() => trackEvent("𝕏 X clicked", { location: "footer" })}
              >
                <XLogo className="w-3.5 h-3.5" />
              </SocialIcon>
            </span>
          </div>

          <div className="flex items-center gap-2">
            <div className="size-2 rounded-full bg-green-400 animate-pulse-custom" />
            {/* Show the latest changelog date as the clickable version label.
                `entries[0]` is always the most recent entry. */}
            <button
              onClick={() => setShowChangelog(true)}
              style={{
                ...base, fontSize: "14px",
                background: "none", border: "none", cursor: "pointer", padding: 0,
                // Longhand so the line can be dimmer and thinner than the text it sits under
                textDecorationLine: "underline",
                textDecorationColor: "var(--text-5)",
                textDecorationThickness: "1px",
                textUnderlineOffset: 3,
                transition: "color 0.15s",
              }}
              onMouseEnter={e => (e.currentTarget.style.color = "var(--text-2)")}
              onMouseLeave={e => (e.currentTarget.style.color = "var(--text-3)")}
            >
              Last updated {entries[0].date}
            </button>
          </div>
        </div>

        {/* Spacer for mobile floating pill nav */}
        <div className="block md:hidden" style={{ height: "4rem" }} />
      </footer>

      {showChangelog && <Changelog onClose={() => setShowChangelog(false)} />}
    </>
  )
}
