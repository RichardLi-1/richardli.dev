// A case study exactly as visitors will see it, from its draft if there is one, else its
// published file. Local only (see next.config.mjs). Useful while the hand-built page still
// owns the real address, and for checking a draft before publishing it.
import { notFound } from "next/navigation"
import { CaseStudyView } from "@/components/case-study-view"
import { readCaseStudy } from "@/lib/case-study-files"

export const dynamic = "force-dynamic"
export const metadata = { title: "Preview", robots: { index: false } }

export default async function ViewAsVisitor({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const study = readCaseStudy(id, true) ?? readCaseStudy(id)
  if (!study) notFound()
  return <CaseStudyView study={study} />
}
