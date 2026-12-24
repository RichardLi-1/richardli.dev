// The case study format. Each case study is a Markdown file, content/case-studies/<id>.md
// (read and written by lib/case-study-markdown.ts), drawn by components/case-study-view.tsx
// and edited locally by the case study editor (app/edit, only with `npm run edit`).
// This file is the shape the code works with in between: types and checks only, so it's
// safe to import anywhere.
//
// Everything in those files ends up on the public site, so `checkCaseStudy` rebuilds
// each one field by field and throws on anything unexpected, instead of trusting it.

/** Inline formatting allowed in text fields: **bold**, `code`, [link](https://…) */
export type Inline = string

export type Block =
  | { id: string; type: "paragraph"; text: Inline; icon?: Img } // icon: a small image beside the text
  | { id: string; type: "subheading"; text: string }
  | { id: string; type: "image"; image: Img; caption?: string }
  | { id: string; type: "list"; items: Inline[] }
  | { id: string; type: "quote"; text: string; by?: string }
  | { id: string; type: "note"; text: Inline } // a quieter line, e.g. "More details coming soon."
  | { id: string; type: "custom"; name: string } // a hand-coded piece (see case-study-custom-blocks.tsx)

export type BlockType = Block["type"]

export interface Img {
  src: string // a file under /public ("/images/…") or an https:// address
  alt: string
  // In pixels, or 0 if unknown. The Markdown doesn't store sizes: the page looks them up in
  // lib/image-placeholders.json, which `npm run placeholders` builds from public/images/projects.
  width: number
  height: number
}

export interface Section {
  id: string // the heading's anchor and the side nav's link, e.g. "origins"
  title: string
  blocks: Block[]
}

export interface CaseStudy {
  id: string // the page's address: /<id>
  title: string
  description?: string // for search results and link previews
  link?: { href: string; label: string } // the icon beside the title
  hero?: Img
  details?: {
    role?: string
    stats?: string[]
    links?: { label: string; href: string }[]
    overview?: string
    technologies?: string
  }
  mission?: string
  sections: Section[]
}

export const BLOCK_TYPES: { type: BlockType; label: string }[] = [
  { type: "paragraph", label: "Paragraph" },
  { type: "subheading", label: "Subheading" },
  { type: "image", label: "Image" },
  { type: "list", label: "List" },
  { type: "quote", label: "Quote" },
  { type: "note", label: "Note" },
  { type: "custom", label: "Custom" },
]

// ── Helpers ──────────────────────────────────────────────────────────────────

/** "Early Results!" → "early-results". Used for page addresses and section anchors. */
export function slugify(text: string): string {
  return text
    .toLowerCase()
    .normalize("NFKD") // splits "é" into "e" + an accent mark…
    .replace(/[\u0300-\u036f]/g, "") // …and this drops the marks, so "café" → "cafe"
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60)
}

/** A short random id for a new block, so React can track it while blocks move around. */
export function newId(): string {
  return Math.random().toString(36).slice(2, 10)
}

/** An empty block of the given type, ready to fill in. */
export function emptyBlock(type: BlockType): Block {
  const id = newId()
  switch (type) {
    case "paragraph": return { id, type, text: "" }
    case "subheading": return { id, type, text: "" }
    case "image": return { id, type, image: { src: "", alt: "", width: 0, height: 0 } }
    case "list": return { id, type, items: [""] }
    case "quote": return { id, type, text: "" }
    case "note": return { id, type, text: "" }
    case "custom": return { id, type, name: "" }
  }
}

/** A brand new case study with one empty section. */
export function newCaseStudy(id: string, title: string): CaseStudy {
  return {
    id,
    title,
    sections: [{ id: "overview", title: "Overview", blocks: [emptyBlock("paragraph")] }],
  }
}

// ── Checking a file before it's saved or shown ───────────────────────────────

export const ID_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/ // "transit-planner", not "../x" or "Bad Id"

class CaseStudyError extends Error {}

function fail(path: string, problem: string): never {
  throw new CaseStudyError(`${path}: ${problem}`)
}

function text(value: unknown, path: string, max = 5000): string {
  if (typeof value !== "string") fail(path, "should be text")
  if (value.length > max) fail(path, `is longer than ${max} characters`)
  return value
}

function optionalText(value: unknown, path: string, max?: number): string | undefined {
  return value === undefined || value === "" ? undefined : text(value, path, max)
}

/**
 * Links may only go to a web page, an email address or a page on this site.
 * Anything else (javascript:, data:, …) could run code on the live site.
 * 📖 Learn: XSS through javascript: links
 */
export function isSafeHref(href: string): boolean {
  return /^(https?:\/\/|mailto:)/i.test(href) || (href.startsWith("/") && !href.startsWith("//"))
}

/** Images come from this site's /public folder or an https address. */
export function isSafeImageSrc(src: string): boolean {
  return /^https:\/\//i.test(src) || (/^\/[\w./ -]+$/.test(src) && !src.includes(".."))
}

function href(value: unknown, path: string): string {
  const v = text(value, path, 2000).trim()
  if (!isSafeHref(v)) fail(path, `"${v}" isn't a web, email or on-site link`)
  return v
}

/** Every [label](address) inside formatted text has to pass the same check as other links. */
function inline(value: unknown, path: string): Inline {
  const v = text(value, path)
  for (const match of v.matchAll(/\]\(([^)\s]*)\)/g)) {
    if (!isSafeHref(match[1])) fail(path, `the link "${match[1]}" isn't a web, email or on-site link`)
  }
  return v
}

function img(value: unknown, path: string, allowEmpty = false): Img {
  const v = (value ?? {}) as Record<string, unknown>
  const src = text(v.src ?? "", `${path}.src`, 2000).trim()
  if (!(allowEmpty && src === "") && !isSafeImageSrc(src)) fail(`${path}.src`, `"${src}" isn't an image in /public or an https address`)
  const size = (n: unknown, name: string) => {
    if (typeof n !== "number" || !Number.isFinite(n) || n < 0 || n > 20000) fail(`${path}.${name}`, "should be a size in pixels")
    return Math.round(n)
  }
  return { src, alt: text(v.alt ?? "", `${path}.alt`, 500), width: size(v.width ?? 0, "width"), height: size(v.height ?? 0, "height") }
}

function block(value: unknown, path: string): Block {
  const v = (value ?? {}) as Record<string, unknown>
  const id = text(v.id, `${path}.id`, 40)
  switch (v.type) {
    case "paragraph": {
      const icon = v.icon === undefined ? undefined : img(v.icon, `${path}.icon`)
      return { id, type: "paragraph", text: inline(v.text, `${path}.text`), ...(icon ? { icon } : {}) }
    }
    case "subheading": return { id, type: "subheading", text: text(v.text, `${path}.text`, 300) }
    case "image": {
      const caption = optionalText(v.caption, `${path}.caption`, 500)
      return { id, type: "image", image: img(v.image, `${path}.image`, true), ...(caption ? { caption } : {}) }
    }
    case "list": {
      if (!Array.isArray(v.items) || v.items.length > 100) fail(`${path}.items`, "should be a list")
      return { id, type: "list", items: v.items.map((item, i) => inline(item, `${path}.items[${i}]`)) }
    }
    case "quote": {
      const by = optionalText(v.by, `${path}.by`, 200)
      return { id, type: "quote", text: text(v.text, `${path}.text`), ...(by ? { by } : {}) }
    }
    case "note": return { id, type: "note", text: inline(v.text, `${path}.text`) }
    case "custom": return { id, type: "custom", name: text(v.name, `${path}.name`, 80) }
    default: fail(`${path}.type`, `"${String(v.type)}" isn't a block type`)
  }
}

/** Checks and cleans a case study. Throws an error naming the first problem it finds. */
export function checkCaseStudy(value: unknown): CaseStudy {
  const v = (value ?? {}) as Record<string, unknown>
  const id = text(v.id, "id", 60)
  if (!ID_PATTERN.test(id)) fail("id", `"${id}" should be lowercase letters, numbers and dashes`)

  if (!Array.isArray(v.sections) || v.sections.length > 50) fail("sections", "should be a list")
  const seen = new Set<string>()
  const sections = v.sections.map((raw, i): Section => {
    const s = (raw ?? {}) as Record<string, unknown>
    const path = `sections[${i}]`
    const sectionId = text(s.id, `${path}.id`, 60)
    if (!ID_PATTERN.test(sectionId)) fail(`${path}.id`, `"${sectionId}" should be lowercase letters, numbers and dashes`)
    if (seen.has(sectionId)) fail(`${path}.id`, `"${sectionId}" is used by two sections`)
    seen.add(sectionId)
    if (!Array.isArray(s.blocks) || s.blocks.length > 200) fail(`${path}.blocks`, "should be a list")
    return { id: sectionId, title: text(s.title, `${path}.title`, 200), blocks: s.blocks.map((b, j) => block(b, `${path}.blocks[${j}]`)) }
  })

  const result: CaseStudy = { id, title: text(v.title, "title", 300), sections }
  const description = optionalText(v.description, "description", 500)
  if (description) result.description = description
  if (v.link) {
    const link = v.link as Record<string, unknown>
    result.link = { href: href(link.href, "link.href"), label: text(link.label ?? "", "link.label", 200) }
  }
  if (v.hero && (v.hero as Img).src) result.hero = img(v.hero, "hero")
  const mission = optionalText(v.mission, "mission", 1000)
  if (mission) result.mission = mission

  if (v.details) {
    const d = v.details as Record<string, unknown>
    const details: NonNullable<CaseStudy["details"]> = {}
    const role = optionalText(d.role, "details.role", 300)
    if (role) details.role = role
    if (Array.isArray(d.stats) && d.stats.length) details.stats = d.stats.slice(0, 20).map((s, i) => text(s, `details.stats[${i}]`, 300))
    if (Array.isArray(d.links) && d.links.length) {
      details.links = d.links.slice(0, 20).map((raw, i) => {
        const l = (raw ?? {}) as Record<string, unknown>
        return { label: text(l.label, `details.links[${i}].label`, 200), href: href(l.href, `details.links[${i}].href`) }
      })
    }
    const overview = optionalText(d.overview, "details.overview", 2000)
    if (overview) details.overview = overview
    const technologies = optionalText(d.technologies, "details.technologies", 500)
    if (technologies) details.technologies = technologies
    if (Object.keys(details).length) result.details = details
  }
  return result
}
