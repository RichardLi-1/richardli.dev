"use client"
import { useState, useEffect } from "react"
import { ExternalLink } from "lucide-react"
import { motion } from "framer-motion"
import { AnimatedPage } from "@/components/animated-page"
import { StaggeredContent } from "@/components/staggered-content"
import { AnimatedHeader } from "@/components/animated-header"
import { CaseStudyImage } from "@/components/case-study-image"
import { CaseStudyNav } from "@/components/case-study-nav"
import { CollapsibleDetails, itemVariants } from "@/components/collapsible-details"
import { RelatedProjects } from "@/components/related-projects"
import { TrackedExternalLink } from "@/components/tracked-external-link"
import { usePageViewTracker } from "@/hooks/use-page-view-tracker"

// Standard case study layout, same as app/transitplanner/page.tsx.

const SITE_URL = "https://bpat.ca/"

function Lead({ children }: { children: React.ReactNode }) {
  return <strong style={{ color: "var(--text)" }}>{children}</strong>
}

function Code({ children }: { children: React.ReactNode }) {
  return (
    <code className="text-sm px-1 py-0.5 rounded" style={{ background: "var(--surface)", color: "var(--text)" }}>
      {children}
    </code>
  )
}

export default function BPATPage() {
  usePageViewTracker()
  // Phones get no extra top padding, same as the other case studies
  const [isMobile, setIsMobile] = useState(false)
  useEffect(() => {
    const check = () => setIsMobile(window.innerWidth < 768)
    check()
    window.addEventListener("resize", check)
    return () => window.removeEventListener("resize", check)
  }, [])

  return (
    <AnimatedPage>
      {/* Ids match the <h2 id>s below, in page order */}
      <CaseStudyNav sections={[
        { id: "origins", label: "Origins" },
        { id: "cyclic", label: "Cyclic" },
        { id: "considerations", label: "Considerations" },
        { id: "tradeoffs", label: "Tradeoffs" },
        { id: "results", label: "Results" },
        { id: "takeaways", label: "Takeaways" },
      ]} />
      <div className="mx-auto">
        <AnimatedHeader currentPage="/bpat" />

        <main className="max-w-3xl mx-auto py-6 px-[var(--page-gutter)] space-y-6 [&_p]:text-[var(--text-2)] [&_li]:text-[var(--text-2)]" style={{ paddingTop: isMobile ? "0px" : "40px" }}>
          <StaggeredContent delay={0}>
            <div className="relative mb-1">
              <div className="mb-2 flex items-start justify-between gap-x-4">
                <h2 className="text-4xl font-bold mb-0">Modernizing engineering at the Bike Parking Alliance of Toronto</h2>
                <TrackedExternalLink
                  projectId="bpat"
                  linkLabel="Website icon"
                  location="header links"
                  href={SITE_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label="BPAT website (opens in a new tab)"
                  className="inline-flex shrink-0 rounded-md p-2 text-[var(--text-3)] transition-colors hover:text-[var(--text)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--text-3)]"
                >
                  <ExternalLink className="h-5 w-5" />
                </TrackedExternalLink>
              </div>
            </div>
          </StaggeredContent>

          <StaggeredContent delay={100}>
            <CaseStudyImage
              src="/images/projects/experiments/bpat-site.jpg"
              alt="The bpat.ca homepage"
              width={1600}
              height={862}
              loading="eager" // first thing on the page, so don't wait for scrolling
              className="w-full h-auto squircle rounded-lg"
              style={{ borderRadius: 16 }}
            />
          </StaggeredContent>

          <StaggeredContent delay={300}>
            <CollapsibleDetails labels={["Role", "Stats", "Links", "Overview", "Technologies"]} animateContent>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-8 mb-12">
                <div className="space-y-6">
                  <motion.div variants={itemVariants}>
                    <p className="section-label mb-2">Role</p>
                    <p>Head of software engineering</p>
                  </motion.div>
                  <motion.div variants={itemVariants}>
                    <p className="section-label mb-2">Stats</p>
                    <div className="space-y-1">
                      <p>1–5 min from WhatsApp message to live site</p>
                      <p>0 GitHub accounts needed to make an edit</p>
                      <p>Anyone with permissions can ship changes</p>
                    </div>
                  </motion.div>
                  <motion.div variants={itemVariants}>
                    <p className="section-label mb-2">Links</p>
                    <TrackedExternalLink
                      projectId="bpat"
                      linkLabel="bpat.ca"
                      location="links section"
                      href={SITE_URL}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="flex items-center gap-2 hover:underline"
                    >
                      <ExternalLink className="w-4 h-4" />
                      bpat.ca
                    </TrackedExternalLink>
                  </motion.div>
                </div>
                <div>
                  <motion.div variants={itemVariants}>
                    <p className="section-label mb-2">Overview</p>
                    <p>
                      Our site is custom React, so for a long time I was the only one who could edit it. Now
                      anyone on the team can ask for a change in WhatsApp and see it live in minutes.
                    </p>
                  </motion.div>
                  <motion.div variants={itemVariants}>
                    <p className="section-label mb-2 mt-4">Technologies</p>
                    <p>React, Bikespace API, WhatsApp, coding agents, GitHub</p>
                  </motion.div>
                </div>
              </div>
            </CollapsibleDetails>
          </StaggeredContent>

          <StaggeredContent delay={350}>
            <div className="py-8">
              <p className="section-label mb-2">The Mission</p>
              <p className="text-3xl leading-snug" style={{ color: "var(--text)" }}>
                Make the website something the whole team can change, not just the web developer.
              </p>
            </div>
          </StaggeredContent>

          <StaggeredContent delay={400}>
            <div className="mb-8">
              <h2 id="origins" className="font-bold mb-3 text-2xl">Origins</h2>
              <p className="mb-4">
                BPAT&apos;s predecessor organization, the Lawrence Prospect, used a Wix site.
              </p>
              <p className="mb-4">
                Developing the site using React rather than using a website builder had benefits, such as
                creating a custom map using the Bikespace API to use their existing system to view and report
                bike parking. However, it also meant that only the web developer (me) was able to make edits.
              </p>

              <h2 id="cyclic" className="font-bold mt-8 mb-4 text-2xl">Cyclic</h2>
              <p className="mb-4">
                As Hafeez (BPAT&apos;s founder) sent me requests, I figured that this could be fully automated
                using a WhatsApp integration, similar to the Devin integration on Slack.
              </p>
              <div className="mb-4 flex items-center gap-4">
                <img src="/images/projects/bpat/cyclic-logo.svg" alt="Cyclic logo" width={48} height={48} className="shrink-0" />
                <p>I named the agent <Lead>Cyclic</Lead>.</p>
              </div>

              <h2 id="considerations" className="font-bold mt-8 mb-4 text-2xl">Considerations</h2>
              {/* Facts here come from the Cyclic README in the bpat repo (apps/cyclic/README.md) */}
              <p className="mb-4">
                Cyclic is a small software factory: a message goes in, and a pull request comes out.
                Everything in between (branches, installs, checks) has to stay out of sight, because the
                people using it have never needed GitHub and shouldn&apos;t have to start.
              </p>

              <h3 className="font-semibold mt-4 mb-2 text-lg">No new tool to learn</h3>
              <p className="mb-2">
                A dashboard or request form would give the agent tidier input, but it&apos;s one more thing to
                sign up for and remember. The team already texts, so WhatsApp is the whole interface. There are
                two commands, <Code>help</Code> and <Code>status</Code>, and everything else is plain English.
              </p>

              <h3 className="font-semibold mt-4 mb-2 text-lg">Vague requests are fine</h3>
              <p className="mb-2">
                Not every message is a ready-made ticket. If someone asks a question or isn&apos;t specific
                enough, Cyclic texts back instead of guessing and opening a pull request nobody wanted.
              </p>

              <h3 className="font-semibold mt-4 mb-2 text-lg">Quality control is built in</h3>
              <p className="mb-2">
                Someone who doesn&apos;t code can&apos;t tell from a diff that a change broke the build, so the
                factory has to catch it. Cyclic runs the app&apos;s checks itself before it finishes, and if any
                fail, the pull request opens as a draft.
              </p>

              <h3 className="font-semibold mt-4 mb-2 text-lg">One repo, so nobody has to say where</h3>
              <p className="mb-2">
                All work is done within BPAT&apos;s monorepo. People describe what they want, and Cyclic finds
                the right app. A brand new tool gets its own folder, with a README and tests.
              </p>

              <h3 className="font-semibold mt-4 mb-2 text-lg">Brief replies</h3>
              <p className="mb-2">
                A full log of every step would be useful to me and noise to everyone else. Agent responses are
                kept brief to avoid flooding WhatsApp threads, and each job ends with a single link.
              </p>

              <h2 id="tradeoffs" className="font-bold mt-8 mb-4 text-2xl">Tradeoffs</h2>
              <p className="mb-4">
                Cyclic is deliberately simple: one Perl file, a hand-rolled HTTP server, and a TSV file as its
                database. Nothing needs installing beyond the Perl that ships with macOS, but it handles one
                request at a time and reinstalls every dependency on each job.
              </p>

              <h3 className="font-semibold mt-4 mb-2 text-lg">Pull requests, not pushes</h3>
              <p className="mb-2">
                The fastest setup would let the agent push straight to main, but then nobody sees a change
                before it&apos;s live. Instead, Cyclic works on its own branch, opens a pull request, and texts
                back the link. A person still reviews and merges every change.
              </p>

              <h3 className="font-semibold mt-4 mb-2 text-lg">No shell</h3>
              <p className="mb-2">
                A terminal would let the model do almost anything, including things I don&apos;t want on the
                machine hosting it. Instead it gets five fixed tools: edit files, search the code, run the
                app&apos;s checks, view its diff, and submit. The cost is that it can&apos;t open the site in a
                browser to see what it changed. Those checks still run code the agent wrote, so only people
                I&apos;d hand my laptop to can message it.
              </p>

              <h3 className="font-semibold mt-4 mb-2 text-lg">No memory</h3>
              <p className="mb-2">
                Every message starts a fresh job in its own copy of the repo, so jobs never step on each other.
                The downside is that &ldquo;now make it blue&rdquo; after a PR opens starts an unrelated job, so
                each message has to describe the whole task.
              </p>

              <h3 className="font-semibold mt-4 mb-2 text-lg">No hosting</h3>
              <p className="mb-2">
                It runs on a laptop behind a tunnel, which costs nothing but stops whenever the laptop sleeps.
              </p>
              <p className="mt-4 mb-4" style={{ color: "var(--text-3)" }}>More details and images coming soon.</p>

              <h2 id="results" className="font-bold mt-8 mb-4 text-2xl">Results</h2>
              <p className="mb-4">
                Anyone with permissions is now able to make adjustments to our site and see changes deployed
                within 1–5 minutes, without having to create a GitHub account, clone the BPAT repo, learn to
                use coding agents, push changes, and manage deployments.
              </p>
              <p className="mb-4">This also allowed the team to develop internal tooling like custom workflows for QGIS.</p>

              <h2 id="takeaways" className="font-bold mt-8 mb-4 text-2xl">Takeaways</h2>
              <p className="mb-4">
                As much as I loved doing a lot of the manual coding work for BPAT, as it was one of my few
                opportunities to code by hand and reinforce my basics, I now have more time on my hands with
                less web development duties!
              </p>
              <p className="mb-4">
                Check out BPAT at{" "}
                <TrackedExternalLink
                  projectId="bpat"
                  linkLabel="bpat.ca"
                  location="case study body"
                  href={SITE_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="underline"
                  style={{ color: "var(--text)" }}
                >
                  bpat.ca
                </TrackedExternalLink>
                .
              </p>
            </div>
          </StaggeredContent>

          {/* BPAT isn't in mainProjects, so this falls back to the first case study */}
          <RelatedProjects currentId="bpat" />
        </main>
      </div>
    </AnimatedPage>
  )
}
