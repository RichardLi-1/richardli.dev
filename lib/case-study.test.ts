import { describe, expect, it } from "vitest"
import { checkCaseStudy, isSafeHref, isSafeImageSrc, slugify } from "./case-study"

const minimal = { id: "demo", title: "Demo", sections: [{ id: "intro", title: "Intro", blocks: [] }] }

describe("checkCaseStudy", () => {
  it("accepts a minimal case study", () => {
    expect(checkCaseStudy(minimal)).toEqual(minimal)
  })

  it("drops empty optional fields instead of saving them", () => {
    const result = checkCaseStudy({ ...minimal, mission: "", details: [{ label: " ", lines: [] }] })
    expect(result).not.toHaveProperty("mission")
    expect(result).not.toHaveProperty("details")
  })

  it("drops fields it doesn't know about", () => {
    expect(checkCaseStudy({ ...minimal, sneaky: "<script>" })).not.toHaveProperty("sneaky")
  })

  it.each([
    ["an id that could escape the folder", { ...minimal, id: "../secrets" }],
    ["an id with capitals", { ...minimal, id: "Demo" }],
    ["two sections with the same id", { ...minimal, sections: [minimal.sections[0], minimal.sections[0]] }],
    ["an unknown block type", { ...minimal, sections: [{ id: "a", title: "A", blocks: [{ id: "b", type: "html", text: "<b>" }] }] }],
    ["a javascript: link in the details", { ...minimal, details: [{ label: "Links", lines: ["[x](javascript:alert(1))"] }] }],
    ["a javascript: link beside the title", { ...minimal, titleLinks: [{ label: "x", href: "javascript:alert(1)" }] }],
    ["an embed from an unknown site", { ...minimal, sections: [{ id: "a", title: "A", blocks: [{ id: "b", type: "embed", src: "https://evil.example/embed", title: "x" }] }] }],
    ["a video outside /public", { ...minimal, hero: { kind: "video", src: "/../x.mov", label: "" } }],
    ["a javascript: link inside a paragraph", { ...minimal, sections: [{ id: "a", title: "A", blocks: [{ id: "b", type: "paragraph", text: "[x](javascript:alert(1))" }] }] }],
    ["an image outside /public", { ...minimal, hero: { src: "/../../etc/passwd", alt: "", width: 1, height: 1 } }],
    ["a banner shape that isn't a shape", { ...minimal, heroAspect: "wide; color: red" }],
    ["a size that isn't a number", { ...minimal, hero: { src: "/a.png", alt: "", width: "big", height: 1 } }],
  ])("rejects %s", (_name, input) => {
    expect(() => checkCaseStudy(input)).toThrow()
  })

  it("says where the problem is", () => {
    expect(() => checkCaseStudy({ ...minimal, sections: [{ id: "a", title: "A", blocks: [{ id: "b", type: "list", items: [5] }] }] })).toThrow(
      "sections[0].blocks[0].items[0]",
    )
  })
})

describe("link and image checks", () => {
  it.each(["https://bpat.ca", "mailto:a@b.c", "/transitplanner"])("allows %s", (h) => expect(isSafeHref(h)).toBe(true))
  it.each(["javascript:alert(1)", "//evil.com", "data:text/html,x", "ftp://x"])("refuses %s", (h) => expect(isSafeHref(h)).toBe(false))
  it("allows images in /public and on https", () => {
    expect(isSafeImageSrc("/images/projects/bpat/logo.svg")).toBe(true)
    expect(isSafeImageSrc("https://example.com/a.png")).toBe(true)
    expect(isSafeImageSrc("/images/../../x")).toBe(false)
    expect(isSafeImageSrc("http://example.com/a.png")).toBe(false)
  })
})

describe("embeds", () => {
  it("allows YouTube and Vimeo players", () => {
    const study = checkCaseStudy({ ...minimal, sections: [{ id: "a", title: "A", blocks: [{ id: "b", type: "embed", src: "https://www.youtube-nocookie.com/embed/QwKGDm2bjHQ", title: "Demo" }] }] })
    expect(study.sections[0].blocks[0]).toMatchObject({ type: "embed" })
  })
})

describe("slugify", () => {
  it("makes addresses from titles", () => {
    expect(slugify("Early Results!")).toBe("early-results")
    expect(slugify("  Café  Déjà vu ")).toBe("cafe-deja-vu")
  })
})
