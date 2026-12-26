import { describe, expect, it } from "vitest"
import {
  canShowHdrGlow,
  MIN_CHROMIUM,
  MIN_SAFARI,
  readSafari,
  SAFARI_ON_IPHONE_AND_IPAD,
  SAFARI_ON_MAC,
  type HdrFacts,
  type SafariFacts,
} from "./hdr-support"

const macChrome: HdrFacts = {
  hdrScreen: true,
  brands: [{ brand: "Not_A Brand", version: "99" }, { brand: "Chromium", version: String(MIN_CHROMIUM) }],
  platform: "macOS",
  mobile: false,
  memoryGB: 8,
  wantsPlainer: false,
  safari: null,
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

// What Safari's facts look like in each case. In Safari, navigator.userAgentData doesn't
// exist, so brands and platform are empty and the memory is unknown.
const iPhoneSafari: SafariFacts = { version: MIN_SAFARI, touch: true, hdrImages: true }
const safariFacts = (safari: SafariFacts): HdrFacts => ({
  hdrScreen: true,
  brands: [],
  platform: "",
  mobile: false,
  memoryGB: undefined,
  wantsPlainer: false,
  safari,
})

describe("canShowHdrGlow in Safari", () => {
  it("follows the iPhone and iPad switch on a current iPhone with HDR images on", () => {
    expect(canShowHdrGlow(safariFacts(iPhoneSafari))).toBe(SAFARI_ON_IPHONE_AND_IPAD)
  })

  it("follows the Mac switch on a Mac", () => {
    expect(canShowHdrGlow(safariFacts({ ...iPhoneSafari, touch: false }))).toBe(SAFARI_ON_MAC)
  })

  it.each<[string, Partial<SafariFacts>]>([
    ["Safari 26.1, which draws HDR in CSS backgrounds as plain white", { version: MIN_SAFARI - 1 }],
    ["a version that isn't a number", { version: NaN }],
    ["WebKit's HDR images switch off (on a Mac, macOS older than 26)", { hdrImages: false }],
  ])("stays off for %s", (_name, change) => {
    expect(canShowHdrGlow(safariFacts({ ...iPhoneSafari, ...change }))).toBe(false)
  })

  it.each<[string, Partial<HdrFacts>]>([
    ["an ordinary screen (or Low Power Mode, if it turns HDR off)", { hdrScreen: false }],
    ["someone who asked for a plainer look", { wantsPlainer: true }],
  ])("stays off for %s", (_name, change) => {
    expect(canShowHdrGlow({ ...safariFacts(iPhoneSafari), ...change })).toBe(false)
  })
})

// Real user agent strings (the version numbers changed where noted)
const UA = {
  // From Safari 26.0.1 on this Mac (macOS 15). The Mac version in it is frozen at 10_15_7.
  macSafari26: "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.0.1 Safari/605.1.15",
  // iOS 26 and newer freeze the iOS version at 18_6 too
  iPhoneSafari27: "Mozilla/5.0 (iPhone; CPU iPhone OS 18_6 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/27.3 Mobile/15E148 Safari/604.1",
  // An iPad asking for desktop sites (the default): looks like a Mac
  iPadDesktop27: "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/27.3 Safari/605.1.15",
  iPadMobile27: "Mozilla/5.0 (iPad; CPU OS 18_6 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/27.3 Mobile/15E148 Safari/604.1",
  macChrome: "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/157.0.0.0 Safari/537.36",
  macEdge: "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/158.0.0.0 Safari/537.36 Edg/158.0.4370.61",
  macFirefox: "Mozilla/5.0 (Macintosh; Intel Mac OS X 10.15; rv:146.0) Gecko/20100101 Firefox/146.0",
  iPhoneChrome: "Mozilla/5.0 (iPhone; CPU iPhone OS 18_6 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/143.0.7499.92 Mobile/15E148 Safari/604.1",
  iPhoneFirefox: "Mozilla/5.0 (iPhone; CPU iPhone OS 18_6 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) FxiOS/146.0 Mobile/15E148 Safari/605.1.15",
  iPhoneGoogleApp: "Mozilla/5.0 (iPhone; CPU iPhone OS 18_6 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) GSA/396.0.0 Mobile/15E148 Safari/604.1",
  iPhoneDuckDuckGo: "Mozilla/5.0 (iPhone; CPU iPhone OS 18_6 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.6 Mobile/15E148 DuckDuckGo/7 Safari/605.1.15",
  // An app's built-in web view (here Instagram's): no "Version/" or "Safari/"
  iPhoneInAppBrowser: "Mozilla/5.0 (iPhone; CPU iPhone OS 18_6 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 Instagram 400.0.0.0",
  androidChrome: "Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Mobile Safari/537.36",
}

describe("readSafari", () => {
  it("reads Safari on a Mac", () => {
    expect(readSafari(UA.macSafari26, 0, false)).toEqual({ version: 2600, touch: false, hdrImages: false })
  })

  it("reads Safari on an iPhone", () => {
    expect(readSafari(UA.iPhoneSafari27, 5, true)).toEqual({ version: 2703, touch: true, hdrImages: true })
  })

  it("tells an iPad asking for desktop sites from a Mac by its touchscreen", () => {
    expect(readSafari(UA.iPadDesktop27, 5, true)).toEqual({ version: 2703, touch: true, hdrImages: true })
    expect(readSafari(UA.iPadDesktop27, 0, true)?.touch).toBe(false) // the same string from a Mac
  })

  it("reads Safari on an iPad asking for mobile sites", () => {
    expect(readSafari(UA.iPadMobile27, 5, true)?.touch).toBe(true)
  })

  it.each(["macChrome", "macEdge", "macFirefox", "iPhoneChrome", "iPhoneFirefox", "iPhoneGoogleApp", "iPhoneDuckDuckGo", "iPhoneInAppBrowser", "androidChrome"] as const)(
    "says %s isn't Safari",
    (name) => {
      expect(readSafari(UA[name], 5, true)).toBeNull()
    },
  )
})

describe("Safari 26.2 and newer (iOS 26.2)", () => {
  const iOS262 = "Mozilla/5.0 (iPhone; CPU iPhone OS 26_2 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.2 Mobile/15E148 Safari/604.1"
  const iOS261 = iOS262.replace("Version/26.2", "Version/26.1")
  it("reads the minor version", () => {
    expect(readSafari(iOS262, 5, true)?.version).toBe(2602)
    expect(readSafari(iOS261, 5, true)?.version).toBe(2601)
  })
  it("allows 26.2 on an iPhone, not 26.1", () => {
    expect(canShowHdrGlow(safariFacts(readSafari(iOS262, 5, true)!))).toBe(SAFARI_ON_IPHONE_AND_IPAD)
    expect(canShowHdrGlow(safariFacts(readSafari(iOS261, 5, true)!))).toBe(false)
  })
})
