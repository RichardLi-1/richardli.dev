"use client"
// Hand-coded pieces of the SaFuture case study (content/case-studies/safuture.md), placed
// there with "::custom <name>". The code is moved from the hand-built app/safuture/page.tsx,
// which keeps serving /safuture until the Markdown version is switched on. Nothing here
// imports from that page, so it can be deleted then.
import type { ComponentType } from "react"
import { Code2, Maximize2, Users } from "lucide-react"

/** Three takeaways side by side, each under its own icon (stacked on phones). */
function Takeaways() {
  return (
    <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
      <div>
        <Maximize2 className="w-6 h-6 mb-4" style={{ color: "var(--text)" }} />
        <h3 className="font-bold mb-2">Working At A Larger Scale</h3>
        <p style={{ color: "var(--text-2)" }}>Navigating larger codebases and multi-repo projects were challenging but rewarding.</p>
      </div>
      <div>
        <Code2 className="w-6 h-6 mb-4" style={{ color: "var(--text)" }} />
        <h3 className="font-bold mb-2">Emphasizing Quality and Testing</h3>
        <p style={{ color: "var(--text-2)" }}>Trial and error taught me how important testing and quality are; especially to prevent silent failures.</p>
      </div>
      <div>
        <Users className="w-6 h-6 mb-4" style={{ color: "var(--text)" }} />
        <h3 className="font-bold mb-2">Teamwork & Collaboration</h3>
        <p style={{ color: "var(--text-2)" }}>Effective cross-functional communication in projects with many moving parts.</p>
      </div>
    </div>
  )
}

// The names below are what goes after "::custom" in the Markdown file.
export const safutureBlocks: Record<string, { label: string; Component: ComponentType }> = {
  "safuture-takeaways": { label: "SaFuture: three takeaways with icons", Component: Takeaways },
}
