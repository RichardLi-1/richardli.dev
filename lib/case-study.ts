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
  | { id: string; type: "video"; video: Video; caption?: string }
  | { id: string; type: "embed"; src: string; title: string } // a YouTube or Vimeo player
  | { id: string; type: "code"; language: string; code: string }
  | { id: string; type: "list"; items: Inline[]; ordered?: boolean } // ordered: numbered 1, 2, 3 instead of bullets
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
  dark?: string // a dark-mode version of the same picture, shown instead when the site is dark
}

export interface Video {
  src: string // a file under /public ("/videos/…") or an https:// address
  label: string // what it shows, for screen readers
  poster?: string // a still image shown while it loads
}

/** A labelled part of the collapsible details: "Timeline", "Team", "Stats"… */
export interface Detail {
  label: string
  lines: Inline[]
}

export interface CaseStudy {
  id: string // the page's address: /<id>
  title: string
  pageTitle?: string // the browser tab's title, when it should differ from the heading (e.g. "AMD")
  subtitle?: string // the small line under the title, e.g. "Web App, 2026"
  logo?: Img // a small logo beside the title
  description?: string // for search results and link previews
  noindex?: boolean // search engines skip the page, e.g. while it's still being written
  titleLinks?: { label: string; href: string }[] // icons beside the title (github.com gets the GitHub icon)
  hero?: Img | (Video & { kind: "video" }) // the banner: an image, or a looping silent video
  heroCustom?: string // a hand-coded banner instead (a custom block's name)
  heroAspect?: string // crop the banner to this shape, e.g. "16/9"; left out, it shows whole
  belowBanner?: string // a custom block's name, shown between the banner and the details
  details?: Detail[] // shown in two columns: everything before "Overview" on the left
  mission?: string
  sections: Section[]
}

export interface Section {
  id: string // the heading's anchor and the side nav's link, e.g. "origins"
  title: string
  blocks: Block[]
}

export const BLOCK_TYPES: { type: BlockType; label: string }[] = [
  { type: "paragraph", label: "Paragraph" },
  { type: "subheading", label: "Subheading" },
  { type: "image", label: "Image" },
  { type: "video", label: "Video" },
  { type: "embed", label: "YouTube" },
  { type: "list", label: "List" },
  { type: "quote", label: "Quote" },
  { type: "code", label: "Code" },
  { type: "note", label: "Note" },
  { type: "custom", label: "Custom" },
]

export const isVideoFile = (src: string) => /\.(mp4|mov|webm|m4v)$/i.test(src.split("?")[0])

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
    case "video": return { id, type, video: { src: "", label: "" } }
    case "embed": return { id, type, src: "", title: "" }
    case "code": return { id, type, language: "ts", code: "" }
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

/** Players a YouTube or Vimeo block may show. An embed runs someone else's page inside ours. */
const EMBED_HOSTS = new Set(["www.youtube.com", "youtube.com", "www.youtube-nocookie.com", "player.vimeo.com"])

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

/** Images and videos come from this site's /public folder or an https address. */
export function isSafeMediaSrc(src: string): boolean {
  return /^https:\/\//i.test(src) || (/^\/[\w./ -]+$/.test(src) && !src.includes(".."))
}
export const isSafeImageSrc = isSafeMediaSrc

export function isAllowedEmbed(src: string): boolean {
  try {
    const url = new URL(src)
    return url.protocol === "https:" && EMBED_HOSTS.has(url.hostname)
  } catch {
    return false
  }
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

function mediaSrc(value: unknown, path: string, allowEmpty = false): string {
  const src = text(value ?? "", path, 2000).trim()
  if (!(allowEmpty && src === "") && !isSafeMediaSrc(src)) fail(path, `"${src}" isn't a file in /public or an https address`)
  return src
}

function img(value: unknown, path: string, allowEmpty = false): Img {
  const v = (value ?? {}) as Record<string, unknown>
  const size = (n: unknown, name: string) => {
    if (typeof n !== "number" || !Number.isFinite(n) || n < 0 || n > 20000) fail(`${path}.${name}`, "should be a size in pixels")
    return Math.round(n)
  }
  const result: Img = {
    src: mediaSrc(v.src, `${path}.src`, allowEmpty),
    alt: text(v.alt ?? "", `${path}.alt`, 500),
    width: size(v.width ?? 0, "width"),
    height: size(v.height ?? 0, "height"),
  }
  if (v.dark) result.dark = mediaSrc(v.dark, `${path}.dark`)
  return result
}

function video(value: unknown, path: string, allowEmpty = false): Video {
  const v = (value ?? {}) as Record<string, unknown>
  const result: Video = { src: mediaSrc(v.src, `${path}.src`, allowEmpty), label: text(v.label ?? "", `${path}.label`, 500) }
  if (v.poster) result.poster = mediaSrc(v.poster, `${path}.poster`)
  return result
}

function block(value: unknown, path: string): Block {
  const v = (value ?? {}) as Record<string, unknown>
  const id = text(v.id, `${path}.id`, 40)
  const caption = () => optionalText(v.caption, `${path}.caption`, 500)
  switch (v.type) {
    case "paragraph": {
      const icon = v.icon === undefined ? undefined : img(v.icon, `${path}.icon`)
      return { id, type: "paragraph", text: inline(v.text, `${path}.text`), ...(icon ? { icon } : {}) }
    }
    case "subheading": return { id, type: "subheading", text: text(v.text, `${path}.text`, 300) }
    case "image": {
      const c = caption()
      return { id, type: "image", image: img(v.image, `${path}.image`, true), ...(c ? { caption: c } : {}) }
    }
    case "video": {
      const c = caption()
      return { id, type: "video", video: video(v.video, `${path}.video`, true), ...(c ? { caption: c } : {}) }
    }
    case "embed": {
      const src = text(v.src ?? "", `${path}.src`, 2000).trim()
      if (src && !isAllowedEmbed(src)) fail(`${path}.src`, `"${src}" isn't a YouTube or Vimeo player address`)
      return { id, type: "embed", src, title: text(v.title ?? "", `${path}.title`, 300) }
    }
    case "code": return { id, type: "code", language: text(v.language ?? "", `${path}.language`, 30), code: text(v.code, `${path}.code`, 20000) }
    case "list": {
      if (!Array.isArray(v.items) || v.items.length > 100) fail(`${path}.items`, "should be a list")
      const items = v.items.map((item, i) => inline(item, `${path}.items[${i}]`))
      // Only a real `true` counts, so a stray "ordered": "yes" in a saved file can't sneak through
      return v.ordered === true ? { id, type: "list", items, ordered: true } : { id, type: "list", items }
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
  const pageTitle = optionalText(v.pageTitle, "pageTitle", 200)
  if (pageTitle) result.pageTitle = pageTitle
  const subtitle = optionalText(v.subtitle, "subtitle", 200)
  if (subtitle) result.subtitle = subtitle
  const description = optionalText(v.description, "description", 500)
  if (description) result.description = description
  if (v.noindex === true) result.noindex = true // only a real true counts
  if (Array.isArray(v.titleLinks)) {
    const links = v.titleLinks.slice(0, 6).filter((l) => (l as { href?: string })?.href).map((raw, i) => {
      const l = raw as Record<string, unknown>
      return { label: text(l.label ?? "", `titleLinks[${i}].label`, 200), href: href(l.href, `titleLinks[${i}].href`) }
    })
    if (links.length) result.titleLinks = links
  }
  const hero = v.hero as Record<string, unknown> | undefined
  if (hero?.src) result.hero = hero.kind === "video" ? { ...video(hero, "hero"), kind: "video" } : img(hero, "hero")
  const heroCustom = optionalText(v.heroCustom, "heroCustom", 80)
  if (heroCustom) result.heroCustom = heroCustom
  const heroAspect = optionalText(v.heroAspect, "heroAspect", 20)
  if (heroAspect) {
    if (!/^\d+(\.\d+)?\/\d+(\.\d+)?$/.test(heroAspect)) fail("heroAspect", `"${heroAspect}" should be a shape like 16/9`)
    result.heroAspect = heroAspect
  }
  const belowBanner = optionalText(v.belowBanner, "belowBanner", 80)
  if (belowBanner) result.belowBanner = belowBanner
  if ((v.logo as Img | undefined)?.src) result.logo = img(v.logo, "logo")
  const mission = optionalText(v.mission, "mission", 1000)
  if (mission) result.mission = mission

  if (Array.isArray(v.details)) {
    const details = v.details.slice(0, 20).map((raw, i): Detail => {
      const d = (raw ?? {}) as Record<string, unknown>
      if (!Array.isArray(d.lines)) fail(`details[${i}].lines`, "should be a list")
      return { label: text(d.label, `details[${i}].label`, 60), lines: d.lines.slice(0, 30).map((l, j) => inline(l, `details[${i}].lines[${j}]`)) }
    }).filter((d) => d.label.trim())
    if (details.length) result.details = details
  }
  return result
}
