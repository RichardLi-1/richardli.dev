// The case study editor for one case study. Local only (see next.config.mjs).
import { notFound } from "next/navigation"
import { hasHandBuiltPage, readCaseStudy, readMarkdown } from "@/lib/case-study-files"
import { CaseStudyEditor } from "@/components/case-study-editor"
import { pushedMarkdown } from "@/lib/case-study-git"

export const dynamic = "force-dynamic" // always open the file as it is now
export const metadata = { title: "Editing", robots: { index: false } }

export default async function EditPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  // Open the draft if there is one: that's where the last unpublished changes are
  const study = readCaseStudy(id, true) ?? readCaseStudy(id)
  if (!study) notFound()
  return <CaseStudyEditor initial={study} publishedMarkdown={readMarkdown(id)} pushedMarkdown={await pushedMarkdown(id)} handBuilt={hasHandBuiltPage(id)} />
}
