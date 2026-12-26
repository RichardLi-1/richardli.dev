"use client"
import { useLayoutEffect, useRef, useState } from "react"
import type React from "react"
import { instantBlockSelector } from "@/components/app-launch"

interface StaggeredContentProps {
  children: React.ReactNode
  delay?: number
}

export function StaggeredContent({ children, delay = 0 }: StaggeredContentProps) {
  const ref = useRef<HTMLDivElement>(null)
  // "instant" = shown straight away with no animation at all
  const [isInstant, setIsInstant] = useState(false)

  // Arriving via the iOS-style open/close animation (components/app-launch.tsx)?
  // The block holding what the flying icon lands on (the banner when opening,
  // the cards when closing back home) must not slide, or it would move under
  // the landing icon. Every other block still staggers in as usual.
  // useLayoutEffect runs after React inserts the DOM but before the browser
  // paints, so the animation is removed before anything is drawn.
  // 📖 Learn: useEffect vs useLayoutEffect timing
  useLayoutEffect(() => {
    const selector = instantBlockSelector()
    if (selector && ref.current?.querySelector(selector)) setIsInstant(true)
  }, [])

  // The fade + slide-up is a CSS animation (.stagger-in in globals.css), not a JS
  // timer, so it starts as soon as the HTML paints instead of waiting for the
  // page's JavaScript to load. `delay` becomes the animation's start delay.
  // 📖 Learn: CSS animation-delay
  return (
    <div
      ref={ref}
      className={isInstant ? undefined : "stagger-in"}
      style={isInstant ? undefined : { animationDelay: `${delay}ms` }}
    >
      {children}
    </div>
  )
}
