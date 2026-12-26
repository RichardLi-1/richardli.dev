"use client"
// Switches the HDR glow on (globals.css, "HDR light on the glass") by setting
// <html data-hdr="on">, once every check passes. Draws nothing itself. Mounted from
// layout-content.tsx after the page is idle, so it can't slow down loading.
// In Safari it also sets data-hdr-browser="safari", which leaves out the pieces that would
// look wrong if Safari drew the light as plain white (see "Safari" in the HDR part of globals.css).
import { useEffect } from "react"
import { canShowHdrGlow, HDR_STATE_EVENT, hdrPreferenceOn, readSafari } from "@/lib/hdr-support"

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

/**
 * Safari's version of the check above: only that the image loads and decodes. Whether Safari
 * draws it brighter than white is WebKit's HDR images switch, already checked in readSafari.
 * (Safari 26 has no ImageDecoder at all: checked in 26.0.1. Newer WebKit has one, but what it
 * reports for HDR images hasn't been checked, so it isn't asked.)
 * 📖 Learn: HTMLImageElement.decode()
 */
async function imageLoads(): Promise<boolean> {
  try {
    const image = new Image()
    image.src = IMAGE
    await image.decode() // throws if the file is missing or can't be decoded
    return image.naturalWidth > 0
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
    // In Safari, the dynamic-range-limit property exists only while WebKit's HDR images switch
    // is on (WebKit ties both to one setting), so asking whether it's supported asks whether
    // that switch is on. Neither this nor the user agent changes while the page is open.
    // 📖 Learn: CSS.supports(), the dynamic-range-limit property
    const safari = readSafari(navigator.userAgent, navigator.maxTouchPoints, CSS.supports("dynamic-range-limit", "no-limit"))
    const allowed = () =>
      canShowHdrGlow({
        hdrScreen: hdrScreen.matches,
        brands: nav.userAgentData?.brands ?? [],
        platform: nav.userAgentData?.platform ?? "",
        mobile: nav.userAgentData?.mobile ?? false,
        memoryGB: nav.deviceMemory,
        wantsPlainer: plainer.some((q) => q.matches),
        safari,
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
      delete html.dataset.hdrBrowser
      settled()
    }
    // data-hdr-capable: the glow can work on this device, whether or not the visitor has it
    // on. The mobile menu shows its "Turn HDR off / on" item only then (animated-header.tsx).
    // HDR_STATE_EVENT goes out only when that changes, so the menu and this never loop.
    const setCapable = (capable: boolean) => {
      if ((html.dataset.hdrCapable === "true") === capable) return
      if (capable) html.dataset.hdrCapable = "true"
      else delete html.dataset.hdrCapable
      window.dispatchEvent(new Event(HDR_STATE_EVENT))
    }
    const update = async () => {
      if (!allowed()) {
        setCapable(false)
        return off()
      }
      imageOk ??= await (safari ? imageLoads() : imageIsHdr())
      // Ask again: the window may have moved to another screen while the image loaded
      if (gone || !imageOk || !allowed()) {
        if (!gone) setCapable(false)
        return off()
      }
      setCapable(true)
      if (!hdrPreferenceOn()) return off() // the visitor switched it off in the menu
      if (html.dataset.hdr) return
      try {
        sessionStorage.setItem(STARTING_KEY, "1")
      } catch {
        return
      }
      // Before data-hdr, so Safari never gets the full set of lights, even for one frame.
      // 📖 Learn: dataset (hdrBrowser here is the data-hdr-browser attribute)
      if (safari) html.dataset.hdrBrowser = "safari"
      html.dataset.hdr = "on"
      stableTimer = window.setTimeout(settled, STABLE_AFTER_MS)
    }

    if (!passesCrashGuard()) return
    update()
    // Moving the window to another screen, or changing a system setting, re-checks
    const queries = [hdrScreen, ...plainer]
    queries.forEach((q) => q.addEventListener("change", update))
    window.addEventListener("pagehide", settled) // leaving normally isn't a crash
    window.addEventListener(HDR_STATE_EVENT, update) // the visitor flipped the menu switch
    return () => {
      gone = true
      queries.forEach((q) => q.removeEventListener("change", update))
      window.removeEventListener("pagehide", settled)
      window.removeEventListener(HDR_STATE_EVENT, update)
      off()
    }
  }, [])

  return null
}
