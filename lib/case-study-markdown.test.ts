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
stats:
  - one
  - two
links:
  - Site | https://example.com
---

## Results {#early-results}

### A subheading

First line
continues here.

![Alt](/images/a.png "A caption")

- item one
- item [two](/x)

> Quoted
> — Someone

::icon[Logo](/images/logo.svg) Beside an icon.

::note Coming soon.

::custom amd-falling-words

\\- not a list
`
  const study = parseCaseStudy("demo", md)
  const blocks = study.sections[0].blocks

  it("reads the header", () => {
    expect(study.title).toBe("Demo")
    expect(study.details?.stats).toEqual(["one", "two"])
    expect(study.details?.links).toEqual([{ label: "Site", href: "https://example.com" }])
  })

  it("uses an explicit anchor when there is one", () => {
    expect(study.sections[0]).toMatchObject({ id: "early-results", title: "Results" })
  })

  it("reads every block type", () => {
    expect(blocks.map((b) => b.type)).toEqual(["subheading", "paragraph", "image", "list", "quote", "paragraph", "note", "custom", "paragraph"])
    expect(blocks[1]).toMatchObject({ text: "First line continues here." })
    expect(blocks[2]).toMatchObject({ image: { src: "/images/a.png", alt: "Alt" }, caption: "A caption" })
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
