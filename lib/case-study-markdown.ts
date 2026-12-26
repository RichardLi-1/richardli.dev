// Reads and writes case study Markdown files (content/case-studies/<id>.md).
//
// The format is ordinary Markdown with a few fixed shapes, so it reads well on GitHub and
// in any editor, and the case study editor can turn it into blocks and back without
// losing anything (lib/case-study-markdown.test.ts checks that round trip).
//
//   ---                                   ← the header: one "key: value" per line
//   title: Transit Planner
//   page-title: Transit Planner          ← optional: the browser tab's title, if not the same as title
//   noindex: true                        ← optional: search engines skip the page (while it's unfinished)
//   subtitle: Web App, 2026
//   logo: /images/projects/x/logo.png     ← a small logo beside the title
//   logo-alt: X logo
//   link: Website | https://…             ← icons beside the title (a list works too)
//   hero: /videos/demo.mov                ← an image or a video (by its file type)
//   hero-alt: The app's map view
//   hero-poster: /images/demo.jpg         ← videos: a still to show while loading
//   hero-dark: /images/x-dark.webp        ← images: a dark-mode version
//   hero-custom: amd-horizon              ← or a hand-coded banner instead
//   hero-aspect: 16/9                     ← crop the banner to this shape (left out: show it whole)
//   below-banner: transitplanner-award    ← a custom block between the banner and the details
//   details:                              ← the collapsible details, in order
//     - Timeline: Feb 2026
//     - Team: [Fiona Fang](https://…)     ← the same label again adds another line
//     - Team: Evan Yang
//   mission: The big line under the details.
//   ---
//
//   ## Origins                            ← a section: its heading, and a side nav entry
//   ## Results {#early-results}           ← …with its own anchor, when it differs from the title
//   ### No new tool to learn              ← a subheading inside a section
//   A paragraph. **bold**, `code` and [links](https://…) all work inside text.
//   ![Alt text](/images/x.jpg "Caption")  ← an image on its own line
//   ![Alt](/images/x-light.webp){dark=/images/x-dark.webp}
//   ::video[What it shows](/videos/x.mov "Caption"){poster=/images/x.jpg}
//   ::embed[Demo video](https://www.youtube-nocookie.com/embed/…)
//   - a list item
//   1. a numbered list item               ← any number works when reading; written back as 1, 2, 3…
//   > A quote
//   > — Who said it
//   ```ts                                 ← code, as in any Markdown
//   const answer = 42
//   ```
//   ::icon[Cyclic logo](/images/cyclic.svg) A paragraph with a small image beside it.
//   ::note More details coming soon.      ← a quieter line
//   ::custom amd-falling-words            ← a hand-coded piece (components/case-study-custom-blocks.tsx)
//
// Hand-written rather than a full Markdown library: the format is small and fixed, and
// reading and writing it with the same code is what makes the round trip exact.
import { type Block, type CaseStudy, type Detail, type Img, isVideoFile, newId, slugify } from "./case-study"

// ── Shared bits ──────────────────────────────────────────────────────────────

/** "label | https://…" ↔ { label, href }. The last " | " splits them, so labels may contain "|". */
function splitLink(value: string): { label: string; href: string } {
  const at = value.lastIndexOf(" | ")
  return at === -1 ? { label: "", href: value.trim() } : { label: value.slice(0, at).trim(), href: value.slice(at + 3).trim() }
}
const joinLink = (link: { label: string; href: string }) => (link.label ? `${link.label} | ${link.href}` : link.href)

/** Header values and block lines live on one line, so line breaks typed in the editor become spaces. */
const oneLine = (text: string) => text.replace(/\s*\n\s*/g, " ").trim()

/** "{dark=/a.webp poster=/b.jpg}" ↔ { dark: "/a.webp", poster: "/b.jpg" } */
function readAttrs(attrs: string | undefined): Record<string, string> {
  const out: Record<string, string> = {}
  for (const match of (attrs ?? "").matchAll(/(\w+)=(\S+)/g)) out[match[1]] = match[2]
  return out
}
function writeAttrs(attrs: Record<string, string | undefined>): string {
  const parts = Object.entries(attrs).filter(([, v]) => v).map(([k, v]) => `${k}=${v}`)
  return parts.length ? `{${parts.join(" ")}}` : ""
}

const img = (src: string, alt: string, dark?: string): Img => ({ src, alt, width: 0, height: 0, ...(dark ? { dark } : {}) })

// ── Header ───────────────────────────────────────────────────────────────────

function readHeader(lines: string[]): Record<string, string | string[]> {
  const header: Record<string, string | string[]> = {}
  let listKey: string | null = null
  for (const line of lines) {
    const item = line.match(/^\s+- (.*)$/)
    if (item && listKey) {
      ;(header[listKey] as string[]).push(item[1].trim())
      continue
    }
    const pair = line.match(/^([a-z-]+):\s*(.*)$/)
    if (!pair) continue
    const [, key, value] = pair
    if (value === "") {
      header[key] = [] // "details:" with the items on the lines below
      listKey = key
    } else {
      header[key] = value.trim()
      listKey = null
    }
  }
  return header
}

/** "- Team: Fiona" lines → details. A label repeated right after itself adds a line to it. */
function readDetails(items: string[]): Detail[] {
  const details: Detail[] = []
  for (const item of items) {
    const at = item.indexOf(": ")
    if (at <= 0) continue
    const label = item.slice(0, at).trim()
    const line = item.slice(at + 2).trim()
    const last = details.at(-1)
    if (last?.label === label) last.lines.push(line)
    else details.push({ label, lines: [line] })
  }
  return details
}

// ── Body ─────────────────────────────────────────────────────────────────────

const ATTRS = String.raw`(?:\{([^}]*)\})?`
const IMAGE_LINE = new RegExp(String.raw`^!\[([^\]]*)\]\((\S+?)(?:\s+"([^"]*)")?\)${ATTRS}$`) // ![alt](src "caption"){dark=…}
const VIDEO_LINE = new RegExp(String.raw`^::video\[([^\]]*)\]\((\S+?)(?:\s+"([^"]*)")?\)${ATTRS}$`)
const EMBED_LINE = /^::embed\[([^\]]*)\]\((\S+?)\)$/
const ICON_LINE = /^::icon\[([^\]]*)\]\((\S+?)\)\s+(.*)$/ // ::icon[alt](src) text

/** A line that starts like a block would be read as one, so plain text that does gets a "\" in front. */
const STARTS_LIKE_BLOCK = /^(#|- |\d+\. |> |!\[|::|\\|```)/

/** "1. " (or "12. ") at the start of a line: an item of a numbered list. */
const NUMBERED_ITEM = /^\d+\. /

/** Turns one section's lines into blocks. Blank lines separate blocks. */
function readBlocks(lines: string[]): Block[] {
  const blocks: Block[] = []
  let i = 0
  while (i < lines.length) {
    const line = lines[i]
    if (!line.trim()) {
      i++
      continue
    }
    // Lines that belong together: a list, a quote, or the lines of one paragraph
    const take = (keep: (l: string) => boolean) => {
      const group: string[] = []
      while (i < lines.length && lines[i].trim() && keep(lines[i])) group.push(lines[i++])
      return group
    }
    const id = newId()
    let m: RegExpMatchArray | null
    if (line.startsWith("```")) {
      // Code keeps every line as typed, blank ones included, up to the closing ```
      const language = line.slice(3).trim()
      const code: string[] = []
      i++
      while (i < lines.length && !lines[i].startsWith("```")) code.push(lines[i++])
      i++ // the closing ```
      blocks.push({ id, type: "code", language, code: code.join("\n") })
    } else if (line.startsWith("### ")) {
      blocks.push({ id, type: "subheading", text: line.slice(4).trim() })
      i++
    } else if ((m = line.match(IMAGE_LINE))) {
      const attrs = readAttrs(m[4])
      blocks.push({ id, type: "image", image: img(m[2], m[1], attrs.dark), ...(m[3] ? { caption: m[3] } : {}) })
      i++
    } else if ((m = line.match(VIDEO_LINE))) {
      const attrs = readAttrs(m[4])
      blocks.push({ id, type: "video", video: { src: m[2], label: m[1], ...(attrs.poster ? { poster: attrs.poster } : {}) }, ...(m[3] ? { caption: m[3] } : {}) })
      i++
    } else if ((m = line.match(EMBED_LINE))) {
      blocks.push({ id, type: "embed", title: m[1], src: m[2] })
      i++
    } else if ((m = line.match(ICON_LINE))) {
      blocks.push({ id, type: "paragraph", icon: img(m[2], m[1]), text: m[3].trim() })
      i++
    } else if (line.startsWith("::note ")) {
      blocks.push({ id, type: "note", text: line.slice(7).trim() })
      i++
    } else if (line.startsWith("::custom ")) {
      blocks.push({ id, type: "custom", name: line.slice(9).trim() })
      i++
    } else if (line.startsWith("- ")) {
      blocks.push({ id, type: "list", items: take((l) => l.startsWith("- ")).map((l) => l.slice(2).trim()) })
    } else if (NUMBERED_ITEM.test(line)) {
      // The numbers typed don't matter, as in Markdown: the page counts 1, 2, 3 itself
      const items = take((l) => NUMBERED_ITEM.test(l)).map((l) => l.replace(NUMBERED_ITEM, "").trim())
      blocks.push({ id, type: "list", items, ordered: true })
    } else if (line.startsWith("> ") || line === ">") {
      const quoted = take((l) => l.startsWith(">")).map((l) => l.replace(/^> ?/, ""))
      const last = quoted.at(-1) ?? ""
      const by = last.startsWith("— ") ? last.slice(2).trim() : undefined
      const text = (by ? quoted.slice(0, -1) : quoted).join(" ").trim()
      blocks.push({ id, type: "quote", text, ...(by ? { by } : {}) })
    } else {
      // A paragraph: every line up to the next blank one, joined with spaces as Markdown does
      const text = take(() => true).map((l) => l.trim()).join(" ")
      blocks.push({ id, type: "paragraph", text: text.startsWith("\\") ? text.slice(1) : text })
    }
  }
  return blocks
}

// ── Reading ──────────────────────────────────────────────────────────────────

/**
 * Turns a case study file into a CaseStudy. Lenient: an unrecognised line becomes a
 * paragraph rather than an error. Pass the result through checkCaseStudy before trusting it.
 */
export function parseCaseStudy(id: string, markdown: string): CaseStudy {
  const lines = markdown.replace(/\r\n?/g, "\n").split("\n")
  let headerLines: string[] = []
  let bodyStart = 0
  if (lines[0] === "---") {
    const end = lines.indexOf("---", 1)
    if (end !== -1) {
      headerLines = lines.slice(1, end)
      bodyStart = end + 1
    }
  }
  const h = readHeader(headerLines)
  const str = (key: string) => (typeof h[key] === "string" ? (h[key] as string) : undefined)
  const list = (key: string) => (Array.isArray(h[key]) ? (h[key] as string[]) : typeof h[key] === "string" ? [h[key] as string] : [])

  // Split the body at "## " headings (not ones inside a code block). Anything before the
  // first heading is ignored by design: every block belongs to a section, so the side nav
  // can list them all.
  const sections: CaseStudy["sections"] = []
  let current: { title: string; id: string; lines: string[] } | null = null
  let inCode = false
  const flush = () => {
    if (current) sections.push({ id: current.id, title: current.title, blocks: readBlocks(current.lines) })
  }
  for (const line of lines.slice(bodyStart)) {
    if (line.startsWith("```")) inCode = !inCode
    const heading = inCode ? null : line.match(/^## (.*?)(?:\s+\{#([a-z0-9-]+)\})?\s*$/)
    if (heading) {
      flush()
      current = { title: heading[1].trim(), id: heading[2] ?? slugify(heading[1]), lines: [] }
    } else if (current) {
      current.lines.push(line)
    }
  }
  flush()

  const study: CaseStudy = { id, title: str("title") ?? id, sections }
  if (str("page-title")) study.pageTitle = str("page-title")
  if (str("subtitle")) study.subtitle = str("subtitle")
  if (str("description")) study.description = str("description")
  if (str("noindex") === "true") study.noindex = true
  if (list("link").length) study.titleLinks = list("link").map(splitLink)
  const hero = str("hero")
  if (hero) {
    study.hero = isVideoFile(hero)
      ? { kind: "video", src: hero, label: str("hero-alt") ?? "", ...(str("hero-poster") ? { poster: str("hero-poster") } : {}) }
      : img(hero, str("hero-alt") ?? "", str("hero-dark"))
  }
  if (str("hero-custom")) study.heroCustom = str("hero-custom")
  if (str("hero-aspect")) study.heroAspect = str("hero-aspect")
  if (str("below-banner")) study.belowBanner = str("below-banner")
  if (str("logo")) study.logo = img(str("logo")!, str("logo-alt") ?? "")
  if (list("details").length) study.details = readDetails(list("details"))
  if (str("mission")) study.mission = str("mission")
  return study
}

// ── Writing ──────────────────────────────────────────────────────────────────

function writeBlock(block: Block): string {
  const safe = (text: string) => (STARTS_LIKE_BLOCK.test(text) ? `\\${text}` : text)
  const caption = (c?: string) => (c ? ` "${oneLine(c).replace(/"/g, "'")}"` : "")
  switch (block.type) {
    case "paragraph":
      return block.icon ? `::icon[${block.icon.alt}](${block.icon.src}) ${oneLine(block.text)}` : safe(oneLine(block.text))
    case "subheading": return `### ${oneLine(block.text)}`
    case "image": return `![${oneLine(block.image.alt)}](${block.image.src}${caption(block.caption)})${writeAttrs({ dark: block.image.dark })}`
    case "video": return `::video[${oneLine(block.video.label)}](${block.video.src}${caption(block.caption)})${writeAttrs({ poster: block.video.poster })}`
    case "embed": return `::embed[${oneLine(block.title)}](${block.src})`
    case "code": return `\`\`\`${block.language.trim()}\n${block.code.replace(/\n```/g, "\n` ``")}\n\`\`\``
    case "list": {
      const marker = (n: number) => (block.ordered ? `${n + 1}. ` : "- ")
      return block.items.map((item, n) => `${marker(n)}${oneLine(item)}`).join("\n")
    }
    case "quote": return [`> ${oneLine(block.text)}`, ...(block.by ? [`> — ${oneLine(block.by)}`] : [])].join("\n")
    case "note": return `::note ${oneLine(block.text)}`
    case "custom": return `::custom ${block.name.trim()}`
  }
}

/** An image, video or YouTube block that doesn't point at anything yet. */
const isEmptyMedia = (b: Block) =>
  (b.type === "image" && !b.image.src.trim()) || (b.type === "video" && !b.video.src.trim()) || (b.type === "embed" && !b.src.trim())

/** Turns a CaseStudy back into its Markdown file. Always the same output for the same study. */
export function toMarkdown(study: CaseStudy): string {
  const header: string[] = []
  const put = (key: string, value: string | undefined) => {
    if (value?.trim()) header.push(`${key}: ${oneLine(value)}`)
  }
  const putList = (key: string, items: string[]) => {
    const kept = items.map(oneLine).filter(Boolean)
    if (kept.length) header.push(`${key}:`, ...kept.map((item) => `  - ${item}`))
  }
  put("title", study.title)
  put("page-title", study.pageTitle)
  put("subtitle", study.subtitle)
  if (study.logo?.src) {
    put("logo", study.logo.src)
    put("logo-alt", study.logo.alt)
  }
  put("description", study.description)
  if (study.noindex) header.push("noindex: true")
  const links = (study.titleLinks ?? []).filter((l) => l.href)
  if (links.length === 1) put("link", joinLink(links[0]))
  else putList("link", links.map(joinLink))
  if (study.hero?.src) {
    put("hero", study.hero.src)
    if ("kind" in study.hero) {
      put("hero-alt", study.hero.label)
      put("hero-poster", study.hero.poster)
    } else {
      put("hero-alt", study.hero.alt)
      put("hero-dark", study.hero.dark)
    }
  }
  put("hero-custom", study.heroCustom)
  put("hero-aspect", study.heroAspect)
  put("below-banner", study.belowBanner)
  putList("details", (study.details ?? []).flatMap((d) => d.lines.map(oneLine).filter(Boolean).map((line) => `${oneLine(d.label)}: ${line}`)))
  put("mission", study.mission)

  const body = study.sections.map((section) => {
    const anchor = section.id === slugify(section.title) ? "" : ` {#${section.id}}`
    // An image, video or YouTube block with nothing chosen yet is a placeholder: it isn't
    // written. As "![]()" it would read back as a paragraph with an empty link, which the
    // safety check rightly refuses, so a half-made block blocked "Save draft".
    const blocks = section.blocks.filter((b) => !isEmptyMedia(b)).map(writeBlock).filter(Boolean)
    return [`## ${oneLine(section.title)}${anchor}`, ...blocks].join("\n\n")
  })
  return `---\n${header.join("\n")}\n---\n\n${body.join("\n\n")}\n`
}
