// Finding, reading and writing the case study files (content/case-studies/<id>.md).
// Server only: it uses the file system, which doesn't exist in the browser.
// 📖 Learn: Node's fs module, and why it only runs on the server in Next.js
import { existsSync, mkdirSync, readdirSync, readFileSync, renameSync, writeFileSync } from "node:fs"
import path from "node:path"
import { checkCaseStudy, ID_PATTERN, type CaseStudy } from "./case-study"
import { parseCaseStudy, toMarkdown } from "./case-study-markdown"

export const CASE_STUDY_DIR = path.join(process.cwd(), "content", "case-studies")

/** The file for an id. The pattern check means an id can never point outside the folder. */
function fileFor(id: string): string {
  if (!ID_PATTERN.test(id)) throw new Error(`"${id}" isn't a valid case study id`)
  return path.join(CASE_STUDY_DIR, `${id}.md`)
}

/** Ids of every case study file, alphabetically. */
export function listCaseStudyIds(): string[] {
  if (!existsSync(CASE_STUDY_DIR)) return []
  return readdirSync(CASE_STUDY_DIR)
    .filter((f) => f.endsWith(".md"))
    .map((f) => f.slice(0, -3))
    .filter((id) => ID_PATTERN.test(id))
    .sort()
}

/** Reads, parses and checks one case study, or returns null if there's no such file. */
export function readCaseStudy(id: string): CaseStudy | null {
  const file = fileFor(id)
  if (!existsSync(file)) return null
  return checkCaseStudy(parseCaseStudy(id, readFileSync(file, "utf8")))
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
export function writeCaseStudy(raw: unknown): CaseStudy {
  const study = checkCaseStudy(raw)
  const file = fileFor(study.id)
  mkdirSync(CASE_STUDY_DIR, { recursive: true })
  const temp = `${file}.tmp`
  writeFileSync(temp, toMarkdown(study), "utf8")
  renameSync(temp, file)
  return study
}
