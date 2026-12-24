// The case study editor for one case study. Local only (see next.config.mjs).
import { notFound } from "next/navigation"
import { hasHandBuiltPage, readCaseStudy } from "@/lib/case-study-files"
import { CaseStudyEditor } from "@/components/case-study-editor"

export const dynamic = "force-dynamic" // always open the file as it is now
export const metadata = { title: "Editing", robots: { index: false } }

export default async function EditPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const study = readCaseStudy(id)
  if (!study) notFound()
  return <CaseStudyEditor initial={study} handBuilt={hasHandBuiltPage(id)} />
}
