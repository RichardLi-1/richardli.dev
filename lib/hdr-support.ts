// Decides whether the HDR glow on the glass buttons (globals.css, "HDR light on the
// glass") may switch on. It's decoration, so when anything is uncertain the answer is no
// and the site looks exactly as it does without it.
// Plain logic with no browser access, so it can be tested (hdr-support.test.ts).
// components/hdr-glow.tsx gathers the facts and acts on the answer.

/** Off switch: set to false to turn the glow off for everyone. */
export const HDR_GLOW_ENABLED = true

// The oldest Chromium version the glow has been seen working in. Browsers draw HDR
// differently (Chrome silently drops it when the image is stretched), so "supports HDR"
// isn't enough; it has to be one that was checked.
export const MIN_CHROMIUM = 157

// Safari. Its HDR images arrived in Safari 26, but two bugs there would show on this site:
//   - 26.0 and 26.1 drew HDR images in CSS backgrounds as plain white (fixed in 26.2), and
//     every light on the site is a CSS background.
//   - Until 27.0, an HDR image "would flicker and lose their HDR appearance when overlapping
//     layers animate" (Safari 27 release notes). Here something is always animating: page
//     fades, hover transitions, the pointer.
// So 26.2 is the oldest version allowed: from there the light draws, and the flicker (26.x
// only) is something you can see and switch off, with the "Turn HDR off" item in the mobile
// menu (only shown where the glow can work). It used to be 27, which kept iOS 26 out.
// WebKit's own HDR switch is checked as well (hdrImages below), because on a Mac it also
// depends on the macOS version, which Safari doesn't reveal.
// Versions are written as major × 100 + minor (26.2 is 2602, 27.3 is 2703) so they compare as
// plain numbers: as decimals, 26.10 would wrongly read as older than 26.2.
export const MIN_SAFARI = 2602

// Safari is switched on one kind of device at a time.
// iPhone and iPad: on. Not yet seen on a real iPhone, but anything there that would look
// wrong without real HDR is switched off for Safari in globals.css, so the worst case is
// plain white light that is almost invisible, and the crash guard in hdr-glow.tsx still applies.
export const SAFARI_ON_IPHONE_AND_IPAD = true
// Mac: off. The Mac is where an early version crashed the whole computer (in Chrome), so it
// stays off until it has been seen working in Safari on a Mac running macOS 26 or newer.
export const SAFARI_ON_MAC = false

/** What's known about Safari, if this is Safari. */
export interface SafariFacts {
  version: number // major × 100 + minor: "Version/27.3" in the user agent is 2703
  touch: boolean // an iPhone or iPad. (An iPad's Safari says "Macintosh", but it has a touchscreen.)
  hdrImages: boolean // WebKit's own switch for HDR images (see readSafari)
}

/** What's known about this visitor's browser and screen. */
export interface HdrFacts {
  hdrScreen: boolean // the (dynamic-range: high) media query
  brands: { brand: string; version: string }[] // navigator.userAgentData.brands; empty in Safari and Firefox
  platform: string // "macOS", "Windows", …
  mobile: boolean
  memoryGB: number | undefined // navigator.deviceMemory; the browser never reports more than a cap
  wantsPlainer: boolean // asks for more contrast, less transparency, or forced colours
  safari: SafariFacts | null // null unless this is Apple's Safari
}

// Other browsers that put "Safari/" in their user agent too: Chrome and everything built on
// it (Edge, Opera, Arc, Brave, Samsung Internet), Firefox, and the other iPhone browsers
// (CriOS is Chrome, FxiOS Firefox, EdgiOS Edge, OPiOS Opera, GSA the Google app). The iPhone
// ones do use Safari's engine, but they don't say which version of it, so they stay off.
const NOT_SAFARI = /Chrome|Chromium|CriOS|FxiOS|EdgiOS|Edg\/|OPiOS|OPR\/|OPT\/|Firefox|GSA\/|SamsungBrowser/

/**
 * Reads Safari's facts from its user agent, or returns null if this isn't Safari.
 * Safari has no navigator.userAgentData, so the user agent string is all there is. It looks like
 *   Mac:    ... AppleWebKit/605.1.15 (KHTML, like Gecko) Version/27.3 Safari/605.1.15
 *   iPhone: ... AppleWebKit/605.1.15 (KHTML, like Gecko) Version/27.3 Mobile/15E148 Safari/604.1
 * The "OS" part of it is frozen (a Mac always claims 10_15_7), so only "Version/" is trusted.
 * 📖 Learn: user agent sniffing vs feature detection, regular expression capture groups
 */
export function readSafari(userAgent: string, maxTouchPoints: number, hdrImages: boolean): SafariFacts | null {
  if (NOT_SAFARI.test(userAgent)) return null
  const match = /Version\/(\d+)(?:\.(\d+))?[\d.]* (?:Mobile\/\S+ )?Safari\//.exec(userAgent)
  if (!match) return null
  const iPhoneOrIPad = /iPhone|iPad|iPod/.test(userAgent)
  // iPads ask for desktop sites, so their Safari claims to be a Mac. A Mac has no touchscreen.
  const iPadClaimingMac = /Macintosh/.test(userAgent) && maxTouchPoints > 1
  const version = parseInt(match[1], 10) * 100 + parseInt(match[2] ?? "0", 10) // "26.2" -> 2602
  return { version, touch: iPhoneOrIPad || iPadClaimingMac, hdrImages }
}

/** True if this browser and screen are a combination the glow is known to work on. */
export function canShowHdrGlow(facts: HdrFacts): boolean {
  if (!HDR_GLOW_ENABLED || !facts.hdrScreen || facts.wantsPlainer) return false
  // Safari has its own rules. (It reports no brands or platform, so the rules below would say no anyway.)
  if (facts.safari) return canShowInSafari(facts.safari)
  if (facts.mobile || facts.platform !== "macOS") return false
  // Chrome, Edge, Arc and Brave all list the engine they share as "Chromium"
  const chromium = facts.brands.find((b) => b.brand === "Chromium")
  if (!chromium || !(parseInt(chromium.version, 10) >= MIN_CHROMIUM)) return false
  return facts.memoryGB === undefined || facts.memoryGB >= 8
}

// Safari never reports its memory (navigator.deviceMemory), so there's no memory rule here.
function canShowInSafari(safari: SafariFacts): boolean {
  const deviceAllowed = safari.touch ? SAFARI_ON_IPHONE_AND_IPAD : SAFARI_ON_MAC
  if (!deviceAllowed) return false
  if (!(safari.version >= MIN_SAFARI)) return false // also false if the version wasn't a number
  // WebKit's own switch for HDR images. It's on by default on iPhone and iPad (iOS 26 and
  // newer) and on macOS 26 and newer. On an older macOS, Safari 26 and 27 still install, but
  // there the switch is an off-by-default developer setting, and the light would be plain white.
  return safari.hdrImages
}

// ── The visitor's own switch (the "Turn HDR off / on" item in the mobile menu) ──
// Kept in localStorage so it lasts between visits. components/hdr-glow.tsx reads it, and
// both sides send HDR_STATE_EVENT when something changes, so the menu and the glow stay in step.
// 📖 Learn: localStorage, CustomEvent on window

const PREF_KEY = "hdr_glow_pref"
export const HDR_STATE_EVENT = "hdr-state-change"

/** True unless the visitor switched the glow off. Storage blocked counts as on (the default). */
export function hdrPreferenceOn(): boolean {
  try {
    return localStorage.getItem(PREF_KEY) !== "off"
  } catch {
    return true
  }
}

/** Saves the visitor's choice and tells the glow (and the menu) to update. */
export function setHdrPreference(on: boolean): void {
  try {
    if (on) localStorage.removeItem(PREF_KEY)
    else localStorage.setItem(PREF_KEY, "off")
  } catch {}
  window.dispatchEvent(new Event(HDR_STATE_EVENT))
}
