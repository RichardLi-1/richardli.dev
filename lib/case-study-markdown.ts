// Reads and writes case study Markdown files (content/case-studies/<id>.md).
//
// The format is ordinary Markdown with a few fixed shapes, so it reads well on GitHub and
// in any editor, and the case study editor can turn it into blocks and back without
// losing anything (lib/case-study-markdown.test.ts checks that round trip).
//
//   ---                                   ← the header: one "key: value" per line
//   title: Modernizing engineering at BPAT
//   hero: /images/projects/bpat/hero.jpg
//   hero-alt: The bpat.ca homepage
//   stats:                                ← a list: one "- item" per line
//     - 0 GitHub accounts needed
//   ---
//
//   ## Origins                            ← a section: its heading, and a side nav entry
//   ## Results {#early-results}           ← …with its own anchor, when it differs from the title
//   ### No new tool to learn              ← a subheading inside a section
//   A paragraph. **bold**, `code` and [links](https://…) all work inside text.
//   ![Alt text](/images/x.jpg "Caption")  ← an image on its own line
//   - a list item
//   > A quote
//   > — Who said it
//   ::icon[Cyclic logo](/images/cyclic.svg) A paragraph with a small image beside it.
//   ::note More details coming soon.      ← a quieter line
//   ::custom amd-falling-words            ← a hand-coded piece (components/case-study-custom-blocks.tsx)
//
// Hand-written rather than a full Markdown library: the format is small and fixed, and
// reading and writing it with the same code is what makes the round trip exact.
import { type Block, type CaseStudy, type Img, newId, slugify } from "./case-study"

// ── Header ───────────────────────────────────────────────────────────────────

const HEADER_KEYS = ["title", "description", "link", "hero", "hero-alt", "role", "stats", "links", "overview", "technologies", "mission"] as const

/** "label | https://…" ↔ { label, href }. The last " | " splits them, so labels may contain "|". */
function splitLink(value: string): { label: string; href: string } {
  const at = value.lastIndexOf(" | ")
  return at === -1 ? { label: "", href: value.trim() } : { label: value.slice(0, at).trim(), href: value.slice(at + 3).trim() }
}
const joinLink = (link: { label: string; href: string }) => (link.label ? `${link.label} | ${link.href}` : link.href)

/** Header values live on one line, so line breaks typed in the editor become spaces. */
const oneLine = (text: string) => text.replace(/\s*\n\s*/g, " ").trim()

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
      header[key] = [] // "stats:" with the items on the lines below
      listKey = key
    } else {
      header[key] = value.trim()
      listKey = null
    }
  }
  return header
}

// ── Body ─────────────────────────────────────────────────────────────────────

const IMAGE_LINE = /^!\[([^\]]*)\]\((\S+?)(?:\s+"([^"]*)")?\)$/ // ![alt](src "caption")
const ICON_LINE = /^::icon\[([^\]]*)\]\((\S+?)\)\s+(.*)$/ // ::icon[alt](src) text

/** A line that starts like a block would be read as one, so plain text that does gets a "\" in front. */
const STARTS_LIKE_BLOCK = /^(#|- |> |!\[|::|\\)/

const img = (src: string, alt: string): Img => ({ src, alt, width: 0, height: 0 })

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
    let match: RegExpMatchArray | null
    if (line.startsWith("### ")) {
      blocks.push({ id, type: "subheading", text: line.slice(4).trim() })
      i++
    } else if ((match = line.match(IMAGE_LINE))) {
      blocks.push({ id, type: "image", image: img(match[2], match[1]), ...(match[3] ? { caption: match[3] } : {}) })
      i++
    } else if ((match = line.match(ICON_LINE))) {
      blocks.push({ id, type: "paragraph", icon: img(match[2], match[1]), text: match[3].trim() })
      i++
    } else if (line.startsWith("::note ")) {
      blocks.push({ id, type: "note", text: line.slice(7).trim() })
      i++
    } else if (line.startsWith("::custom ")) {
      blocks.push({ id, type: "custom", name: line.slice(9).trim() })
      i++
    } else if (line.startsWith("- ")) {
      blocks.push({ id, type: "list", items: take((l) => l.startsWith("- ")).map((l) => l.slice(2).trim()) })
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
  const list = (key: string) => (Array.isArray(h[key]) ? (h[key] as string[]) : undefined)

  // Split the body at "## " headings. Anything before the first one is ignored by design:
  // every block belongs to a section, so the side nav can list them all.
  const sections: CaseStudy["sections"] = []
  let current: { title: string; id: string; lines: string[] } | null = null
  const flush = () => {
    if (current) sections.push({ id: current.id, title: current.title, blocks: readBlocks(current.lines) })
  }
  for (const line of lines.slice(bodyStart)) {
    const heading = line.match(/^## (.*?)(?:\s+\{#([a-z0-9-]+)\})?\s*$/)
    if (heading) {
      flush()
      current = { title: heading[1].trim(), id: heading[2] ?? slugify(heading[1]), lines: [] }
    } else if (current) {
      current.lines.push(line)
    }
  }
  flush()

  const study: CaseStudy = { id, title: str("title") ?? id, sections }
  if (str("description")) study.description = str("description")
  if (str("link")) study.link = splitLink(str("link")!)
  if (str("hero")) study.hero = img(str("hero")!, str("hero-alt") ?? "")
  if (str("mission")) study.mission = str("mission")
  const details: NonNullable<CaseStudy["details"]> = {}
  if (str("role")) details.role = str("role")
  if (list("stats")?.length) details.stats = list("stats")
  if (list("links")?.length) details.links = list("links")!.map(splitLink)
  if (str("overview")) details.overview = str("overview")
  if (str("technologies")) details.technologies = str("technologies")
  if (Object.keys(details).length) study.details = details
  return study
}

// ── Writing ──────────────────────────────────────────────────────────────────

function writeBlock(block: Block): string {
  const safe = (text: string) => (STARTS_LIKE_BLOCK.test(text) ? `\\${text}` : text)
  switch (block.type) {
    case "paragraph":
      return block.icon ? `::icon[${block.icon.alt}](${block.icon.src}) ${oneLine(block.text)}` : safe(oneLine(block.text))
    case "subheading": return `### ${oneLine(block.text)}`
    case "image": {
      const caption = block.caption ? ` "${oneLine(block.caption).replace(/"/g, "'")}"` : ""
      return `![${oneLine(block.image.alt)}](${block.image.src}${caption})`
    }
    case "list": return block.items.map((item) => `- ${oneLine(item)}`).join("\n")
    case "quote": return [`> ${oneLine(block.text)}`, ...(block.by ? [`> — ${oneLine(block.by)}`] : [])].join("\n")
    case "note": return `::note ${oneLine(block.text)}`
    case "custom": return `::custom ${block.name.trim()}`
  }
}

/** Turns a CaseStudy back into its Markdown file. Always the same output for the same study. */
export function toMarkdown(study: CaseStudy): string {
  const header: string[] = []
  const put = (key: (typeof HEADER_KEYS)[number], value: string | undefined) => {
    if (value?.trim()) header.push(`${key}: ${oneLine(value)}`)
  }
  const putList = (key: (typeof HEADER_KEYS)[number], items: string[] | undefined) => {
    const kept = (items ?? []).map(oneLine).filter(Boolean)
    if (kept.length) header.push(`${key}:`, ...kept.map((item) => `  - ${item}`))
  }
  put("title", study.title)
  put("description", study.description)
  if (study.link?.href) put("link", joinLink(study.link))
  if (study.hero?.src) {
    put("hero", study.hero.src)
    put("hero-alt", study.hero.alt)
  }
  put("role", study.details?.role)
  putList("stats", study.details?.stats)
  putList("links", study.details?.links?.filter((l) => l.href).map(joinLink))
  put("overview", study.details?.overview)
  put("technologies", study.details?.technologies)
  put("mission", study.mission)

  const body = study.sections.map((section) => {
    const anchor = section.id === slugify(section.title) ? "" : ` {#${section.id}}`
    const blocks = section.blocks.map(writeBlock).filter(Boolean)
    return [`## ${oneLine(section.title)}${anchor}`, ...blocks].join("\n\n")
  })
  return `---\n${header.join("\n")}\n---\n\n${body.join("\n\n")}\n`
}
