// The case study editor's start page: every case study, and a form for a new one.
// Local only (a page only under `npm run edit`, see next.config.mjs).
import Link from "next/link"
import { existsSync } from "node:fs"
import path from "node:path"
import { hasHandBuiltPage, listForEditor, readCaseStudy } from "@/lib/case-study-files"
import { NewCaseStudyForm } from "@/components/case-study-editor"
import { mainProjects } from "@/components/mainProjects"

export const dynamic = "force-dynamic" // read the folder fresh on every visit
export const metadata = { title: "Case study editor", robots: { index: false } }

// Hand-built case studies that haven't been moved to Markdown yet: every app/<id>/page.tsx
// whose id is a project, shown so it's clear what the editor can't open yet.
function handBuiltOnly(markdownIds: string[]): string[] {
  return mainProjects
    .map((p) => p.id)
    .filter((id) => existsSync(path.join(process.cwd(), "app", id, "page.tsx")) && !markdownIds.includes(id))
}

export default function EditorHome() {
  const all = listForEditor()
  const ids = all.map((s) => s.id)
  const studies = all.map((s) => ({
    ...s,
    title: (s.draft ? readCaseStudy(s.id, true) : readCaseStudy(s.id))?.title ?? s.id,
    handBuilt: hasHandBuiltPage(s.id),
  }))
  const notYet = handBuiltOnly(ids)
  return (
    <div className="page-bg fixed inset-0 z-[60] overflow-auto" style={{ fontFamily: "var(--font-ui)" }}>
      <main className="mx-auto max-w-2xl px-6 py-16">
        <p className="section-label mb-2">Only on this computer</p>
        <h1 className="hero-title mb-10">Case studies</h1>
        <ul className="mb-12 divide-y" style={{ borderColor: "var(--border-2)" }}>
          {studies.map((s) => (
            <li key={s.id} className="flex items-baseline justify-between gap-4 py-4">
              <Link href={`/edit/${s.id}`} className="text-lg hover:underline" style={{ color: "var(--text)" }}>{s.title}</Link>
              <span className="text-sm" style={{ color: "var(--text-3)" }}>
                /{s.id}
                {!s.published ? " · new, not published" : s.draft ? " · unpublished changes" : ""}
                {s.handBuilt ? " · live page is still hand-built" : ""}
              </span>
            </li>
          ))}
        </ul>
        <NewCaseStudyForm />
        {notYet.length > 0 && (
          <p className="mt-12 text-sm" style={{ color: "var(--text-3)" }}>
            Still hand-built, not in Markdown yet: {notYet.map((id) => `/${id}`).join(", ")}
          </p>
        )}
      </main>
    </div>
  )
}
