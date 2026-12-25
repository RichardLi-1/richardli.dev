// Finding, reading and writing the case study files.
//   content/case-studies/<id>.md          the published version: in git, and what the site shows
//   content/case-studies/.drafts/<id>.md  the editor's work in progress: ignored by git (.gitignore),
//                                         never shown on the site, until Publish copies it over
// Server only: it uses the file system, which doesn't exist in the browser.
// 📖 Learn: Node's fs module, and why it only runs on the server in Next.js
import { existsSync, mkdirSync, readdirSync, readFileSync, renameSync, rmSync, writeFileSync } from "node:fs"
import path from "node:path"
import { checkCaseStudy, ID_PATTERN, type CaseStudy } from "./case-study"
import { parseCaseStudy, toMarkdown } from "./case-study-markdown"

export const CASE_STUDY_DIR = path.join(process.cwd(), "content", "case-studies")
export const DRAFT_DIR = path.join(CASE_STUDY_DIR, ".drafts")

/** The file for an id. The pattern check means an id can never point outside the folder. */
function fileFor(id: string, draft = false): string {
  if (!ID_PATTERN.test(id)) throw new Error(`"${id}" isn't a valid case study id`)
  return path.join(draft ? DRAFT_DIR : CASE_STUDY_DIR, `${id}.md`)
}

function idsIn(dir: string): string[] {
  if (!existsSync(dir)) return []
  return readdirSync(dir)
    .filter((f) => f.endsWith(".md"))
    .map((f) => f.slice(0, -3))
    .filter((id) => ID_PATTERN.test(id))
}

/** Ids of every published case study, alphabetically. */
export function listCaseStudyIds(): string[] {
  return idsIn(CASE_STUDY_DIR).sort()
}

/** Every case study the editor knows: published, with a draft, or both. */
export function listForEditor(): { id: string; published: boolean; draft: boolean }[] {
  const published = new Set(idsIn(CASE_STUDY_DIR))
  const drafts = new Set(idsIn(DRAFT_DIR))
  return [...new Set([...published, ...drafts])].sort().map((id) => ({ id, published: published.has(id), draft: drafts.has(id) }))
}

/** The Markdown file's text, or null if there's none. */
export function readMarkdown(id: string, draft = false): string | null {
  const file = fileFor(id, draft)
  return existsSync(file) ? readFileSync(file, "utf8") : null
}

/** Reads, parses and checks one case study (the published one unless `draft`), or null if none. */
export function readCaseStudy(id: string, draft = false): CaseStudy | null {
  const markdown = readMarkdown(id, draft)
  return markdown === null ? null : checkCaseStudy(parseCaseStudy(id, markdown))
}

/**
 * True if app/<id>/page.tsx exists. A hand-built page wins over the Markdown one at the
 * same address (Next.js prefers a fixed folder to the [caseStudy] catch-all), so the file
 * only goes live once that page is deleted.
 */
export function hasHandBuiltPage(id: string): boolean {
  return ID_PATTERN.test(id) && existsSync(path.join(process.cwd(), "app", id, "page.tsx"))
}

/**
 * Checks and saves a case study, and returns the saved version. Writes to a temporary file
 * first and then renames it over the old one, so a crash halfway through can't leave a
 * half-written file. 📖 Learn: atomic file writes
 */
export function writeCaseStudy(raw: unknown, draft = false): CaseStudy {
  const study = checkCaseStudy(raw)
  const file = fileFor(study.id, draft)
  mkdirSync(path.dirname(file), { recursive: true })
  const temp = `${file}.tmp`
  writeFileSync(temp, toMarkdown(study), "utf8")
  renameSync(temp, file)
  return study
}

/** Publishes a draft: checks it once more, writes it as the published file, removes the draft. */
export function publishDraft(id: string): CaseStudy {
  const draft = readCaseStudy(id, true)
  if (!draft) throw new Error("There's no draft to publish")
  const study = writeCaseStudy(draft)
  rmSync(fileFor(id, true))
  return study
}

/** Throws away a draft, going back to the published version. */
export function discardDraft(id: string): void {
  rmSync(fileFor(id, true), { force: true })
}
