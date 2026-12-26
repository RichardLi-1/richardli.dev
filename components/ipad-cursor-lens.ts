/* ──────────────────────────────────────────────────────────────────────────
 * Liquid glass for the pointer dot (used by components/ipad-cursor.tsx)
 *
 * The dot is a small bead of glass: what's under it is magnified a little and
 * bent at its rim, the way Apple's Liquid Glass bends the page at its edges.
 *
 * How (the same recipe Glisse, the site's glass library, uses for its glass):
 *   1. Draw a "displacement map" once, on a canvas: a picture where each pixel's
 *      red and green say how far to shift the page horizontally and vertically
 *      at that spot. 128 means "don't move"; lower or higher pulls from one side.
 *   2. Put it in an SVG <filter>: <feImage> loads the picture, <feDisplacementMap>
 *      moves the page's pixels by it.
 *   3. Point the dot's CSS `backdrop-filter` at that filter: url(#id). The browser
 *      then bends whatever is behind the dot, live, every frame, on the GPU.
 *
 * Only Chromium (Chrome, Edge, Arc, Opera…) runs SVG filters in backdrop-filter.
 * Safari and Firefox ignore url() there, so they get frosted glass instead (see
 * .ipad-cursor-lens in app/globals.css). Glisse makes the same call, the same way.
 *
 * 📖 Learn: SVG feDisplacementMap, CSS backdrop-filter, Snell's law (refraction)
 * ────────────────────────────────────────────────────────────────────────── */

export const LENS_FILTER_ID = "ipad-cursor-refraction"

// How strong the glass is. All in CSS px for a 20px bead.
const MAGNIFY = 1.12 // the middle shows the page this much bigger, like looking through a drop of water
const RIM_PULL = 3.2 // at the very rim, the page is pulled in from this far inside (the bent edge)
const BEZEL_SHARE = 0.5 // the outer half of the radius is the curved "bezel" that bends; the middle is flat-ish
// Colour fringing at the rim (chromatic dispersion): red bends a little more than
// green, blue a little less, so edges get a faint rainbow. Glisse's lens uses these.
const DISPERSION = { r: 1.035, g: 1, b: 0.965 }

/**
 * True where SVG filters work in backdrop-filter. Glisse checks the same way
 * (refractsBackdrop): there's no feature test for it, because Safari and Firefox
 * *parse* backdrop-filter: url(#x) fine, they just draw nothing.
 * Note "Chrome/" (not "CriOS/"): Chrome on iPhone/iPad is WebKit underneath.
 */
export function browserRefractsBackdrop(): boolean {
  return /Chrom(?:e|ium)\//.test(navigator.userAgent)
}

/**
 * How much a ray is bent at a point on the bezel, from 0 (flat middle) to 1 (rim).
 * Glisse's bezel profile: the glass surface curves down towards the rim as
 * (1 - (1 - t)^4)^(1/4), and the bend is worked out with Snell's law for glass
 * (refractive index 1.5). t = 0 at the rim, 1 where the bezel meets the flat middle.
 * Precomputed into a table, then normalised so the strongest bend is 1.
 */
const BEZEL_PROFILE: number[] = (() => {
  const samples: number[] = []
  let strongest = 0
  for (let i = 0; i < 128; i++) {
    const t = Math.max(0.004, i / 127)
    const surface = (1 - (1 - t) ** 4) ** 0.25 // height of the glass surface
    const incident = Math.atan((1 - t) ** 3 / surface ** 3) // angle of the light hitting it
    const refracted = Math.asin(Math.sin(incident) / 1.5) // Snell's law: sin(in) = 1.5 × sin(out)
    const bend = Math.tan(incident - refracted) * (0.6 + surface)
    samples.push(bend)
    strongest = Math.max(strongest, bend)
  }
  return samples.map((bend) => bend / strongest)
})()

function bezelBend(t: number): number {
  const index = Math.round(Math.min(1, Math.max(0, t)) * (BEZEL_PROFILE.length - 1))
  return BEZEL_PROFILE[index]
}

/**
 * Draws the displacement map for a round bead `size` px across.
 * Returns the picture (as a data: URL) and the filter `scale` to use with it.
 * 📖 Learn: canvas ImageData (writing pixels directly), data: URLs
 */
function drawMap(size: number, density: number): { url: string; scale: number } {
  const pixels = Math.round(size * density)
  const canvas = document.createElement("canvas")
  canvas.width = pixels
  canvas.height = pixels
  const context = canvas.getContext("2d")!
  const image = context.createImageData(pixels, pixels)

  const radius = size / 2
  const bezelWidth = radius * BEZEL_SHARE
  const magnifyPull = 1 - 1 / MAGNIFY // to magnify by M, sample from (1 - 1/M) of the way to the centre
  // The largest pull anywhere is at the rim. The filter's `scale` must cover it:
  // a byte can only say "up to half of scale" either way.
  const largestPull = magnifyPull * radius + RIM_PULL
  const scale = largestPull * 2 * 1.02 // 2% headroom so the rim never clips at 0 or 255

  for (let row = 0; row < pixels; row++) {
    for (let column = 0; column < pixels; column++) {
      // This pixel's position from the bead's centre, in CSS px
      const dx = (column + 0.5) / density - radius
      const dy = (row + 0.5) / density - radius
      const distance = Math.hypot(dx, dy)
      let pullX = 0
      let pullY = 0
      if (distance < radius && distance > 0) {
        // Every pull points inwards, toward the centre: showing the page from closer to
        // the middle is what makes it look magnified and curled in at the edge.
        const fromRim = radius - distance
        const inward = magnifyPull * distance + RIM_PULL * bezelBend(fromRim / bezelWidth)
        pullX = (-dx / distance) * inward
        pullY = (-dy / distance) * inward
      }
      // feDisplacementMap reads the page at: here + scale × (colour / 255 − 0.5).
      // So colour = 128 + pull / scale × 255.
      const i = (row * pixels + column) * 4
      image.data[i] = Math.round(127.5 + (pullX / scale) * 255) // red: horizontal pull
      image.data[i + 1] = Math.round(127.5 + (pullY / scale) * 255) // green: vertical pull
      image.data[i + 2] = 128
      image.data[i + 3] = 255
    }
  }
  context.putImageData(image, 0, 0)
  return { url: canvas.toDataURL(), scale }
}

/**
 * Adds the bead's SVG filter to the page (once) and returns a function that removes it.
 * The filter: load the map, then bend the page three times, once per colour channel
 * with slightly different strengths, and add the three channels back together.
 */
export function installLensFilter(size: number): () => void {
  const SVG_NS = "http://www.w3.org/2000/svg"
  const make = (name: string, attributes: Record<string, string | number>) => {
    const element = document.createElementNS(SVG_NS, name)
    for (const [key, value] of Object.entries(attributes)) element.setAttribute(key, String(value))
    return element
  }

  // Twice the screen's pixel density at most: plenty for a 20px bead, and a small picture
  const density = Math.min(window.devicePixelRatio || 1, 2)
  const { url, scale } = drawMap(size, density)

  // A hidden, zero-size <svg> just to hold the filter
  const holder = make("svg", { width: 0, height: 0, "aria-hidden": "true" })
  holder.style.cssText = "position:absolute;width:0;height:0;pointer-events:none"
  // userSpaceOnUse: x/y/width/height below are CSS px from the bead's top-left corner.
  // color-interpolation-filters sRGB: shift the colours as they are, without converting
  // to linear light first (which would subtly change them).
  const filter = make("filter", {
    id: LENS_FILTER_ID,
    x: 0,
    y: 0,
    width: size,
    height: size,
    filterUnits: "userSpaceOnUse",
    primitiveUnits: "userSpaceOnUse",
    "color-interpolation-filters": "sRGB",
  })
  filter.append(make("feImage", { href: url, x: 0, y: 0, width: size, height: size, preserveAspectRatio: "none", result: "map" }))

  // One bend per colour. The colour matrix then keeps just that colour (and alpha).
  const keepOnly = {
    r: "1 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 1 0",
    g: "0 0 0 0 0  0 1 0 0 0  0 0 0 0 0  0 0 0 1 0",
    b: "0 0 0 0 0  0 0 0 0 0  0 0 1 0 0  0 0 0 1 0",
  }
  for (const channel of ["r", "g", "b"] as const) {
    filter.append(
      make("feDisplacementMap", {
        in: "SourceGraphic", // in a backdrop-filter, this is the page behind the bead
        in2: "map",
        scale: scale * DISPERSION[channel],
        xChannelSelector: "R",
        yChannelSelector: "G",
        result: `${channel}-bent`,
      }),
      make("feColorMatrix", { in: `${channel}-bent`, type: "matrix", values: keepOnly[channel], result: channel }),
    )
  }
  // Add red + green, then + blue (arithmetic: result = k2 × in + k3 × in2)
  filter.append(
    make("feComposite", { in: "r", in2: "g", operator: "arithmetic", k2: 1, k3: 1, result: "rg" }),
    make("feComposite", { in: "rg", in2: "b", operator: "arithmetic", k2: 1, k3: 1 }),
  )

  holder.append(filter)
  document.body.append(holder)
  return () => holder.remove()
}
