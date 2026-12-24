"use client"
// Switches the HDR glow on (globals.css, "HDR light on the glass") by setting
// <html data-hdr="on">, once every check passes. Draws nothing itself. Mounted from
// layout-content.tsx after the page is idle, so it can't slow down loading.
import { useEffect } from "react"
import { canShowHdrGlow } from "@/lib/hdr-support"

const IMAGE = "/images/hdr/white-1000nits.avif" // the same file globals.css paints with

// Crash guard: "starting" is noted in the tab's own storage just before the glow turns
// on, and cleared once it has run for a while. If it's still there when a page loads, the
// tab died in between, so leave the glow off in this browser for a month.
// sessionStorage, not localStorage, for the note: it survives a crashed tab being
// reloaded, but other open tabs can't see it and mistake it for a crash.
// 📖 Learn: sessionStorage vs localStorage
const STARTING_KEY = "hdr_glow_starting"
const OFF_UNTIL_KEY = "hdr_glow_off_until"
const STABLE_AFTER_MS = 10_000
const OFF_FOR_MS = 30 * 24 * 60 * 60 * 1000

/** Returns false if the glow should stay off: it crashed here recently, or storage is blocked. */
function passesCrashGuard(): boolean {
  try {
    if (sessionStorage.getItem(STARTING_KEY)) {
      sessionStorage.removeItem(STARTING_KEY)
      localStorage.setItem(OFF_UNTIL_KEY, String(Date.now() + OFF_FOR_MS))
    }
    return Date.now() >= Number(localStorage.getItem(OFF_UNTIL_KEY) ?? 0)
  } catch {
    return false // can't keep the note, so there'd be no way to notice a crash
  }
}

/** Loads the image and asks the browser how it reads it. "pq" is the HDR brightness curve. */
async function imageIsHdr(): Promise<boolean> {
  try {
    // ImageDecoder isn't in TypeScript's built-in browser types yet.
    // 📖 Learn: WebCodecs ImageDecoder
    const Decoder = (window as unknown as { ImageDecoder?: new (init: { data: ArrayBuffer; type: string }) => {
      decode(): Promise<{ image: { colorSpace: { transfer: string | null }; close(): void } }>
      close(): void
    } }).ImageDecoder
    if (!Decoder) return false
    const response = await fetch(IMAGE)
    if (!response.ok) return false
    const decoder = new Decoder({ data: await response.arrayBuffer(), type: "image/avif" })
    const { image } = await decoder.decode()
    const { transfer } = image.colorSpace
    image.close()
    decoder.close()
    return transfer === "pq"
  } catch {
    return false
  }
}

export function HdrGlow() {
  useEffect(() => {
    const html = document.documentElement
    const hdrScreen = window.matchMedia("(dynamic-range: high)")
    const plainer = ["(prefers-contrast: more)", "(prefers-reduced-transparency: reduce)", "(forced-colors: active)"].map((q) =>
      window.matchMedia(q),
    )
    const nav = navigator as Navigator & {
      userAgentData?: { brands: { brand: string; version: string }[]; mobile: boolean; platform: string }
      deviceMemory?: number
    }
    const allowed = () =>
      canShowHdrGlow({
        hdrScreen: hdrScreen.matches,
        brands: nav.userAgentData?.brands ?? [],
        platform: nav.userAgentData?.platform ?? "",
        mobile: nav.userAgentData?.mobile ?? false,
        memoryGB: nav.deviceMemory,
        wantsPlainer: plainer.some((q) => q.matches),
      })

    let gone = false
    let imageOk: boolean | null = null // null until checked; only checked if everything else passes
    let stableTimer = 0
    const settled = () => {
      clearTimeout(stableTimer)
      try {
        sessionStorage.removeItem(STARTING_KEY)
      } catch {}
    }
    const off = () => {
      delete html.dataset.hdr
      settled()
    }
    const update = async () => {
      if (!allowed()) return off()
      if (html.dataset.hdr) return
      imageOk ??= await imageIsHdr()
      // Ask again: the window may have moved to another screen while the image loaded
      if (gone || !imageOk || !allowed() || html.dataset.hdr) return
      try {
        sessionStorage.setItem(STARTING_KEY, "1")
      } catch {
        return
      }
      html.dataset.hdr = "on"
      stableTimer = window.setTimeout(settled, STABLE_AFTER_MS)
    }

    if (!passesCrashGuard()) return
    update()
    // Moving the window to another screen, or changing a system setting, re-checks
    const queries = [hdrScreen, ...plainer]
    queries.forEach((q) => q.addEventListener("change", update))
    window.addEventListener("pagehide", settled) // leaving normally isn't a crash
    return () => {
      gone = true
      queries.forEach((q) => q.removeEventListener("change", update))
      window.removeEventListener("pagehide", settled)
      off()
    }
  }, [])

  return null
}
