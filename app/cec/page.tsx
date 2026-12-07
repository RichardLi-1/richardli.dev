"use client"
// Glisse liquid-glass button (experimental, see components/animated-header.tsx)
import { Button } from "glisse"
import { AnimatedPage } from "@/components/animated-page"
import { StaggeredContent } from "@/components/staggered-content"
import { AnimatedHeader } from "@/components/animated-header"
import { RelatedProjects } from "@/components/related-projects"
import { useState, useEffect } from "react"
import { usePageViewTracker } from "@/hooks/use-page-view-tracker"
import { useIsPanel } from "@/hooks/use-is-panel"
import { X, ArrowUpRight } from "lucide-react"
import { CollapsibleDetails, itemVariants } from "@/components/collapsible-details"
import { motion } from "framer-motion"
import { CaseStudyImage } from "@/components/case-study-image"

export default function SalesPatriotProjectPage() {
  usePageViewTracker()
  const isPanel = useIsPanel()
  const [isMobile, setIsMobile] = useState(false)
  useEffect(() => {
    const check = () => setIsMobile(window.innerWidth < 768)
    check()
    window.addEventListener("resize", check)
    return () => window.removeEventListener("resize", check)
  }, [])
  return (
    <AnimatedPage>
      <div className="min-h-screen page-bg">
        <AnimatedHeader
          currentPage="/cec"
          rightLinks={[{ href: "https://www.careereducationcouncil.ca/", text: "Website", external: true }]}
        />
        {isPanel && <div style={{ position: "fixed", top: 16, right: 16, display: "flex", gap: 6, zIndex: 50 }}>
          <Button icon={<ArrowUpRight className="w-4 h-4" />} onClick={() => window.parent.postMessage({ type: "panel-action", action: "open" }, "*")} aria-label="Open in full page" />
          <Button icon={<X className="w-4 h-4" />} onClick={() => window.parent.postMessage({ type: "panel-action", action: "close" }, "*")} aria-label="Close panel" />
        </div>}

        <main className="max-w-3xl mx-auto py-6 px-[var(--page-gutter)] [&_p]:text-[var(--text-2)]" style={{ paddingTop: isMobile ? "0px" : "60px" }}>
          <StaggeredContent delay={0}>
            {" "}
            {/* Changed from 200 */}
            <div className="text-center mb-8">
              <h1 className="text-3xl font-bold italic mb-2 flex items-center justify-center gap-2">
                <CaseStudyImage
                  src="/images/projects/cec/logo.webp"
                  alt="Career Education Council Logo"
                  className="w-8 h-8 object-contain" // Adjusted size for title
                />
                Career Education Council
              </h1>
              <p className="text-lg text-[var(--text-2)]">Work, 2024-2025</p>
            </div>
          </StaggeredContent>

          <StaggeredContent delay={100}>
            {" "}
            {/* Changed from 400 */}
            {/* Hero Image */}
            <div className="relative mb-8 aspect-video w-full bg-[var(--surface)] overflow-hidden rounded-lg">
              <img src="/placeholder.svg" alt="" className="w-full h-full object-cover" />
            </div>
          </StaggeredContent>

          <StaggeredContent delay={300}>
            {" "}
            {/* Changed from 600 */}
            <CollapsibleDetails labels={["Timeline", "Team", "Overview"]} animateContent>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-8 mb-12">
              <div className="space-y-6">
                <motion.div variants={itemVariants}>
                  <p className="section-label mb-2">Timeline</p>
                  <p className="text-[var(--text-2)]">5 months, September 2024-January 2025</p>
                </motion.div>

                <motion.div variants={itemVariants}>
                  <p className="section-label mb-2">Team</p>
                  <div className="space-y-1 text-[var(--text-2)]"></div>
                </motion.div>
              </div>

              <motion.div variants={itemVariants}>
                <p className="section-label mb-2">Overview</p>
                <div className="space-y-4 text-[var(--text-2)]">
                  <p>Page is WIP. Career Education Council is based in Guelph, Ontario.</p>
                </div>
              </motion.div>
            </div>
            </CollapsibleDetails>
          </StaggeredContent>

          {/* Mission — uncomment and fill in when ready
          <StaggeredContent delay={350}>
            <div className="py-8">
              <p className="section-label mb-2">The Mission</p>
              <p className="text-3xl leading-snug" style={{ color: "var(--text)" }}>
                TODO: What was the goal of the Career Education Council work?
              </p>
            </div>
          </StaggeredContent>
*/}
          {!isPanel && (
            <RelatedProjects currentId="cec" />
          )}
        </main>

        <StaggeredContent delay={1100}>
        </StaggeredContent>
      </div>
    </AnimatedPage>
  )
}
