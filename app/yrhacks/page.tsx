"use client"
// Glisse liquid-glass button (experimental, see components/animated-header.tsx)
import { Button } from "glisse"
import { useState, useEffect } from "react"
import { AnimatedPage } from "@/components/animated-page"
import { StaggeredContent } from "@/components/staggered-content"
import { AnimatedHeader } from "@/components/animated-header"
import { RelatedProjects } from "@/components/related-projects"
import { usePageViewTracker } from "@/hooks/use-page-view-tracker"
import { useIsPanel } from "@/hooks/use-is-panel"
import { X, ArrowUpRight } from "lucide-react"
import { CollapsibleDetails, itemVariants } from "@/components/collapsible-details"
import { motion } from "framer-motion"
import { CaseStudyImage } from "@/components/case-study-image"

export default function YRHacksProjectPage() {
  usePageViewTracker()
  const isPanel = useIsPanel()
  const [isMobile, setIsMobile] = useState(false)
  useEffect(() => {
    const check = () => setIsMobile(window.innerWidth < 768)
    check()
    window.addEventListener("resize", check)
    return () => window.removeEventListener("resize", check)
  }, [])
  const [showAllTeam, setShowAllTeam] = useState(false) // State to manage visibility

  const fullTeamMembers = [
    { name: "Ray Tan", linkedin: "https://www.linkedin.com/in/ray-tan-054ab4228/" },
    { name: "Matthew Huang", linkedin: "https://www.linkedin.com/in/matthew-huang-26385b276/" },
    { name: "Tristan Pinzari", linkedin: "https://www.linkedin.com/in/tristan-pinzari-7aa10b2b4/" },
    { name: "Vincent Qu", linkedin: "https://www.linkedin.com/in/vincentqu888/" },
    { name: "Conan Yu" },
    { name: "Aubree Lianto", linkedin: "https://www.linkedin.com/in/aubree-lianto/" },
    { name: "Edward Drobnis", linkedin: "https://www.linkedin.com/in/edward-drobnis/" },
    { name: "Maha Jamil", linkedin: "https://www.linkedin.com/in/maha-jamil-a83409289/" },
    { name: "Vivian Wu" },
    { name: "Tommy Shan" },
    { name: "Alex Chan" },
    { name: "Abigail Choy" },
  ]

  return (
    <AnimatedPage>
      <div className="min-h-screen page-bg">
        <AnimatedHeader
          currentPage="/yrhacks"
          rightLinks={[{ href: "", text: "Website", external: true }]}
        />
        {isPanel && <div style={{ position: "fixed", top: 16, right: 16, display: "flex", gap: 6, zIndex: 50 }}>
          <Button icon={<ArrowUpRight className="w-4 h-4" />} onClick={() => window.parent.postMessage({ type: "panel-action", action: "open" }, "*")} aria-label="Open in full page" />
          <Button icon={<X className="w-4 h-4" />} onClick={() => window.parent.postMessage({ type: "panel-action", action: "close" }, "*")} aria-label="Close panel" />
        </div>}

        <main className="max-w-3xl mx-auto py-6 px-[var(--page-gutter)] space-y-8 [&_p]:text-[var(--text-2)]" style={{ paddingTop: isMobile ? "0px" : "60px" }}>
          <StaggeredContent delay={0}>
            {" "}
            {/* Changed from 200 */}
            <div className="text-left mb-8">
              <h1 className="text-3xl font-bold italic mb-2 flex items-left justify-left gap-2">
                <CaseStudyImage
                  src="/images/projects/yrhacks/logo.png"
                  alt="YRHacks Logo"
                  className="w-8 h-8 object-contain" // Adjusted size for title
                />
                YRHacks
              </h1>
              <p className="text-lg text-[var(--text-2)]">Community, 2025</p>
            </div>
          </StaggeredContent>

          <StaggeredContent delay={100}>
            {" "}
            {/* Changed from 400 */}
            {/* Hero Image */}
            <div className="relative mb-8 aspect-video w-full bg-[var(--surface)] overflow-hidden rounded-lg">
              <CaseStudyImage src="/images/projects/yrhacks/crowd.jpeg" alt="YRHacks event photos" className="w-full h-full object-cover" />
            </div>
          </StaggeredContent>

          {/* Project Details Grid */}
          <StaggeredContent delay={300}>
            {" "}
            {/* Changed from 600 */}
            <CollapsibleDetails labels={["Timeline", "Team", "Overview"]} animateContent>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-8 mb-12">
              <div className="space-y-6">
                <motion.div variants={itemVariants}>
                  <p className="section-label mb-2">Timeline</p>
                  <p className="text-[var(--text-2)]">10 months, June 2024-April 2025</p>
                </motion.div>

                <motion.div variants={itemVariants}>
                  <p className="section-label mb-2">Team</p>
                  <div className="space-y-1 text-[var(--text-2)]">
                    <a href="https://www.linkedin.com/in/fiona--cai/" className="underline">
                      <p>Fiona Cai</p>
                    </a>
                    <a href="https://www.linkedin.com/in/cici-guo/" className="underline">
                      <p>Cici Guo</p>
                    </a>
                    <a href="https://www.linkedin.com/in/aayan-karmali/" className="underline">
                      <p>Aayan Karmali</p>
                    </a>
                    {!showAllTeam && (
                      <p
                        className="underline cursor-pointer hover: transition-colors"
                        onClick={() => setShowAllTeam(true)}
                      >
                        And many more amazing team members...
                      </p>
                    )}
                    {showAllTeam && (
                      <>
                        {fullTeamMembers.map((member, index) => (
                          <div key={index}>
                            {member.linkedin ? (
                              <a href={member.linkedin} className="underline" target="_blank" rel="noopener noreferrer">
                                <p>{member.name}</p>
                              </a>
                            ) : (
                              <p>{member.name}</p>
                            )}
                          </div>
                        ))}
                      </>
                    )}
                  </div>
                </motion.div>
              </div>

              <motion.div variants={itemVariants}>
                <p className="section-label mb-2">Overview</p>
                <div className="space-y-4 text-[var(--text-2)]">
                  <p>YRHacks is Canada's largest high school hackathon, and a unique offering from the York Region District School Board. This year, we had 250+ hackers.</p>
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
                TODO: What was the goal of YRHacks?
              </p>
            </div>
          </StaggeredContent>
*/}

          <StaggeredContent delay={1000}>
            {" "}
            {/* Changed from 1300 */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-8 mb-12">
              <div className="space-y-6">
                <CaseStudyImage
                  src="/images/projects/yrhacks/photo-1.jpeg"
                  alt="Preparing bubble tea"
                />
              </div>

              <div>
                <h3 className="font-bold mb-2">Fiona put it best</h3>
                <div className="space-y-4 text-[var(--text-2)]">
                  <p>
                    "What makes YRHacks truly special isn’t just the 71 awesome projects that are created within 24
                    hours—it’s the energy. It feels like a thriving school club, yet it brings together students from
                    all over the board and supports them with resources that go far beyond what any club could offer. I
                    absolutely love witnessing teams that form on the spot, the late nights, the last-minute pivots, and
                    all the small wins that add up to an unforgettable experience. If there’s one thing I’ve learned in
                    my three years of organizing YRHacks, it’s that the moments that stick aren’t always the milestones
                    — it’s the tiny, chaotic, hilarious in-betweens. The hallway chats, the group laughs, and the bubble
                    tea marathon (400 cups, to be exact — 🍵 matcha, OG, and taro). These are the memories I’ll carry
                    with me."
                  </p>
                </div>
              </div>
            </div>
          </StaggeredContent>

          <StaggeredContent delay={1000}>
            {" "}
            {/* Changed from 1300 */}
            {/* Team Photo */}
            <div className="relative mb-8 aspect-video w-full bg-[var(--surface)] overflow-hidden">
              <img src="/placeholder.svg" alt="YRHacks lanyards" className="w-full h-full object-cover" />
            </div>
            <p className="text-[var(--text-2)]">
              I designed lanyards! YRHacks regulars noted that the lanyards improved from last year.
            </p>
          </StaggeredContent>

          <StaggeredContent delay={1000}>
            {" "}
            {/* Changed from 1300 */}
            {/* Team Photo */}
            <div className="relative aspect-video w-full bg-[var(--surface)] overflow-hidden">
              <CaseStudyImage src="/images/projects/yrhacks/photo-2.jpeg" alt="YRHacks image 2" className="w-full h-full object-cover" />
            </div>
            <p className="text-[var(--text-2)]">
              Organizing YRHacks was truly a fun experience. Knowing how transformative YRHacks was for me as my first hackathon, I'm glad to have helped make the same experience happen for everyone who participated this year.
            </p>
          </StaggeredContent>

          <StaggeredContent delay={1000}>
            {" "}
            {/* Changed from 1300 */}
            {/* Team Photo */}
            <div className="relative mb-8 aspect-video w-full bg-[var(--surface)] overflow-hidden">
              <CaseStudyImage
                src="/images/projects/yrhacks/station-photo.jpg"
                alt="YRHacks team photo"
                className="w-full h-full object-cover"
              />
            </div>
            <p className="text-[var(--text-2)]">
              This was one of the most talent-packed teams I've been apart of. There was a lot to learn from everyone there, and getting to know everyone over these 10 months was amazing. I'm grateful to them for taking a chance on
              me.
            </p>
          </StaggeredContent>
          {!isPanel && (
            <RelatedProjects currentId="yrhacks" />
          )}
        </main>

        <StaggeredContent delay={1100}>
        </StaggeredContent>
      </div>
    </AnimatedPage>
  )
}
