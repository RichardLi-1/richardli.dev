"use client"
// Glisse liquid-glass button (experimental, see components/animated-header.tsx)
import { Button } from "glisse"
import { AnimatedPage } from "@/components/animated-page"
import { StaggeredContent } from "@/components/staggered-content"
import { AnimatedHeader } from "@/components/animated-header"
import { ExternalLink, X, ArrowUpRight, Maximize2, Code2, Users } from "lucide-react"
import { useState, useEffect } from "react"
import { usePageViewTracker } from "@/hooks/use-page-view-tracker"
import { RelatedProjects } from "@/components/related-projects"
import { useIsPanel } from "@/hooks/use-is-panel"
import { CaseStudyNav } from "@/components/case-study-nav"
import { CollapsibleDetails, itemVariants } from "@/components/collapsible-details"
import { motion } from "framer-motion"
import { TrackedExternalLink } from "@/components/tracked-external-link"
import Image from "next/image"

export default function SaFuturePage() {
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
      {!isPanel && (
        <CaseStudyNav sections={[
          { id: "sf-background", label: "Background" },
          { id: "sf-chatbots", label: "Chatbots" },
          { id: "sf-sales", label: "Sales Lead Identifier" },
          { id: "sf-clients", label: "Forward-Deployed Work" },
          { id: "sf-experience", label: "The Experience" },
          { id: "sf-takeaways", label: "Takeaways" },
        ]} />
      )}
      <div className="mx-auto">
        <AnimatedHeader currentPage="/safuture" />
        {isPanel && <div style={{ position: "fixed", top: 16, right: 16, display: "flex", gap: 6, zIndex: 50 }}>
          <Button icon={<ArrowUpRight className="w-4 h-4" />} onClick={() => window.parent.postMessage({ type: "panel-action", action: "open" }, "*")} aria-label="Open in full page" />
          <Button icon={<X className="w-4 h-4" />} onClick={() => window.parent.postMessage({ type: "panel-action", action: "close" }, "*")} aria-label="Close panel" />
        </div>}

        <main className="max-w-3xl mx-auto py-6 px-[var(--page-gutter)] space-y-6 [&_p]:text-[var(--text-2)]" style={{ paddingTop: isMobile ? "0px" : "40px" }}>
          <StaggeredContent delay={0}>
            <div className="mb-8">
              <h1 className="text-4xl font-bold mb-2">SaFuture Inc & Qwhery</h1>
              <p className="text-m" style={{ color: "var(--text-3)" }}>Work, 2026</p>
            </div>
          </StaggeredContent>

          <StaggeredContent delay={100}>
            {/* Parent must be `relative` for `fill` to anchor to it; `aspect-video` reserves
                the box so there's no layout shift while the optimized image streams in. */}
            {/* data-launch-target: the homepage card morphs into this banner (components/app-launch.tsx) */}
            <div data-launch-target className="relative mb-8 aspect-video w-full overflow-hidden squircle rounded-lg">
              <Image
                src="/images/projects/safuture/safuture-banner.webp"
                alt="Smart Rutherford screenshots"
                fill
                // 📖 Learn: next/image `sizes` + `fill`
                // `fill` makes the image absolutely fill the parent instead of taking
                // explicit width/height. `sizes` tells Next which widths to pre-generate
                // and tells the browser which srcset entry to pick BEFORE layout is known.
                // Source is 3840px wide but `main` is max-w-3xl (768px) minus p-6 (48px),
                // so the widest this ever renders is ~720px; full-viewport on mobile.
                sizes="(max-width: 768px) 100vw, 720px"
                className="object-cover"
                // `priority` replaces loading="eager" and additionally emits a
                // <link rel="preload">, so the hero starts downloading during head parse.
                priority
              />
            </div>
          </StaggeredContent>

          <StaggeredContent delay={300}>
            <CollapsibleDetails labels={["Timeline", "Role", "Links", "Overview", "Tools"]} animateContent>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-8 mb-12">
              <div className="space-y-6">
                <motion.div variants={itemVariants}>
                  <p className="section-label mb-2">Timeline</p>
                  <p>Dec 2025 - Apr 2026</p>
                </motion.div>
                <motion.div variants={itemVariants}>
                  <p className="section-label mb-2">Role</p>
                  <p>Software Engineer</p>
                </motion.div>
                <motion.div variants={itemVariants}>
                  <p className="section-label mb-2">Links</p>
                  <TrackedExternalLink
                    projectId="safuture"
                    linkLabel="Website"
                    location="links section"
                    href="https://safuture.net/"
                    target="_blank"
                    rel="noreferrer"
                    className="flex items-center gap-2 hover:underline"
                  >
                    <ExternalLink className="w-4 h-4" />
                    Website
                  </TrackedExternalLink>
                </motion.div>
              </div>
              <div>
                <motion.div variants={itemVariants}>
                  <p className="section-label mb-2">Overview</p>
                  <div className="space-y-4">
                    <p>AI and GIS</p>
                  </div>
                </motion.div>
                <motion.div variants={itemVariants}>
                  <p className="section-label mt-4 mb-2">Tools</p>
                  <div>
                    <p>Angular</p>
                    <p>PostgreSQL</p>
                    <p>SQLAlchemy</p>
                    <p>Python</p>
                    <p>FastAPI</p>
                    <p>TypeScript</p>
                    <p>JavaScript</p>
                    <p>jQuery</p>
                    <p>Azure DevOps</p>
                  </div>
                </motion.div>
              </div>
            </div>
            </CollapsibleDetails>
          </StaggeredContent>

          {/* Mission — uncomment and fill in when ready*/}
          <StaggeredContent delay={350}>
            <div className="py-8">
              <p className="section-label mb-2">The Mission</p>
              <p className="text-3xl leading-snug" style={{ color: "var(--text)" }}>
                Support municipalities in adopting AI and NG911 
              </p>
            </div>
          </StaggeredContent>


          <StaggeredContent delay={400}>
            <div className="mb-8">
              <h2 id="sf-background" className="font-bold mb-4 text-2xl">Background</h2>
              <p>SaFuture Inc and Qwhery are two startups focused on developing IT and GIS solutions for counties and municipalities.</p>

              <h2 className="font-bold mt-8 mb-2 text-2xl">What I Did</h2>
              <p>The internship was split in three parts with the intent goal of <br></br>1.  creating an improved data indexing pipeline<br></br>2.  automating sales prospecting<br></br>3.  on knocking out a long list of feature requests for a client.</p>

              <h2 id="sf-chatbots" className="font-bold mt-8 mb-2 text-2xl">Chatbots for Property Assessment</h2>
              <p>I worked on improving the existing data indexing pipeline by integrating batch processing and adding better integration into the web dashboard.</p>
            <p>The backend involved <span className="hl">over 160 API routes</span> to manage all of the moving parts involved with the product. I contributed to various parts of this, as well as writing new routes for control over data indexing. This was a unique challenge as changes would require simultaneous modifications across three microservices.</p>
            <p>Without revealing too much:</p>
            {/* 📖 Learn: next/image `width`/`height` vs `fill`
                Passing the intrinsic 2000x877 makes Next reserve an aspect-ratio box
                before the file loads, so the text below doesn't jump when it arrives.
                The hero banner above uses `fill` instead because it's deliberately
                cropped to a fixed aspect-video frame; here we want the diagram's own
                proportions, so `w-full h-auto` lets it scale with the column. */}
            <Image
              src="/images/projects/safuture/safuture-system-diagram.webp"
              alt="System diagram: an Angular admin dashboard talks to a Python queue manager over FastAPI, which drives web scrapers into a custom indexing pipeline that produces FAISS indexes for a vector DB and ArcGIS Online"
              width={2000}
              height={877}
              sizes="(max-width: 768px) 100vw, 720px"
              className="w-full h-auto squircle rounded-lg mt-4 mb-4"
            />
            <p>Here is a video of the chatbot in action, deployed for Rutherford County, TN:</p>
            <div className="relative w-full overflow-hidden squircle rounded-lg mt-4" style={{ aspectRatio: "560/315" }}>
              <iframe
                className="absolute inset-0 w-full h-full"
                src="https://www.youtube-nocookie.com/embed/QwKGDm2bjHQ?si=s41hxfUjoPWg6Xnu"
                title="AI Chatbots demo"
                allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
                referrerPolicy="strict-origin-when-cross-origin"
                allowFullScreen
              />
            </div>

              <h2 id="sf-sales" className="font-bold mt-8 mb-2 text-2xl">Sales Lead Identifier</h2>
              <p>The existing flow for identifying sales prospects was to manually web search government directories for leads. Thus, automation had huge potential benefit here.<br></br><br></br>Automation had been previously tested using web scraping, but yielded low accuracy results. I experimented with web search APIs, Playwright web scraping, and LLMs with web search like <code className="text-xs px-1.5 py-0.5 rounded-md" style={{ background: "var(--surface)", color: "var(--text-2)" }}>gpt-4o-mini-search-preview</code>. LLMs proved to be the most efficient. I integrated the Hunter.io API for email search and LangChain for orchestration. <br></br><br></br>The platform achieved 80% accuracy and saved 30+ hours of manual searching per week. This was my overall favourite project as I got to build it from scratch and pilot it.</p>

              <h2 id="sf-clients" className="font-bold mt-8 mb-2 text-2xl">Forward-Deployed Work</h2>
              <p>I can't disclose as much for this one, but I shipped 50+ feature requests across multiple projects. This work was interesting, and I learned how to manage stakeholders who are in charge of different parts of the tech stack.</p>
              <ul className="list-disc list-inside mt-2 mb-2 space-y-1" style={{ color: "var(--text-2)" }}>
                <li>UI improvements and bug fixes across map dashboards</li>
                <li>New API endpoints and database queries for client-specific data and features such as notes</li>
                <li>Improving usage of Google Maps API for better map indicators</li>
              </ul>

              <h2 id="sf-experience" className="font-bold mt-8 mb-2 text-2xl">The Experience</h2>
              <p>I integrated into the team's workflow pretty quickly, shipping code from day two. We were given a lot of ownership over our projects and I learned a lot about both software engineering and mapping technologies.</p>
            </div>
          </StaggeredContent>

          <StaggeredContent delay={500}>
            <div className="mb-8">
              <h2 id="sf-takeaways" className="font-bold mb-8 text-2xl">Takeaways</h2>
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
            </div>
          </StaggeredContent>

          {!isPanel && (
            <RelatedProjects currentId="safuture" />
          )}
        </main>

      </div>
    </AnimatedPage>
  )
}
