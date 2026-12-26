"use client"
import { useEffect, useState } from "react"
import type React from "react"
import { isAppClosing, isAppLaunching } from "@/components/app-launch"

interface AnimatedPageProps {
  children: React.ReactNode
}

export function AnimatedPage({ children }: AnimatedPageProps) {
  // Arriving via the iOS-style open/close animation? Skip the fade-in: its
  // overlay is already revealing the page. Read once, on the first render.
  const [skipFade] = useState(() => isAppLaunching())

  useEffect(() => {
    // body uses overflow:hidden; the real scroller is .app-scroll-shell. Default
    // hash scrolling targets the document, so /#projects is handled on the homepage.
    // Skip resetting scroll when deep-linking to #projects so we do not wipe that jump.
    // Closing a project back into its homepage card restores the scroll
    // position itself (components/app-launch.tsx), so don't reset it here.
    if (isAppClosing() || (typeof window !== "undefined" && window.location.hash === "#projects")) return
    document.querySelector<HTMLElement>(".app-scroll-shell")?.scrollTo(0, 0)
    window.scrollTo(0, 0)
  }, [])

  // The fade is a CSS animation (.page-fade-in in globals.css), not a JS state
  // change, so it starts as soon as the HTML paints instead of waiting for the
  // page's JavaScript to load.
  return <div className={skipFade ? undefined : "page-fade-in"}>{children}</div>
}
