// Every case study written in Markdown (content/case-studies/<id>.md) gets a page at /<id>,
// drawn by the shared layout in components/case-study-view.tsx.
//
// [caseStudy] catches any one-segment address that no folder in app/ claims. Only the ids
// returned below are pages (dynamicParams = false); any other address is a 404. A case
// study with its own hand-built app/<id>/page.tsx is left to that page.
// 📖 Learn: Next.js dynamic routes, generateStaticParams, dynamicParams
import type { Metadata } from "next"
import { notFound } from "next/navigation"
import { CaseStudyView } from "@/components/case-study-view"
import { hasHandBuiltPage, listCaseStudyIds, readCaseStudy } from "@/lib/case-study-files"

export const dynamicParams = false

export function generateStaticParams() {
  return listCaseStudyIds()
    .filter((id) => !hasHandBuiltPage(id))
    .map((caseStudy) => ({ caseStudy }))
}

type Props = { params: Promise<{ caseStudy: string }> }

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const study = readCaseStudy((await params).caseStudy)
  // The tab title can differ from the heading: "AMD" in the tab, a full sentence on the page
  if (!study) return {}
  return {
    title: study.pageTitle ?? study.title,
    description: study.description,
    // noindex: true in the file (an unfinished case study): search engines skip the page.
    // follow stays on so links out of it still count. 📖 Learn: robots meta tag
    ...(study.noindex ? { robots: { index: false, follow: true } } : {}),
  }
}

export default async function CaseStudyPage({ params }: Props) {
  const study = readCaseStudy((await params).caseStudy)
  if (!study) notFound()
  return <CaseStudyView study={study} />
}
