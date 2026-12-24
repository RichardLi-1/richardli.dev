import { describe, expect, it } from "vitest"
import { canShowHdrGlow, MIN_CHROMIUM, type HdrFacts } from "./hdr-support"

const macChrome: HdrFacts = {
  hdrScreen: true,
  brands: [{ brand: "Not_A Brand", version: "99" }, { brand: "Chromium", version: String(MIN_CHROMIUM) }],
  platform: "macOS",
  mobile: false,
  memoryGB: 8,
  wantsPlainer: false,
}

describe("canShowHdrGlow", () => {
  it("allows a current Chromium browser on a Mac with an HDR screen", () => {
    expect(canShowHdrGlow(macChrome)).toBe(true)
  })

  it.each<[string, Partial<HdrFacts>]>([
    ["an ordinary screen", { hdrScreen: false }],
    ["Safari and Firefox, which don't report brands", { brands: [], platform: "" }],
    ["an older Chromium", { brands: [{ brand: "Chromium", version: String(MIN_CHROMIUM - 1) }] }],
    ["a version that isn't a number", { brands: [{ brand: "Chromium", version: "" }] }],
    ["Windows", { platform: "Windows" }],
    ["a phone", { mobile: true }],
    ["a low-memory computer", { memoryGB: 4 }],
    ["someone who asked for a plainer look", { wantsPlainer: true }],
  ])("stays off for %s", (_name, change) => {
    expect(canShowHdrGlow({ ...macChrome, ...change })).toBe(false)
  })

  it("doesn't require the memory size, which browsers may withhold", () => {
    expect(canShowHdrGlow({ ...macChrome, memoryGB: undefined })).toBe(true)
  })
})
