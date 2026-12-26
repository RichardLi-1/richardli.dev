"use client"

import { useEffect, useRef, useState } from "react"
import { usePathname } from "next/navigation"
import { browserRefractsBackdrop, installLensFilter } from "@/components/ipad-cursor-lens"

/* ──────────────────────────────────────────────────────────────────────────
 * iPadOS pointer (the translucent grey circle from iPadOS 13.4)
 *
 * Recreates the three pointer "content effects" Apple described in WWDC20
 * ("Design for the iPadOS pointer" / "Build for the iPadOS pointer"):
 *
 *   default   → small translucent grey circle that tracks the mouse 1:1
 *   text      → circle squashes into an I-beam sized to the text under it
 *   highlight → circle morphs into a rounded rect *behind* a button, and the
 *               button + platter drift a few px toward the pointer (parallax)
 *   lift      → for big things (project cards): the element scales up, gains
 *               a shadow and a specular glare. Unlike iPadOS, the pointer stays
 *               visible as a dot so smaller buttons inside the card are easy to hit
 *
 * Which effect is used is decided automatically (see resolveTarget), and any
 * element can override it with a data attribute:
 *
 *   data-cursor="highlight" | "lift" | "text" | "none" | "native"
 *   data-cursor-surface     → on a descendant of a lift target: the part that
 *                             actually lifts (e.g. the image, not the caption)
 *   data-cursor-growth="8"  → on the lifted element: grow by this many px
 *                             instead of LIFT_GROWTH_PX (for subtler cards)
 *   data-cursor-glare="0.3" → on the lifted element: glare strength (0–1)
 *                             instead of GLARE_ALPHA
 *
 * Everything here runs in a requestAnimationFrame loop that writes styles
 * directly to the DOM instead of going through React state.
 * Why: React re-rendering 60×/sec would be slow and cause jank; the cursor is
 * a purely visual overlay, so imperative DOM writes are the right tool.
 * 📖 Learn: requestAnimationFrame, and "escape hatches" (refs) in React docs
 * ────────────────────────────────────────────────────────────────────────── */

// ── Tuning knobs ─────────────────────────────────────────────────────────────
const DOT_SIZE = 20 // iPadOS default pointer is ~19pt
const DOT_PRESSED_SIZE = 16 // pointer shrinks while the mouse button is held
const BEAM_WIDTH = 3
const HIGHLIGHT_PAD_X = 8 // extra room around tight elements (e.g. inline links)
const HIGHLIGHT_PAD_Y = 4
const HIGHLIGHT_PARALLAX = 4 // max px a highlighted button drifts toward the pointer
const LIFT_PARALLAX = 6 // max px a lifted card drifts toward the pointer
const LIFT_GROWTH_PX = 16 // a lifted card grows by ~this many px on its long side
const GLARE_ALPHA = 0.5 // brightness of the white spot on a lifted card
const LIFT_MIN_WIDTH = 160 // clickable things at least this big get "lift" instead of "highlight"
const LIFT_MIN_HEIGHT = 100
// Temporarily off: big tiles keep the plain dot instead of lifting.
// Flip back to true to bring the lift (scale + shadow + glare) back everywhere.
const LIFT_ENABLED = false
const PRESS_SCALE = 0.97 // buttons dip slightly while pressed

// Spring presets. stiffness = how hard it pulls toward the target,
// dampingRatio = how quickly it stops wobbling (1 = no overshoot, <1 = bouncy).
const POSITION_SPRING = { stiffness: 700, dampingRatio: 0.78 }
const SIZE_SPRING = { stiffness: 600, dampingRatio: 0.8 }
const FADE_SPRING = { stiffness: 400, dampingRatio: 1 }
const PARALLAX_SPRING = { stiffness: 300, dampingRatio: 0.7 }
const LIFT_SPRING = { stiffness: 350, dampingRatio: 0.62 } // a touch of bounce when a card lifts

// ── Liquid glass dot (see components/ipad-cursor-lens.ts) ──
// The dot is drawn twice: the flat grey dot (.ipad-cursor) and a glass bead
// (.ipad-cursor-lens) on the same spot. `glassMix` cross-fades between them: the bead
// while the pointer is a dot, the flat shape while it morphs into an I-beam or a
// button's platter (a bead of glass can't reshape itself smoothly; see the lens file).
const GLASS_SPRING = { stiffness: 500, dampingRatio: 1 }
// Squash and stretch: the dot stretches along the way it's moving, by up to
// STRETCH_MAX (0.2 = 20% longer, and narrower to match), and wobbles back when it stops.
// 📖 Learn: squash and stretch (the first of Disney's 12 principles of animation)
const STRETCH_MAX = 0.2
const STRETCH_SPEED = 1800 // px/s at which the stretch reaches about 63% of STRETCH_MAX
const STRETCH_SPRING = { stiffness: 520, dampingRatio: 0.42 } // under-damped: it overshoots into a little squash
const VELOCITY_SMOOTHING_S = 0.035 // pointer events are uneven, so speed is averaged over ~35ms

// Things that count as "clickable". Many clickable divs on this site use an
// inline `cursor: pointer` style instead of being real <button>s, so those are
// matched too (React may serialize the style with or without the space).
const INTERACTIVE_SELECTOR = [
  "a[href]",
  "button",
  "[role='button']",
  "[role='link']",
  "[role='tab']",
  "summary",
  "label[for]",
  "select",
  "input[type='checkbox']",
  "input[type='radio']",
  "input[type='submit']",
  "input[type='button']",
  ".cursor-pointer",
  "[style*='cursor: pointer']",
  "[style*='cursor:pointer']",
  "[data-cursor]",
].join(", ")

// Places you type → I-beam that follows the mouse freely.
const TEXT_ENTRY_SELECTOR = [
  "input:not([type])",
  "input[type='text']",
  "input[type='email']",
  "input[type='search']",
  "input[type='url']",
  "input[type='tel']",
  "input[type='password']",
  "input[type='number']",
  "textarea",
  "[contenteditable='true']",
  "[contenteditable='']",
].join(", ")

// Elements that ask for a special system cursor (zoom lightbox, draggable
// stickers…). The iPad pointer has no equivalent, so we step aside and let the
// browser's native cursor show there.
const NATIVE_CURSORS = ["zoom-in", "zoom-out", "grab", "grabbing", "move", "crosshair", "not-allowed", "col-resize", "row-resize"]
const NATIVE_CURSOR_SELECTOR = [
  "[data-cursor='native']",
  ...NATIVE_CURSORS.map((name) => `.cursor-${name}`),
  ...NATIVE_CURSORS.flatMap((name) => [`[style*='cursor: ${name}']`, `[style*='cursor:${name}']`]),
].join(", ")

// ── Types ────────────────────────────────────────────────────────────────────
type Mode = "default" | "text" | "highlight" | "lift" | "hidden" | "native"

/** What the pointer should currently be doing, recomputed when the mouse moves or the page scrolls. */
interface Target {
  mode: Mode
  el: HTMLElement | null // element whose box the pointer morphs to
  fxEl: HTMLElement | null // element that physically moves (parallax / lift); null for inline links
  isInline: boolean // inline links can wrap onto 2 lines, so we pick the line under the pointer
  radius: number
  padX: number
  padY: number
  lineCenterY: number | null // text mode: vertical centre of the line, so the beam snaps to it
  cornerShape: string // highlight mode: the element's CSS corner-shape (e.g. "squircle"); "" = round
  beamHeight: number
  clipEls: HTMLElement[] // highlight mode: ancestors that clip the element (scroll areas etc.)
  // highlight mode: the glass the element sits on, which has to drift along with
  // the platter or the two come apart (see findGlassUnder). At most one is set.
  thumbEl: HTMLElement | null // a segmented control's thumb, behind its selected segment
  onGlassPill: boolean // `el` is a whole <Glass> pill, not just the link filling it
}

const baseTarget: Target = {
  mode: "default",
  el: null,
  fxEl: null,
  isInline: false,
  radius: 0,
  padX: 0,
  padY: 0,
  lineCenterY: null,
  beamHeight: 0,
  clipEls: [],
  cornerShape: "",
  thumbEl: null,
  onGlassPill: false,
}
const DEFAULT_TARGET: Target = baseTarget
const HIDDEN_TARGET: Target = { ...baseTarget, mode: "hidden" }
const NATIVE_TARGET: Target = { ...baseTarget, mode: "native" }

interface Spring {
  value: number
  velocity: number
  target: number
}

/** Per-element animation state for a highlighted/lifted element. */
interface ElementEffect {
  el: HTMLElement
  // Which CSS property carries the drift. Glisse writes `translate` and `scale` on a
  // <Glass> itself (its press swell), so on those we use `transform`, which it leaves
  // alone. On a thumb it's the other way round: Glisse uses `transform`, we use `translate`.
  // 📖 Learn: CSS individual transform properties (translate, scale) vs transform
  moveWith: "translate" | "transform"
  kind: "highlight" | "lift"
  radius: number
  tx: Spring // parallax offset x (px)
  ty: Spring // parallax offset y (px)
  scale: Spring
  lift: Spring // 0 → 1, drives the shadow and glare strength
  growthPx: number // how many px the long side grows when lifted
  glareAlpha: number // brightness of the glare spot when lifted
  // Inline styles the element had before we touched it, restored on release.
  saved: { translate: string; scale: string; transform: string; boxShadow: string; transition: string }
  baseShadow: string
}

// ── Spring physics ───────────────────────────────────────────────────────────
// 📖 Learn: damped harmonic oscillator ("spring animations", same model as
// SwiftUI/UIKit springs and framer-motion's useSpring).
function makeSpring(value: number): Spring {
  return { value, velocity: 0, target: value }
}

function stepSpring(s: Spring, config: { stiffness: number; dampingRatio: number }, dt: number) {
  const damping = 2 * config.dampingRatio * Math.sqrt(config.stiffness)
  // Split big frames into small sub-steps so the simulation stays stable
  // even if a frame takes a while (e.g. tab was in the background).
  const steps = Math.ceil(dt / (1 / 240))
  const h = dt / steps
  for (let i = 0; i < steps; i++) {
    const force = config.stiffness * (s.target - s.value) - damping * s.velocity
    s.velocity += force * h
    s.value += s.velocity * h
  }
}

function isSettled(s: Spring, epsilon = 0.01) {
  return Math.abs(s.velocity) < epsilon && Math.abs(s.target - s.value) < epsilon
}

function snap(s: Spring, value: number) {
  s.value = value
  s.target = value
  s.velocity = 0
}

const clamp = (n: number, min: number, max: number) => Math.min(max, Math.max(min, n))

/**
 * The CSS matrix() that stretches a shape along one direction and narrows it across,
 * keeping its area, for the stretch springs (stretchA, stretchB in the engine).
 *
 * Why two numbers and not "amount + angle": a shape stretched left-right looks the same
 * whichever way it's moving, so moving right then left must not spin it round, and an
 * angle jumps from 180° to 0° there. Doubling the angle fixes that: right and left both
 * become 0°, so the springs see one smooth value. (a, b) = amount × (cos 2θ, sin 2θ).
 * A spring overshooting past (0, 0) lands on the opposite doubled angle, 90° away in
 * real terms: the shape squashes along the way it was going, the jelly-like settle.
 * 📖 Learn: CSS matrix(), stretch (symmetric) matrices, the double-angle formulas
 */
function stretchMatrix(a: number, b: number, scale: number): string {
  const amount = Math.hypot(a, b)
  if (amount < 0.0005) return `matrix(${scale}, 0, 0, ${scale}, 0, 0)`
  const cos2 = a / amount // cos 2θ
  const sin2 = b / amount // sin 2θ
  const along = 1 + amount // length along the motion
  const across = 1 / along // width across it: along × across = 1, so the area stays the same
  // R(θ) · diag(along, across) · R(−θ), written out with the double-angle formulas
  const mean = (along + across) / 2
  const half = (along - across) / 2
  const m11 = (mean + half * cos2) * scale
  const m12 = half * sin2 * scale
  const m22 = (mean - half * cos2) * scale
  return `matrix(${m11}, ${m12}, ${m12}, ${m22}, 0, 0)`
}

// ── DOM helpers ──────────────────────────────────────────────────────────────
/** The element's corner-shape, or "" when it's the default round (or unsupported). */
function readCornerShape(style: CSSStyleDeclaration) {
  const value = style.getPropertyValue("corner-shape").trim()
  return value === "round" ? "" : value
}

function parseRadius(style: CSSStyleDeclaration, width: number, height: number, fallback: number) {
  const raw = style.borderTopLeftRadius
  const n = parseFloat(raw)
  if (!n) return fallback
  // "50%" style radii are relative to the element's size
  if (raw.endsWith("%")) return (n / 100) * Math.min(width, height)
  return n
}

/**
 * Finds the character under the pointer, if any, and returns the line it sits
 * on. Uses the browser's caret hit-testing API: "if the user clicked here, where
 * would the text cursor go?"
 * 📖 Learn: document.caretPositionFromPoint / caretRangeFromPoint, Range.getBoundingClientRect
 */
function findTextLineAtPoint(x: number, y: number): { lineCenterY: number; height: number } | null {
  let node: Node | null = null
  let offset = 0
  // Firefox + newer Chrome have the standard API; older Safari only has the WebKit one.
  // Typed as optional because not every browser ships both.
  const doc = document as Document & {
    caretPositionFromPoint?: (x: number, y: number) => { offsetNode: Node; offset: number } | null
    caretRangeFromPoint?: (x: number, y: number) => Range | null
  }
  if (typeof doc.caretPositionFromPoint === "function") {
    const pos = doc.caretPositionFromPoint(x, y)
    node = pos?.offsetNode ?? null
    offset = pos?.offset ?? 0
  } else if (typeof doc.caretRangeFromPoint === "function") {
    const range = doc.caretRangeFromPoint(x, y)
    node = range?.startContainer ?? null
    offset = range?.startOffset ?? 0
  }
  if (!node || node.nodeType !== Node.TEXT_NODE) return null

  const text = node.textContent ?? ""
  if (text.trim() === "") return null
  const parent = node.parentElement
  if (parent && getComputedStyle(parent).userSelect === "none") return null

  // The caret sits *between* two characters, so test the one on each side.
  // The caret API happily returns the *nearest* text even when the pointer is
  // in empty space, so we check the pointer is really inside the glyph's box.
  for (const start of [offset, offset - 1]) {
    if (start < 0 || start >= text.length) continue
    const range = document.createRange()
    range.setStart(node, start)
    range.setEnd(node, start + 1)
    const rect = range.getBoundingClientRect()
    const insideX = x >= rect.left - 2 && x <= rect.right + 2
    const insideY = y >= rect.top - 4 && y <= rect.bottom + 4 // small slop so the gap between lines doesn't flicker
    if (rect.height > 0 && insideX && insideY) {
      return { lineCenterY: rect.top + rect.height / 2, height: clamp(rect.height, 12, 96) }
    }
  }
  return null
}

/**
 * Ancestors that clip `el` (any overflow other than visible): scroll areas like
 * the chat's message list, rounded cards, etc. The platter lives in its own
 * layer above the page, so without this it would draw the parts of a
 * half-scrolled-away element that the page itself has hidden.
 */
function findClipAncestors(el: HTMLElement): HTMLElement[] {
  const clips: HTMLElement[] = []
  for (let node = el.parentElement; node && node !== document.body; node = node.parentElement) {
    const style = getComputedStyle(node)
    if (style.overflowX !== "visible" || style.overflowY !== "visible") clips.push(node)
  }
  return clips
}

/**
 * The glass shape an element sits on, if there is one. A highlighted element drifts
 * a few px toward the pointer and the platter drifts with it, but these shapes are
 * separate elements. Left behind, they showed as a second outline next to the platter,
 * so they get moved too:
 *   • thumb: the white pill behind the selected segment of a Glisse segmented control
 *   • pill: a <Glass> that one link or button fills (the header's name, the footer's orbs)
 * offsetWidth/offsetHeight, not getBoundingClientRect: they ignore transforms, so a
 * pill that's drifting or mid-press still compares correctly.
 * 📖 Learn: offsetWidth vs getBoundingClientRect
 */
function findGlassUnder(el: HTMLElement): { thumb: HTMLElement | null; pill: HTMLElement | null } {
  const segmented = el.closest(".lg-segmented")
  if (segmented) return { thumb: segmented.querySelector<HTMLElement>(".lg-segmented-thumb"), pill: null }

  const glass = el.parentElement?.closest<HTMLElement>(".lg-glass") ?? null
  // 1px of slack: offsetWidth rounds to whole pixels. A glass bar holding several
  // links (the header's icons) is much bigger than any one of them, so it doesn't count.
  const fills = glass && Math.abs(glass.offsetWidth - el.offsetWidth) <= 1 && Math.abs(glass.offsetHeight - el.offsetHeight) <= 1
  return { thumb: null, pill: fills ? glass : null }
}

/** Decides what the pointer should do for whatever is under (x, y). */
function resolveTarget(x: number, y: number): Target {
  const hit = document.elementFromPoint(x, y)
  if (!hit) return HIDDEN_TARGET
  // Pointer events inside an iframe go to the iframe's own document, so we can't
  // track the mouse there. Hide ours and let the native cursor take over.
  if (hit.tagName === "IFRAME") return HIDDEN_TARGET

  const nativeEl = hit.closest(NATIVE_CURSOR_SELECTOR)
  const interactive = hit.closest<HTMLElement>(INTERACTIVE_SELECTOR)
  const textEntry = hit.closest<HTMLElement>(TEXT_ENTRY_SELECTOR)

  // The *nearest* ancestor wins: a zoomable image inside a link should still zoom.
  if (nativeEl && (!interactive || interactive.contains(nativeEl))) return NATIVE_TARGET

  if (textEntry && (!interactive || interactive.contains(textEntry))) {
    const fontSize = parseFloat(getComputedStyle(textEntry).fontSize) || 16
    return { ...baseTarget, mode: "text", beamHeight: fontSize * 1.25 }
  }

  if (interactive) {
    const attr = interactive.dataset.cursor
    if (attr === "none") return DEFAULT_TARGET
    if (attr === "text") {
      const line = findTextLineAtPoint(x, y)
      const fontSize = parseFloat(getComputedStyle(interactive).fontSize) || 16
      return { ...baseTarget, mode: "text", lineCenterY: line?.lineCenterY ?? null, beamHeight: line?.height ?? fontSize * 1.25 }
    }
    if (interactive.matches(":disabled, [aria-disabled='true']")) return DEFAULT_TARGET

    const style = getComputedStyle(interactive)
    const rect = interactive.getBoundingClientRect()
    const isInline = style.display === "inline"

    // Guard: a clickable full-screen backdrop (modal overlay) shouldn't turn
    // the whole screen into one giant button.
    if (!attr && rect.width > window.innerWidth * 0.6 && rect.height > window.innerHeight * 0.6) {
      return DEFAULT_TARGET
    }

    const isBig = rect.width >= LIFT_MIN_WIDTH && rect.height >= LIFT_MIN_HEIGHT
    if (attr === "lift" || (attr !== "highlight" && isBig)) {
      // Lift is paused (see LIFT_ENABLED), so show the plain dot. Falling through
      // to "highlight" instead would draw a grey platter around the whole card.
      if (!LIFT_ENABLED) return DEFAULT_TARGET

      // `transform`-type properties don't apply to inline elements (like a
      // <Link> wrapping a card), so lift its first block child instead.
      const explicitSurface = interactive.querySelector<HTMLElement>("[data-cursor-surface]")
      const firstChild = interactive.firstElementChild
      const surface = explicitSurface ?? (isInline && firstChild instanceof HTMLElement ? firstChild : interactive)
      const surfaceRect = surface.getBoundingClientRect()
      return {
        ...baseTarget,
        mode: "lift",
        el: surface,
        fxEl: surface,
        radius: parseRadius(getComputedStyle(surface), surfaceRect.width, surfaceRect.height, 12),
      }
    }

    const { thumb, pill } = findGlassUnder(interactive)
    // Only bare inline text links get breathing room around them. Anything
    // block/flex (nav pills, icon buttons, rows) already has a deliberate box
    // and radius, so the platter hugs that shape exactly; padding it would
    // draw a second, differently-shaped outline around the element.
    const needsPadding = isInline && parseFloat(style.paddingLeft) + parseFloat(style.paddingRight) < 8
    return {
      ...baseTarget,
      mode: "highlight",
      // On a glass pill, highlight and move the whole pill: the link inside comes along
      el: pill ?? interactive,
      fxEl: pill ?? (isInline ? null : interactive), // translate has no effect on inline boxes
      isInline,
      radius: parseRadius(style, rect.width, rect.height, 8),
      // Copy squircle corners too: a round platter behind a squircle button
      // has rounder corners that poke out past the button's flatter ones.
      // Browsers without corner-shape return "" here, and both stay round.
      // 📖 Learn: CSS corner-shape
      cornerShape: readCornerShape(style),
      // On a segment, match the thumb's size, not the segment's. The thumb is 2px
      // smaller on every side, so this padding is negative.
      padX: thumb ? (thumb.offsetWidth - interactive.offsetWidth) / 2 : needsPadding ? HIGHLIGHT_PAD_X : 0,
      padY: thumb ? (thumb.offsetHeight - interactive.offsetHeight) / 2 : needsPadding ? HIGHLIGHT_PAD_Y : 0,
      thumbEl: thumb,
      onGlassPill: pill !== null,
      clipEls: findClipAncestors(pill ?? interactive),
    }
  }

  const line = findTextLineAtPoint(x, y)
  if (line) return { ...baseTarget, mode: "text", lineCenterY: line.lineCenterY, beamHeight: line.height }

  return DEFAULT_TARGET
}

// ── Contrast: how bright is whatever is under the dot? ───────────────────────
// The dot is translucent, so over a bright photo or video frame it can vanish.
// When what's under it is bright, it switches to a dark grey (data-bright in
// globals.css). Brightness is 0 (black) to 1 (white).
const BRIGHT_ON = 0.68 // switch to dark grey above this...
const BRIGHT_OFF = 0.58 // ...and back below this. The gap (hysteresis) stops flicker on mid-tones.
const CONTRAST_CHECK_MS = 100 // re-check at most this often while the mouse moves
const VIDEO_CHECK_MS = 200 // re-check this often while resting over a playing video (its frames change)
// Wait this long after the last scroll before checking. Sampling a video means
// copying a frame back from the GPU, which made scrolling choppy over video cards.
const SCROLL_SETTLE_MS = 150
// Working out what's under the pointer (elementFromPoint, style reads) can force
// the browser to lay out the page, which is slow while the page is still loading
// or the device is struggling. If one lookup took longer than this, the next ones
// are spaced out in proportion to its cost, so the dot keeps following the mouse
// every frame instead of the lookups eating the frame. On a healthy device they
// cost well under this and the spacing never kicks in.
const SLOW_LOOKUP_MS = 3
const SLOW_LOOKUP_SPACING = 4 // wait this many times the lookup's cost before the next one
const SAMPLE_SIZE = 4 // the patch under the dot is averaged down to 4×4 pixels

/**
 * Perceived brightness of an sRGB colour (Rec. 709 weights: green looks
 * brightest, blue darkest). Applied straight to the 0–255 values, which is an
 * approximation, but plenty for "is this bright?".
 * 📖 Learn: relative luminance
 */
function brightness(r: number, g: number, b: number) {
  return (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255
}

/**
 * Reads brightness under a screen point. One tiny canvas is reused for
 * everything: drawing a patch of an image/video into it, and parsing CSS
 * colours (fillStyle accepts any colour syntax, rgb(), oklch(), …).
 * willReadFrequently keeps the canvas in CPU memory, so getImageData doesn't
 * have to copy back from the GPU each time.
 * 📖 Learn: CanvasRenderingContext2D.getImageData, willReadFrequently
 */
function createBrightnessSampler() {
  const canvas = document.createElement("canvas")
  canvas.width = SAMPLE_SIZE
  canvas.height = SAMPLE_SIZE
  const ctx = canvas.getContext("2d", { willReadFrequently: true })

  /** Average brightness of the pixels drawn into the canvas, or null if mostly transparent. */
  function readAverage(size: number): number | null {
    if (!ctx) return null
    const data = ctx.getImageData(0, 0, size, size).data
    let total = 0
    let weight = 0
    for (let i = 0; i < data.length; i += 4) {
      const alpha = data[i + 3] / 255 // transparent pixels (PNG cut-outs) count less
      total += brightness(data[i], data[i + 1], data[i + 2]) * alpha
      weight += alpha
    }
    return weight / (size * size) < 0.5 ? null : total / weight
  }

  /**
   * The patch of an image/video frame under (x, y), honouring object-fit. Null if unreadable.
   * Async on purpose: drawing the image straight onto a canvas makes the browser
   * decode the *whole* image on the main thread the first time, which froze the
   * page (and the cursor) for hundreds of ms on a slow device while images were
   * still loading. createImageBitmap does the decode, crop and shrink on a
   * background thread and hands back a tiny bitmap.
   * 📖 Learn: createImageBitmap (crop + resize options), async/await
   */
  async function sampleMedia(el: HTMLImageElement | HTMLVideoElement, x: number, y: number): Promise<number | null> {
    if (!ctx) return null
    const isVideo = el instanceof HTMLVideoElement
    if (isVideo && el.readyState < 2) return null // HAVE_CURRENT_DATA: no frame to read yet
    if (!isVideo && !el.complete) return null
    const srcW = isVideo ? el.videoWidth : el.naturalWidth
    const srcH = isVideo ? el.videoHeight : el.naturalHeight
    if (!srcW || !srcH) return null

    // Screen px per source px, the way object-fit lays the picture out
    // (object-position assumed centred, which is the default).
    // <video> defaults to "contain" in the browser's own stylesheet.
    // 📖 Learn: CSS object-fit
    const rect = el.getBoundingClientRect()
    const style = getComputedStyle(el)
    const fitX = rect.width / srcW
    const fitY = rect.height / srcH
    let scaleX = fitX
    let scaleY = fitY // "fill": stretched to the box
    if (style.objectFit === "cover") scaleX = scaleY = Math.max(fitX, fitY)
    else if (style.objectFit === "contain") scaleX = scaleY = Math.min(fitX, fitY)
    else if (style.objectFit === "none") scaleX = scaleY = 1
    else if (style.objectFit === "scale-down") scaleX = scaleY = Math.min(1, fitX, fitY)
    const offsetX = (rect.width - srcW * scaleX) / 2
    const offsetY = (rect.height - srcH * scaleY) / 2

    // The dot's footprint, converted to source pixels
    const srcX = (x - rect.left - offsetX) / scaleX
    const srcY = (y - rect.top - offsetY) / scaleY
    if (srcX < 0 || srcY < 0 || srcX > srcW || srcY > srcH) return null // e.g. a letterbox bar
    const radiusX = DOT_SIZE / 2 / scaleX
    const radiusY = DOT_SIZE / 2 / scaleY
    const left = clamp(srcX - radiusX, 0, srcW - 1)
    const top = clamp(srcY - radiusY, 0, srcH - 1)
    const width = Math.max(1, Math.min(radiusX * 2, srcW - left))
    const height = Math.max(1, Math.min(radiusY * 2, srcH - top))

    if (typeof createImageBitmap !== "function") return null
    try {
      const bitmap = await createImageBitmap(el, Math.floor(left), Math.floor(top), Math.max(1, Math.ceil(width)), Math.max(1, Math.ceil(height)), {
        resizeWidth: SAMPLE_SIZE,
        resizeHeight: SAMPLE_SIZE,
        resizeQuality: "low",
      })
      ctx.clearRect(0, 0, SAMPLE_SIZE, SAMPLE_SIZE)
      ctx.drawImage(bitmap, 0, 0)
      bitmap.close()
      return readAverage(SAMPLE_SIZE)
    } catch {
      // SecurityError: a file from another domain "taints" the canvas, and the
      // browser won't let us read its pixels. Treat as unknown.
      return null
    }
  }

  /** Brightness of a CSS colour string, or null if it's mostly transparent. */
  function sampleColor(color: string): number | null {
    if (!ctx) return null
    ctx.clearRect(0, 0, 1, 1)
    ctx.fillStyle = color
    ctx.fillRect(0, 0, 1, 1)
    return readAverage(1)
  }

  /**
   * Walks the stack of elements under (x, y), topmost first, and returns the
   * brightness of the first thing that's actually visible there: an image or
   * video frame, or a solid background colour. elementsFromPoint (plural)
   * looks *through* transparent overlays like captions to the video below.
   * Our own cursor is pointer-events: none, so it's never in the list.
   * `video` is set when the answer came from a video, so it can be re-checked.
   */
  async function sampleAt(x: number, y: number): Promise<{ value: number | null; video: HTMLVideoElement | null }> {
    for (const el of document.elementsFromPoint(x, y)) {
      if (el instanceof HTMLImageElement || el instanceof HTMLVideoElement) {
        if (parseFloat(getComputedStyle(el).opacity) < 0.5) continue // fading out (e.g. image cycler)
        const value = await sampleMedia(el, x, y)
        if (value !== null) return { value, video: el instanceof HTMLVideoElement ? el : null }
        continue // unreadable: look at what's behind it
      }
      // Can't reliably read a WebGL canvas (e.g. the AMD banner): its pixels
      // are cleared after each frame. Keep the default colour there.
      if (el instanceof HTMLCanvasElement) return { value: null, video: null }
      const value = sampleColor(getComputedStyle(el).backgroundColor)
      if (value !== null) return { value, video: null }
    }
    return { value: null, video: null }
  }

  return { sampleAt }
}

// ── The engine ───────────────────────────────────────────────────────────────
// Plain closure (not a React component) that owns all per-frame state.
// Glisse controls that lift a glass "lens" over the segment you press (the
// header's segmented nav). While one is lifted, the pointer hands off to the lens
// instead of drawing its own platter as well: see the hand-off in updateTargets.
const GLASS_LENS_CONTROLS = ".lg-segmented, .lg-tab-bar"

/**
 * True if `el` lights up in HDR when hovered and pressed (globals.css, "HDR light on the
 * glass"). That light is its highlight, so the grey one stays hidden: on top, it would
 * only dull it.
 */
function glows(el: HTMLElement): boolean {
  const html = document.documentElement
  if (html.dataset.hdr !== "on" || html.classList.contains("hc")) return false // hc: the site's high contrast mode
  return el.matches(".nav-segmented .lg-tab") || el.querySelector(":scope > .hdr-light:not([data-fill-only])") !== null
}

/** The lens of a Glisse control that's lifted right now (pressed), or null. */
function liftedLensOf(control: HTMLElement): HTMLElement | null {
  if (!control.isConnected || !control.hasAttribute("data-lifted")) return null
  return control.querySelector<HTMLElement>(".lg-tab-lens")
}

function createCursorEngine(cursor: HTMLDivElement, glare: HTMLDivElement, lens: HTMLDivElement) {
  const root = document.documentElement
  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches
  // People who asked their system for less see-through UI or more contrast keep the
  // solid grey dot. MediaQueryList.matches is live, so it's read every frame (it's cheap).
  // 📖 Learn: prefers-reduced-transparency, prefers-contrast, forced-colors
  const plainerQuery = window.matchMedia(
    "(prefers-reduced-transparency: reduce), (prefers-contrast: more), (forced-colors: active)",
  )
  const glassAllowed = () => !plainerQuery.matches && !root.classList.contains("hc") // hc: the site's own high contrast mode

  // Chromium bends the page through the bead; other browsers get frosted glass (CSS).
  // The filter is added before data-refract switches the CSS over to it, so the
  // url(#…) never points at nothing.
  let removeLensFilter = () => {}
  if (browserRefractsBackdrop()) {
    removeLensFilter = installLensFilter(DOT_SIZE)
    lens.dataset.refract = "true"
  }

  let mouseX = -100
  let mouseY = -100
  let lastFrameMouseX = mouseX
  let lastFrameMouseY = mouseY
  let hasPointer = false // false until the first mouse move, and while outside the window
  let pressed = false
  // The Glisse control the mouse button went down on, if any (see GLASS_LENS_CONTROLS).
  // Remembered at press time, not looked up under the pointer: while you drag a
  // lens, Glisse captures the pointer and the mouse can leave the control.
  let pressedControl: HTMLElement | null = null
  let handingOff = false // the platter is morphing into (or hidden under) a Glisse lens
  let hiddenForGlow = false // the platter is out of the way of a button's own HDR light
  let dirty = true // "something changed, re-check what's under the pointer"
  let target: Target = HIDDEN_TARGET

  // The pointer's own geometry, all animated.
  const x = makeSpring(mouseX)
  const y = makeSpring(mouseY)
  const w = makeSpring(DOT_SIZE)
  const h = makeSpring(DOT_SIZE)
  const r = makeSpring(DOT_SIZE / 2)
  const opacity = makeSpring(0)
  // 0 = the flat dot/platter shows, 1 = the glass bead shows (see GLASS_SPRING)
  const glassMix = makeSpring(0)
  // Squash and stretch, in "doubled angle" form (see stretchMatrix)
  const stretchA = makeSpring(0)
  const stretchB = makeSpring(0)
  let velocityX = 0 // the dot's smoothed speed on screen, px/s
  let velocityY = 0
  let lastDotX = x.value
  let lastDotY = y.value
  let isDot = true // the pointer is the round dot right now (not an I-beam or platter)

  let activeFx: ElementEffect | null = null
  let thumbFx: ElementEffect | null = null // the segmented control's thumb, while over one of its segments
  const releasingFx: ElementEffect[] = [] // elements springing back to rest after the pointer left
  let glareFx: ElementEffect | null = null
  let glareBase: { cx: number; cy: number; w: number; h: number } | null = null

  let shownMode = ""
  let shownCornerShape = ""
  // Highlight mode: the visible area the platter is trimmed to (see findClipAncestors)
  let clip: { top: number; right: number; bottom: number; left: number } | null = null
  let shownClipPath = "none"
  let shownPressed = false
  let nativeClassOn = false
  let rafId = 0
  let running = false
  let lastTime = 0

  // Contrast (see createBrightnessSampler). Runs on its own timer, outside the
  // animation loop, so it's throttled and doesn't keep the loop awake.
  const sampler = createBrightnessSampler()
  let bright = false
  let lastContrastCheck = 0
  let contrastTimer = 0
  let lastScrollAt = 0 // see SCROLL_SETTLE_MS
  let contrastInFlight = false // a brightness sample is being decoded in the background
  let contrastAgain = false // the pointer moved meanwhile: sample again when it lands
  let lastLookupAt = 0 // see SLOW_LOOKUP_MS
  let lastLookupCost = 0

  root.classList.add("ipad-cursor-on")

  // ── Element effects ──
  function createFx(el: HTMLElement): ElementEffect {
    const computed = getComputedStyle(el)
    const saved = {
      translate: el.style.getPropertyValue("translate"),
      scale: el.style.getPropertyValue("scale"),
      transform: el.style.transform,
      boxShadow: el.style.boxShadow,
      transition: el.style.transition,
    }
    // If the element already transitions e.g. `all 0.3s`, the browser would
    // smooth out our per-frame values and make them lag. Appending
    // "translate 0s, scale 0s" overrides just those properties (later entries win).
    // Glisse's glass only ever transitions its colour and opacity, and changes those
    // timings while pressed, so leave its transition alone.
    const existing = computed.transition
    const isGlisse = el.matches(".lg-glass:not(.lg-button), .lg-segmented-thumb")
    if (existing && !existing.startsWith("all 0s") && !isGlisse) {
      el.style.transition = `${existing}, translate 0s, scale 0s, box-shadow 0s`
    }
    return {
      el,
      moveWith: el.matches(".lg-glass:not(.lg-button)") ? "transform" : "translate",
      kind: "highlight",
      radius: 0,
      tx: makeSpring(0),
      ty: makeSpring(0),
      scale: makeSpring(1),
      lift: makeSpring(0),
      // Read once here rather than every frame. `dataset.cursorGrowth` is the
      // camelCase form of the `data-cursor-growth` attribute.
      // 📖 Learn: HTMLElement.dataset
      growthPx: Number(el.dataset.cursorGrowth) || LIFT_GROWTH_PX,
      glareAlpha: Number(el.dataset.cursorGlare) || GLARE_ALPHA,
      saved,
      baseShadow: computed.boxShadow,
    }
  }

  function restoreFx(fx: ElementEffect) {
    if (fx.moveWith === "transform") {
      fx.el.style.transform = fx.saved.transform // the only property we touched
      return
    }
    fx.el.style.setProperty("translate", fx.saved.translate)
    fx.el.style.setProperty("scale", fx.saved.scale)
    fx.el.style.boxShadow = fx.saved.boxShadow
    fx.el.style.transition = fx.saved.transition
  }

  function releaseFx(fx: ElementEffect) {
    fx.tx.target = 0
    fx.ty.target = 0
    fx.scale.target = 1
    fx.lift.target = 0
    releasingFx.push(fx)
  }

  /** Reuse an element's effect if it's still springing back; its "saved" styles are the true originals. */
  function claimFx(el: HTMLElement): ElementEffect {
    const i = releasingFx.findIndex((fx) => fx.el === el)
    if (i !== -1) return releasingFx.splice(i, 1)[0]
    return createFx(el)
  }

  /**
   * Switches an effect slot to another element. If the old element is gone from the
   * page, it was redrawn rather than left: every page renders its own header, so
   * clicking a nav link swaps the button under a still mouse for a new copy. The copy
   * carries on from the old one's drift instead of starting again from zero.
   */
  function switchFx(from: ElementEffect | null, nextEl: HTMLElement | null): ElementEffect | null {
    if (from) releaseFx(from)
    const next = nextEl ? claimFx(nextEl) : null
    if (from && next && !from.el.isConnected) {
      snap(next.tx, from.tx.value)
      snap(next.ty, from.ty.value)
    }
    return next
  }

  /**
   * `drift` is the spring the offset moves on. Over glass it has to be the platter's
   * own POSITION_SPRING: two springs with different settings heading for the same spot
   * take different paths, so the glass would peek out whenever the mouse moved.
   */
  function stepFx(fx: ElementEffect, dt: number, drift = PARALLAX_SPRING) {
    stepSpring(fx.tx, drift, dt)
    stepSpring(fx.ty, drift, dt)
    stepSpring(fx.scale, LIFT_SPRING, dt)
    stepSpring(fx.lift, LIFT_SPRING, dt)
  }

  function fxSettled(fx: ElementEffect) {
    return isSettled(fx.tx) && isSettled(fx.ty) && isSettled(fx.scale, 0.0005) && isSettled(fx.lift, 0.001)
  }

  function renderFx(fx: ElementEffect) {
    if (fx.moveWith === "transform") {
      fx.el.style.transform = `translate(${fx.tx.value}px, ${fx.ty.value}px) scale(${fx.scale.value})`
      return
    }
    fx.el.style.setProperty("translate", `${fx.tx.value}px ${fx.ty.value}px`)
    fx.el.style.setProperty("scale", `${fx.scale.value}`)
    const l = Math.max(0, fx.lift.value)
    if (l > 0.001) {
      const lifted = `0 ${14 * l}px ${36 * l}px -${6 * l}px rgba(0, 0, 0, ${0.4 * l})`
      fx.el.style.boxShadow = fx.baseShadow && fx.baseShadow !== "none" ? `${lifted}, ${fx.baseShadow}` : lifted
    } else {
      fx.el.style.boxShadow = fx.saved.boxShadow
    }
  }

  /**
   * The element's box *without* our own parallax/scale applied, so targets
   * don't feed back into themselves. getBoundingClientRect includes transforms,
   * so we undo the offset and scale we wrote last frame.
   */
  function measureBase(el: HTMLElement, fx: ElementEffect | null, useLineUnderPointer: boolean) {
    let rect = el.getBoundingClientRect()
    if (useLineUnderPointer) {
      for (const fragment of Array.from(el.getClientRects())) {
        if (mouseX >= fragment.left && mouseX <= fragment.right && mouseY >= fragment.top && mouseY <= fragment.bottom) {
          rect = fragment
          break
        }
      }
    }
    const own = fx && fx.el === el ? fx : null
    const s = own ? own.scale.value : 1
    return {
      cx: rect.left + rect.width / 2 - (own ? own.tx.value : 0),
      cy: rect.top + rect.height / 2 - (own ? own.ty.value : 0),
      w: rect.width / s,
      h: rect.height / s,
    }
  }

  // ── Target switching ──
  function applyTarget(next: Target) {
    // While drag-selecting text, stay an I-beam even if the pointer slides over whitespace.
    // Drop the line snap though: keeping the old lineCenterY would pin the beam to
    // the last line it touched while the mouse drags far below it.
    if (pressed && target.mode === "text" && next.mode !== "text") {
      if (target.lineCenterY !== null) target = { ...target, lineCenterY: null }
      return
    }
    target = next

    const nextFxEl = next.mode === "highlight" || next.mode === "lift" ? next.fxEl : null
    if ((activeFx?.el ?? null) !== nextFxEl) {
      activeFx = switchFx(activeFx, nextFxEl)
    }
    if ((thumbFx?.el ?? null) !== next.thumbEl) {
      thumbFx = switchFx(thumbFx, next.thumbEl)
    }
    if (activeFx) {
      activeFx.kind = next.mode === "lift" ? "lift" : "highlight"
      activeFx.radius = next.radius
      if (activeFx.kind === "lift") glareFx = activeFx
    }

    // "native" mode removes our `cursor: none` rule so the element's own cursor shows.
    const wantNative = next.mode === "native"
    if (wantNative !== nativeClassOn) {
      root.classList.toggle("ipad-cursor-native", wantNative)
      nativeClassOn = wantNative
    }
  }

  // ── Per-frame: set every spring's target (reads layout, never writes) ──
  function updateTargets(mouseDX: number, mouseDY: number) {
    // "Follow" = track the mouse 1:1 like a real pointer. We shift the spring's
    // current value by however far the mouse moved, so only the *leftover*
    // offset (e.g. after leaving a button) is animated. No laggy trailing.
    const invisible = opacity.value < 0.05
    const follow = (s: Spring, mouse: number, delta: number) => {
      if (invisible) return snap(s, mouse) // reappearing: jump straight to the mouse
      s.value += delta
      s.target = mouse
    }

    glareBase = null
    clip = null
    hiddenForGlow = false

    // ── Hand-off to a Glisse lens ──
    // Pressing a segment of a Glisse segmented control lifts Glisse's own glass
    // lens over it. Two shapes at once (our grey platter and the lens) looked
    // doubled, so instead the platter takes the lens's exact box and fades out:
    // the springs carry it from the segment out to the lens's size, so the
    // highlight visibly grows into the glass. It keeps tracking the lens while
    // you hold or drag. On release the targets go back to the segment, and the
    // same springs shrink it back out of the lens as it fades in.
    // getBoundingClientRect includes the lens's scale transform, so this is the
    // lens's size on screen, growth and all.
    // 📖 Learn: getBoundingClientRect and CSS transforms
    const lens = pressed && pressedControl ? liftedLensOf(pressedControl) : null
    handingOff = lens !== null
    if (lens) {
      const box = lens.getBoundingClientRect()
      x.target = box.left + box.width / 2
      y.target = box.top + box.height / 2
      w.target = box.width
      h.target = box.height
      r.target = Math.min(box.width, box.height) / 2 // the lens is a pill
      opacity.target = 0
      // Glisse draws a magnified copy of the label inside the lens, so the
      // segment underneath shouldn't drift (parallax) or dip (press) out from under it.
      if (activeFx) {
        activeFx.tx.target = 0
        activeFx.ty.target = 0
        activeFx.scale.target = 1
        activeFx.lift.target = 0
      }
      if (thumbFx) {
        thumbFx.tx.target = 0
        thumbFx.ty.target = 0
      }
    } else switch (target.mode) {
      case "default":
      case "hidden":
      case "native": {
        follow(x, mouseX, mouseDX)
        follow(y, mouseY, mouseDY)
        const size = pressed ? DOT_PRESSED_SIZE : DOT_SIZE
        w.target = size
        h.target = size
        r.target = size / 2
        // Reappearing after being hidden on a glowing button: start as the dot, not as a
        // button-sized blob shrinking down to one
        if (invisible) [w, h, r].forEach((s) => snap(s, s.target))
        opacity.target = target.mode === "default" ? 1 : 0
        break
      }

      case "text": {
        follow(x, mouseX, mouseDX)
        if (target.lineCenterY === null) {
          follow(y, mouseY, mouseDY)
        } else {
          // Snap to the line, with a little give toward the mouse so it feels
          // magnetic rather than locked.
          y.target = target.lineCenterY + (mouseY - target.lineCenterY) * 0.15
        }
        w.target = BEAM_WIDTH
        h.target = target.beamHeight
        r.target = BEAM_WIDTH / 2
        opacity.target = 1
        break
      }

      case "highlight": {
        const el = target.el!
        const base = measureBase(el, activeFx, target.isInline)
        // -1…1: where the pointer is inside the element, relative to its centre.
        const nx = clamp((mouseX - base.cx) / (base.w / 2), -1, 1)
        const ny = clamp((mouseY - base.cy) / (base.h / 2), -1, 1)
        const parallax = reducedMotion ? 0 : HIGHLIGHT_PARALLAX
        // No dip on glass that has its own press effect: a segment lifts a lens, and
        // <Glass interactive> swells instead
        const ownPress = target.thumbEl !== null || (target.onGlassPill && el.hasAttribute("data-interactive"))
        const pressScale = pressed && !ownPress ? PRESS_SCALE : 1
        const offX = nx * parallax
        const offY = ny * parallax
        if (activeFx) {
          activeFx.tx.target = offX
          activeFx.ty.target = offY
          activeFx.scale.target = pressScale
          activeFx.lift.target = 0
        }
        if (thumbFx) {
          // The thumb only comes along when it's behind this segment, not another one.
          // Go by where it is, not by Glisse's data-selected: after a click the thumb
          // slides over straight away, but data-selected waits for the new page to load.
          const thumb = measureBase(thumbFx.el, thumbFx, false)
          const behind = Math.abs(thumb.cx - base.cx) < base.w / 2
          thumbFx.tx.target = behind ? offX : 0
          thumbFx.ty.target = behind ? offY : 0
        }
        x.target = base.cx + offX
        y.target = base.cy + offY
        w.target = (base.w + target.padX * 2) * pressScale
        h.target = (base.h + target.padY * 2) * pressScale
        // A pressed glass orb swells (Glisse scales it up), and its corners swell with it,
        // so scale ours the same. Size on screen ÷ size before transforms = its scale.
        const swell = target.onGlassPill ? base.w / el.offsetWidth : 1
        const radius = (target.radius + Math.min(target.padX, target.padY)) * swell
        r.target = Math.min(radius, Math.min(w.target, h.target) / 2)
        // Hidden, but still placed on the button: that keeps the button drifting toward the
        // mouse, and lets the platter grow back out of it when you move on
        hiddenForGlow = glows(el)
        opacity.target = hiddenForGlow ? 0 : 1
        // The visible area: where all the clipping ancestors' boxes overlap
        for (const clipEl of target.clipEls) {
          const box = clipEl.getBoundingClientRect()
          clip = clip
            ? {
                top: Math.max(clip.top, box.top),
                right: Math.min(clip.right, box.right),
                bottom: Math.min(clip.bottom, box.bottom),
                left: Math.max(clip.left, box.left),
              }
            : { top: box.top, right: box.right, bottom: box.bottom, left: box.left }
        }
        break
      }

      case "lift": {
        const fx = activeFx!
        const base = measureBase(fx.el, fx, false)
        const nx = clamp((mouseX - base.cx) / (base.w / 2), -1, 1)
        const ny = clamp((mouseY - base.cy) / (base.h / 2), -1, 1)
        const parallax = reducedMotion ? 0 : LIFT_PARALLAX
        const grow = reducedMotion ? 1 : 1 + fx.growthPx / Math.max(base.w, base.h)
        // Pressing pushes the card most of the way back down, like tapping it.
        const scale = pressed ? 1 + (grow - 1) * 0.25 : grow
        fx.tx.target = nx * parallax
        fx.ty.target = ny * parallax
        fx.scale.target = scale
        fx.lift.target = reducedMotion ? 0 : pressed ? 0.5 : 1
        // Real iPadOS fades the pointer out beneath a lifted element, but on big
        // thumbnails that makes it hard to find smaller buttons inside them
        // (like "Click here to use!"). So the pointer stays a visible dot that
        // follows the mouse while the card still lifts underneath it.
        follow(x, mouseX, mouseDX)
        follow(y, mouseY, mouseDY)
        const size = pressed ? DOT_PRESSED_SIZE : DOT_SIZE
        w.target = size
        h.target = size
        r.target = size / 2
        opacity.target = 1
        break
      }
    }

    // Glass bead or flat shape? The bead while the pointer is a dot (hidden and native
    // included: those only fade it out, so it comes back as glass). The flat shape for
    // the I-beam and the platter, and while handing off to a Glisse lens.
    isDot = !handingOff && target.mode !== "text" && target.mode !== "highlight"
    glassMix.target = isDot && glassAllowed() ? 1 : 0
    if (invisible) snap(glassMix, glassMix.target) // reappearing: no cross-fade, just the right one

    // Glare keeps tracking its card while the card settles back down.
    if (glareFx && (glareFx.lift.value > 0.005 || glareFx.lift.target > 0)) {
      glareBase = measureBase(glareFx.el, glareFx, false)
    } else {
      glareFx = null
    }
  }

  // ── Per-frame: write styles (writes only, after all reads) ──
  function render() {
    const width = Math.max(0, w.value)
    const height = Math.max(0, h.value)
    // Squash and stretch, after the move. transform-origin is the centre (the CSS
    // default), so the shape stretches around the pointer's hotspot, not its corner.
    const stretch = stretchMatrix(stretchA.value, stretchB.value, 1)
    cursor.style.transform = `translate3d(${x.value - width / 2}px, ${y.value - height / 2}px, 0) ${stretch}`
    cursor.style.width = `${width}px`
    cursor.style.height = `${height}px`
    cursor.style.borderRadius = `${Math.max(0, r.value)}px`
    // Cross-fade between the flat shape and the glass bead (see GLASS_SPRING)
    const shown = clamp(opacity.value, 0, 1)
    const glass = clamp(glassMix.value, 0, 1)
    cursor.style.opacity = `${shown * (1 - glass)}`
    lens.style.opacity = `${shown * glass}`

    // The bead is always DOT_SIZE in layout and is resized with a scale instead: its
    // displacement map is drawn for exactly that size, and a transform scales the map
    // with it, where a new width would leave the map behind. It follows the dot's
    // size down (the press, the I-beam it fades into) but never grows past a dot.
    if (glass > 0.001) {
      const lensScale = clamp(Math.min(width, height) / DOT_SIZE, 0, 1)
      lens.style.transform = `translate3d(${x.value - DOT_SIZE / 2}px, ${y.value - DOT_SIZE / 2}px, 0) ${stretchMatrix(stretchA.value, stretchB.value, lensScale)}`
    }

    // data-* attributes drive colour changes in CSS; only touch them when they change.
    if (shownMode !== target.mode) {
      cursor.dataset.mode = target.mode
      shownMode = target.mode
    }
    // Not "pressed" while handing off to a Glisse lens: the pressed platter is a
    // darker grey, which would flash just as it fades into the clear glass. Same while
    // it's fading out over a button with its own HDR light.
    const showPressed = pressed && !handingOff && !hiddenForGlow
    if (shownPressed !== showPressed) {
      cursor.dataset.pressed = String(showPressed)
      lens.dataset.pressed = String(showPressed)
      shownPressed = showPressed
    }
    // Trim the platter to the visible area, so it never draws over whatever is
    // covering a half-scrolled-away element (e.g. the chat window's title bar).
    // inset() is measured from the platter's own edges.
    // 📖 Learn: CSS clip-path: inset()
    let clipPath = "none"
    if (clip) {
      const left = x.value - width / 2
      const top = y.value - height / 2
      const inset = [
        clip.top - top, // top
        left + width - clip.right, // right
        top + height - clip.bottom, // bottom
        clip.left - left, // left
      ].map((n) => Math.max(0, Math.round(n)))
      if (inset.some((n) => n > 0)) clipPath = `inset(${inset.map((n) => `${n}px`).join(" ")})`
    }
    if (shownClipPath !== clipPath) {
      cursor.style.clipPath = clipPath
      shownClipPath = clipPath
    }

    if (shownCornerShape !== target.cornerShape) {
      // setProperty with "" removes it, so the dot goes back to round
      cursor.style.setProperty("corner-shape", target.cornerShape)
      shownCornerShape = target.cornerShape
    }

    if (activeFx) renderFx(activeFx)
    if (thumbFx) renderFx(thumbFx)
    for (const fx of releasingFx) renderFx(fx)

    if (glareFx && glareBase) {
      const s = glareFx.scale.value
      const gw = glareBase.w * s
      const gh = glareBase.h * s
      const left = glareBase.cx + glareFx.tx.value - gw / 2
      const top = glareBase.cy + glareFx.ty.value - gh / 2
      glare.style.transform = `translate3d(${left}px, ${top}px, 0)`
      glare.style.width = `${gw}px`
      glare.style.height = `${gh}px`
      glare.style.borderRadius = `${glareFx.radius * s}px`
      // Specular highlight: a soft white spot under the pointer, like light
      // reflecting off a raised surface.
      // 📖 Learn: CSS radial-gradient, mix-blend-mode: soft-light
      glare.style.background = `radial-gradient(circle at ${mouseX - left}px ${mouseY - top}px, rgba(255,255,255,${glareFx.glareAlpha}), rgba(255,255,255,0) 55%)`
      glare.style.opacity = `${clamp(glareFx.lift.value, 0, 1)}`
    } else {
      glare.style.opacity = "0"
    }
  }

  /**
   * Squash and stretch: aims the stretch springs at the dot's current speed and
   * direction, then steps them. Runs after the position springs, so it uses how far
   * the dot really moved on screen this frame (mouse moves, and the glide back from
   * a button), not the raw mouse.
   */
  function updateStretch(dt: number) {
    if (dt > 0) {
      // Exponential smoothing: move part of the way toward this frame's speed. The
      // share depends on dt, so it averages over the same ~35ms at 60 or 120 Hz.
      // 📖 Learn: exponential moving average
      const blend = 1 - Math.exp(-dt / VELOCITY_SMOOTHING_S)
      velocityX += ((x.value - lastDotX) / dt - velocityX) * blend
      velocityY += ((y.value - lastDotY) / dt - velocityY) * blend
    }
    lastDotX = x.value
    lastDotY = y.value
    // Invisible (just reappeared, so it jumped to the mouse): that jump isn't motion
    if (opacity.value < 0.05) velocityX = velocityY = 0

    const speed = Math.hypot(velocityX, velocityY)
    if (isDot && !reducedMotion && speed > 1) {
      // Grows quickly with speed at first, then levels off at STRETCH_MAX
      const amount = STRETCH_MAX * (1 - Math.exp(-speed / STRETCH_SPEED))
      // cos 2θ and sin 2θ straight from the velocity, without working out θ itself
      stretchA.target = (amount * (velocityX * velocityX - velocityY * velocityY)) / (speed * speed)
      stretchB.target = (amount * 2 * velocityX * velocityY) / (speed * speed)
    } else {
      stretchA.target = 0
      stretchB.target = 0
    }
    stepSpring(stretchA, STRETCH_SPRING, dt)
    stepSpring(stretchB, STRETCH_SPRING, dt)
  }

  function frame(now: number) {
    const dt = Math.min((now - lastTime) / 1000, 1 / 30)
    lastTime = now

    // 1. What's under the pointer? (only when the mouse moved / page scrolled)
    if (activeFx && !activeFx.el.isConnected) dirty = true // element was removed (route change)
    // (If lookups have been slow, hold this one back for a few frames: `dirty`
    // stays true so it still happens, just without starving the dot's movement.)
    const lookupDue = lastLookupCost <= SLOW_LOOKUP_MS || now - lastLookupAt >= lastLookupCost * SLOW_LOOKUP_SPACING
    if (dirty && lookupDue) {
      dirty = false
      const started = performance.now()
      applyTarget(hasPointer ? resolveTarget(mouseX, mouseY) : HIDDEN_TARGET)
      lastLookupCost = performance.now() - started
      lastLookupAt = now
    }

    // 2. Set spring targets (layout reads)
    const mouseDX = mouseX - lastFrameMouseX
    const mouseDY = mouseY - lastFrameMouseY
    lastFrameMouseX = mouseX
    lastFrameMouseY = mouseY
    updateTargets(mouseDX, mouseDY)

    // 3. Advance the physics
    stepSpring(x, POSITION_SPRING, dt)
    stepSpring(y, POSITION_SPRING, dt)
    stepSpring(w, SIZE_SPRING, dt)
    stepSpring(h, SIZE_SPRING, dt)
    stepSpring(r, SIZE_SPRING, dt)
    stepSpring(opacity, FADE_SPRING, dt)
    stepSpring(glassMix, GLASS_SPRING, dt)
    updateStretch(dt)
    const drift = target.thumbEl || target.onGlassPill ? POSITION_SPRING : PARALLAX_SPRING
    if (activeFx) stepFx(activeFx, dt, drift)
    if (thumbFx) stepFx(thumbFx, dt, drift)
    for (const fx of releasingFx) stepFx(fx, dt)

    // 4. Write styles (layout writes)
    render()

    // Elements that have fully sprung back get their original styles restored.
    for (let i = releasingFx.length - 1; i >= 0; i--) {
      if (fxSettled(releasingFx[i])) {
        restoreFx(releasingFx[i])
        releasingFx.splice(i, 1)
      }
    }

    // 5. Sleep when nothing is moving, so an idle page costs zero CPU.
    const allSettled =
      [x, y, w, h, r, opacity, glassMix].every((s) => isSettled(s)) &&
      isSettled(stretchA, 0.0005) &&
      isSettled(stretchB, 0.0005) &&
      (!activeFx || fxSettled(activeFx)) &&
      (!thumbFx || fxSettled(thumbFx)) &&
      releasingFx.length === 0
    if (allSettled && !dirty) {
      running = false
    } else {
      rafId = requestAnimationFrame(frame)
    }
  }

  function ensureRunning() {
    if (running) return
    running = true
    lastTime = performance.now()
    rafId = requestAnimationFrame(frame)
  }

  function markDirty() {
    dirty = true
    ensureRunning()
    scheduleContrastCheck()
  }

  // ── Contrast ──
  /**
   * Throttle with a trailing check: at most one check per CONTRAST_CHECK_MS
   * while the mouse moves, and always one after it stops, so the final
   * position is never skipped.
   * 📖 Learn: throttling (leading vs trailing edge)
   */
  function scheduleContrastCheck(delay?: number) {
    if (contrastTimer) return // one is already coming
    const wait = delay ?? Math.max(0, CONTRAST_CHECK_MS - (performance.now() - lastContrastCheck))
    contrastTimer = window.setTimeout(checkContrast, wait)
  }

  async function checkContrast() {
    contrastTimer = 0
    // One sample at a time: if the last one is still decoding, run again when it lands
    if (contrastInFlight) {
      contrastAgain = true
      return
    }
    // Still scrolling? Check once it settles instead (the dot keeps moving meanwhile)
    const sinceScroll = performance.now() - lastScrollAt
    if (sinceScroll < SCROLL_SETTLE_MS) {
      contrastTimer = window.setTimeout(checkContrast, SCROLL_SETTLE_MS - sinceScroll)
      return
    }
    lastContrastCheck = performance.now()
    contrastInFlight = true
    let value: number | null = null
    let video: HTMLVideoElement | null = null
    try {
      if (hasPointer) ({ value, video } = await sampler.sampleAt(mouseX, mouseY))
    } finally {
      contrastInFlight = false
    }
    if (contrastAgain) {
      // The result is for where the pointer *was*: still use it (better than
      // nothing), but check again straight away for where it is now
      contrastAgain = false
      scheduleContrastCheck(0)
    }
    let next = bright
    if (value === null) next = false // unknown: keep the normal colour
    else if (!bright && value > BRIGHT_ON) next = true
    else if (bright && value < BRIGHT_OFF) next = false
    if (next !== bright) {
      bright = next
      cursor.dataset.bright = String(bright) // the colour change itself is a CSS transition
      lens.dataset.bright = String(bright)
    }
    // A playing video changes under a still mouse, so keep re-checking it
    if (video && !video.paused) scheduleContrastCheck(VIDEO_CHECK_MS)
  }

  // ── Event listeners ──
  const onPointerMove = (e: PointerEvent) => {
    if (e.pointerType === "touch") {
      hasPointer = false
      markDirty()
      return
    }
    mouseX = e.clientX
    mouseY = e.clientY
    if (!hasPointer) {
      hasPointer = true
      lastFrameMouseX = mouseX
      lastFrameMouseY = mouseY
    }
    markDirty()
  }
  const onPointerDown = (e: PointerEvent) => {
    if (e.pointerType === "touch") return
    pressed = true
    // e.target can be a text node's parent or an SVG, so check closest exists
    const el = e.target instanceof Element ? e.target : null
    pressedControl = el?.closest<HTMLElement>(GLASS_LENS_CONTROLS) ?? null
    markDirty()
  }
  const onPointerUp = () => {
    pressed = false
    pressedControl = null
    markDirty()
  }
  // relatedTarget is null when the mouse leaves the browser window entirely.
  const onMouseOut = (e: MouseEvent) => {
    if (!e.relatedTarget) {
      hasPointer = false
      markDirty()
    }
  }
  const onBlur = () => {
    hasPointer = false
    pressed = false
    pressedControl = null
    markDirty()
  }

  window.addEventListener("pointermove", onPointerMove, { passive: true })
  window.addEventListener("pointerdown", onPointerDown, { passive: true })
  window.addEventListener("pointerup", onPointerUp, { passive: true })
  window.addEventListener("resize", markDirty)
  window.addEventListener("blur", onBlur)
  document.addEventListener("mouseout", onMouseOut)
  // `scroll` doesn't bubble, but capture-phase listeners on document still see
  // it for every scroll container (this site scrolls .app-scroll-shell, not window).
  // 📖 Learn: event capturing vs bubbling
  const onScroll = () => {
    lastScrollAt = performance.now()
    markDirty()
  }
  document.addEventListener("scroll", onScroll, { capture: true, passive: true })

  ensureRunning()

  return {
    markDirty,
    destroy() {
      cancelAnimationFrame(rafId)
      clearTimeout(contrastTimer)
      window.removeEventListener("pointermove", onPointerMove)
      window.removeEventListener("pointerdown", onPointerDown)
      window.removeEventListener("pointerup", onPointerUp)
      window.removeEventListener("resize", markDirty)
      window.removeEventListener("blur", onBlur)
      document.removeEventListener("mouseout", onMouseOut)
      document.removeEventListener("scroll", onScroll, { capture: true })
      if (activeFx) restoreFx(activeFx)
      if (thumbFx) restoreFx(thumbFx)
      releasingFx.forEach(restoreFx)
      removeLensFilter()
      root.classList.remove("ipad-cursor-on", "ipad-cursor-native")
    },
  }
}

// ── React wrapper ────────────────────────────────────────────────────────────
export function IPadCursor() {
  const [enabled, setEnabled] = useState(false)
  const cursorRef = useRef<HTMLDivElement>(null)
  const glareRef = useRef<HTMLDivElement>(null)
  const lensRef = useRef<HTMLDivElement>(null)
  const markDirtyRef = useRef<() => void>(() => {})
  const pathname = usePathname()

  // Only turn on for devices with a real mouse/trackpad. Phones and tablets
  // (touch-only) keep their normal behaviour.
  // 📖 Learn: CSS interaction media features — (hover: hover) and (pointer: fine)
  useEffect(() => {
    const query = window.matchMedia("(hover: hover) and (pointer: fine)")
    const update = () => setEnabled(query.matches)
    update()
    query.addEventListener("change", update)
    return () => query.removeEventListener("change", update)
  }, [])

  useEffect(() => {
    if (!enabled || !cursorRef.current || !glareRef.current || !lensRef.current) return
    const engine = createCursorEngine(cursorRef.current, glareRef.current, lensRef.current)
    markDirtyRef.current = engine.markDirty
    return () => {
      engine.destroy()
      markDirtyRef.current = () => {}
    }
  }, [enabled])

  // After client-side navigation the page changes under a still mouse, so
  // re-check what the pointer is over.
  useEffect(() => {
    markDirtyRef.current()
  }, [pathname])

  if (!enabled) return null
  return (
    <>
      <div ref={glareRef} className="ipad-cursor-glare" aria-hidden="true" />
      <div ref={lensRef} className="ipad-cursor-lens" aria-hidden="true" />
      <div ref={cursorRef} className="ipad-cursor" aria-hidden="true" />
    </>
  )
}
