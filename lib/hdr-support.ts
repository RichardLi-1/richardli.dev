// Decides whether the HDR glow on the glass buttons (globals.css, "HDR light on the
// glass") may switch on. It's decoration, so when anything is uncertain the answer is no
// and the site looks exactly as it does without it.
// Plain logic with no browser access, so it can be tested (hdr-support.test.ts).
// components/hdr-glow.tsx gathers the facts and acts on the answer.

/** Off switch: set to false to turn the glow off for everyone. */
export const HDR_GLOW_ENABLED = true

// The oldest Chromium version the glow has been seen working in. Browsers draw HDR
// differently (Chrome silently drops it when the image is stretched), so "supports HDR"
// isn't enough; it has to be one that was checked. Safari is left out until it has been.
export const MIN_CHROMIUM = 157

/** What's known about this visitor's browser and screen. */
export interface HdrFacts {
  hdrScreen: boolean // the (dynamic-range: high) media query
  brands: { brand: string; version: string }[] // navigator.userAgentData.brands; empty in Safari and Firefox
  platform: string // "macOS", "Windows", …
  mobile: boolean
  memoryGB: number | undefined // navigator.deviceMemory; the browser never reports more than a cap
  wantsPlainer: boolean // asks for more contrast, less transparency, or forced colours
}

/** True if this browser and screen are a combination the glow is known to work on. */
export function canShowHdrGlow(facts: HdrFacts): boolean {
  if (!HDR_GLOW_ENABLED || !facts.hdrScreen || facts.wantsPlainer) return false
  if (facts.mobile || facts.platform !== "macOS") return false
  // Chrome, Edge, Arc and Brave all list the engine they share as "Chromium"
  const chromium = facts.brands.find((b) => b.brand === "Chromium")
  if (!chromium || !(parseInt(chromium.version, 10) >= MIN_CHROMIUM)) return false
  return facts.memoryGB === undefined || facts.memoryGB >= 8
}
