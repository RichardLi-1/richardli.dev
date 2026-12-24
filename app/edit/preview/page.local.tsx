"use client"
// The editor's live preview: the real case study layout, drawn from whatever the editor
// sends. It runs in a frame inside the editor (components/case-study-editor.tsx) so the
// page's own header, side nav and scrolling behave exactly as on the site.
// 📖 Learn: window.postMessage between a page and a frame inside it
import { useEffect, useState } from "react"
import { CaseStudyView } from "@/components/case-study-view"
import type { CaseStudy } from "@/lib/case-study"

export default function Preview() {
  const [study, setStudy] = useState<CaseStudy | null>(null)
  useEffect(() => {
    const onMessage = (e: MessageEvent) => {
      // Only listen to the editor, which is on this same site
      if (e.origin !== window.location.origin || e.data?.type !== "case-study-draft") return
      setStudy(e.data.study)
    }
    window.addEventListener("message", onMessage)
    window.parent.postMessage({ type: "case-study-preview-ready" }, window.location.origin) // "send me the draft"
    return () => window.removeEventListener("message", onMessage)
  }, [])
  // key: a different case study starts fresh, so its fade-ins play again
  return study ? <CaseStudyView key={study.id} study={study} /> : null
}
