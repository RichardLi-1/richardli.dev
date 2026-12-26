import { readFileSync, readdirSync } from "node:fs"
import path from "node:path"
import { describe, expect, it } from "vitest"
import { checkCaseStudy, type CaseStudy } from "./case-study"
import { parseCaseStudy, toMarkdown } from "./case-study-markdown"

const DIR = path.join(process.cwd(), "content/case-studies")
const files = readdirSync(DIR).filter((f) => f.endsWith(".md"))

/** Block ids are made up fresh on every read, so leave them out when comparing. */
const withoutIds = (study: CaseStudy) =>
  JSON.parse(JSON.stringify(study, (key, value) => (key === "id" && typeof value === "string" && value.length === 8 ? undefined : value)))

describe.each(files)("content/case-studies/%s", (file) => {
  const markdown = readFileSync(path.join(DIR, file), "utf8")
  const study = parseCaseStudy(file.replace(/\.md$/, ""), markdown)

  it("passes the safety checks", () => {
    expect(() => checkCaseStudy(study)).not.toThrow()
  })

  it("is written back exactly as it was read", () => {
    expect(toMarkdown(study)).toBe(markdown)
  })
})

describe("parseCaseStudy", () => {
  const md = `---
title: Demo
subtitle: Web App, 2026
link:
  - Website | https://example.com
  - GitHub | https://github.com/x/y
logo: /images/logo.png
logo-alt: Demo logo
hero: /videos/demo.mov
hero-alt: The demo
hero-poster: /images/demo.jpg
hero-aspect: 16/9
below-banner: demo-award
details:
  - Timeline: Feb 2026
  - Team: [Fiona Fang](https://example.com/f)
  - Team: Evan Yang
---

## Results {#early-results}

### A subheading

First line
continues here.

![Alt](/images/a.png "A caption"){dark=/images/a-dark.png}

- item one
- item [two](/x)

> Quoted
> — Someone

::icon[Logo](/images/logo.svg) Beside an icon.

::note Coming soon.

::custom amd-falling-words

\\- not a list

::video[Road snapping](/videos/road.mov "It snaps"){poster=/images/road.jpg}

::embed[Demo](https://www.youtube.com/embed/abc)

\`\`\`ts
const a = 1

## not a heading inside code
\`\`\`
`
  const study = parseCaseStudy("demo", md)
  const blocks = study.sections[0].blocks

  it("reads the header", () => {
    expect(study.subtitle).toBe("Web App, 2026")
    expect(study.logo).toMatchObject({ src: "/images/logo.png", alt: "Demo logo" })
    expect(study.heroAspect).toBe("16/9")
    expect(study.belowBanner).toBe("demo-award")
    expect(study.titleLinks).toEqual([{ label: "Website", href: "https://example.com" }, { label: "GitHub", href: "https://github.com/x/y" }])
    expect(study.hero).toEqual({ kind: "video", src: "/videos/demo.mov", label: "The demo", poster: "/images/demo.jpg" })
    expect(study.details).toEqual([
      { label: "Timeline", lines: ["Feb 2026"] },
      { label: "Team", lines: ["[Fiona Fang](https://example.com/f)", "Evan Yang"] },
    ])
  })

  it("doesn't start a section at a heading inside code", () => {
    expect(study.sections).toHaveLength(1)
  })

  it("uses an explicit anchor when there is one", () => {
    expect(study.sections[0]).toMatchObject({ id: "early-results", title: "Results" })
  })

  it("reads every block type", () => {
    expect(blocks.map((b) => b.type)).toEqual(["subheading", "paragraph", "image", "list", "quote", "paragraph", "note", "custom", "paragraph", "video", "embed", "code"])
    expect(blocks[1]).toMatchObject({ text: "First line continues here." })
    expect(blocks[2]).toMatchObject({ image: { src: "/images/a.png", alt: "Alt", dark: "/images/a-dark.png" }, caption: "A caption" })
    expect(blocks[9]).toMatchObject({ video: { src: "/videos/road.mov", label: "Road snapping", poster: "/images/road.jpg" }, caption: "It snaps" })
    expect(blocks[10]).toMatchObject({ src: "https://www.youtube.com/embed/abc", title: "Demo" })
    expect(blocks[11]).toMatchObject({ language: "ts", code: "const a = 1\n\n## not a heading inside code" })
    expect(blocks[4]).toMatchObject({ text: "Quoted", by: "Someone" })
    expect(blocks[5]).toMatchObject({ icon: { src: "/images/logo.svg" }, text: "Beside an icon." })
    expect(blocks[7]).toMatchObject({ name: "amd-falling-words" })
  })

  it("keeps text that only looks like a block as text", () => {
    expect(blocks[8]).toMatchObject({ type: "paragraph", text: "- not a list" })
    expect(toMarkdown(study)).toContain("\\- not a list")
  })

  it("survives a round trip", () => {
    expect(withoutIds(parseCaseStudy("demo", toMarkdown(study)))).toEqual(withoutIds(study))
  })
})

describe("numbered lists", () => {
  const md = `---
title: Numbers
---

## Steps

1. First
2. **Second**, in bold
7. Any number works when reading

- A bullet right after

\\3. Only looks like a numbered item
`
  const study = parseCaseStudy("numbers", md)
  const blocks = study.sections[0].blocks

  it("reads 1. lines as one numbered list, separate from bullets", () => {
    expect(blocks[0]).toMatchObject({ type: "list", ordered: true, items: ["First", "**Second**, in bold", "Any number works when reading"] })
    expect(blocks[1]).toMatchObject({ type: "list", items: ["A bullet right after"] })
    expect(blocks[1]).not.toHaveProperty("ordered")
  })

  it("keeps a paragraph that starts with a number and a dot as text", () => {
    expect(blocks[2]).toMatchObject({ type: "paragraph", text: "3. Only looks like a numbered item" })
  })

  it("writes the items back counting 1, 2, 3 and survives the safety checks", () => {
    const written = toMarkdown(study)
    expect(written).toContain("1. First\n2. **Second**, in bold\n3. Any number works when reading")
    expect(written).toContain("\\3. Only looks like a numbered item")
    expect(() => checkCaseStudy(study)).not.toThrow()
    expect(checkCaseStudy(JSON.parse(JSON.stringify(study))).sections[0].blocks[0]).toMatchObject({ ordered: true })
  })

  it("survives a round trip", () => {
    expect(withoutIds(parseCaseStudy("numbers", toMarkdown(study)))).toEqual(withoutIds(study))
  })
})

describe("page-title", () => {
  const study = parseCaseStudy("x", "---\ntitle: A long heading for the page\npage-title: Short tab\n---\n\n## One\n\nText\n")

  it("reads the browser tab title separately from the heading", () => {
    expect(study.title).toBe("A long heading for the page")
    expect(study.pageTitle).toBe("Short tab")
  })

  it("keeps it through the safety checks and a round trip", () => {
    expect(checkCaseStudy(JSON.parse(JSON.stringify(study))).pageTitle).toBe("Short tab")
    expect(toMarkdown(study)).toContain("title: A long heading for the page\npage-title: Short tab\n")
  })
})

describe("empty media blocks", () => {
  it("aren't written, so a half-made image can't block saving", () => {
    const study = parseCaseStudy("x", "---\ntitle: T\n---\n\n## One\n\nText\n")
    study.sections[0].blocks.push({ id: "a", type: "image", image: { src: "", alt: "", width: 0, height: 0 } })
    const md = toMarkdown(study)
    expect(md).not.toContain("![")
    expect(() => checkCaseStudy(parseCaseStudy("x", md))).not.toThrow()
  })
})

describe("noindex", () => {
  const md = "---\ntitle: Draft\ndescription: Not done yet\nnoindex: true\n---\n\n## One\n\nText\n"
  it("reads, keeps through the safety checks, and writes back", () => {
    const study = parseCaseStudy("x", md)
    expect(study.noindex).toBe(true)
    expect(checkCaseStudy(JSON.parse(JSON.stringify(study))).noindex).toBe(true)
    expect(toMarkdown(study)).toBe(md)
  })
  it("is left out when not set", () => {
    expect(toMarkdown(parseCaseStudy("x", "---\ntitle: Done\n---\n\n## One\n\nText\n"))).not.toContain("noindex")
  })
})
