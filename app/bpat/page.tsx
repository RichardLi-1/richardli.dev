"use client"
import { AnimatedPage } from "@/components/animated-page"
import { StaggeredContent } from "@/components/staggered-content"
import { AnimatedHeader } from "@/components/animated-header"
import { TrackedExternalLink } from "@/components/tracked-external-link"
import { CaseStudyImage } from "@/components/case-study-image"
import { usePageViewTracker } from "@/hooks/use-page-view-tracker"
import { useEndSlowdownScroll } from "@/hooks/use-end-slowdown-scroll"
import {
  BACKDROP_MASK,
  BracketLabel,
  CollaborateCTA,
  CornerBrackets,
  Highlight,
  KeyResults,
  PullQuote,
  ReadMoreProjects,
  ShareButtons,
  SidebarField,
  SidebarTags,
  SLAB,
  StoryBody,
  StoryHero,
  type Quote,
  type Stat,
} from "@/components/customer-story"

// Same "customer story" layout as app/amd/case-study and app/transitplanner/case-study

const SITE_URL = "https://bpat.ca/"
const SCREENSHOT = "/images/projects/experiments/bpat-site.jpg" // also the /experiments card image
// The bike racks from SCREENSHOT, cropped (cwebp -crop 830 160 770 702) to leave out
// the site's own headline and nav, which showed through behind this page's title
const HERO_BACKDROP = "/images/projects/bpat/hero-backdrop.webp"
// Copied from the bpat repo (apps/cyclic/assets/logo.svg) so it ships with this site
const CYCLIC_LOGO = "/images/projects/bpat/cyclic-logo.svg"

// Shown in the hero and repeated in the Key Results box
const STATS: Stat[] = [
  { value: "1–5 min", label: "From WhatsApp message to live site" },
  { value: "0", label: "GitHub accounts needed to make an edit" },
  { value: "Anyone", label: "With permissions can ship changes" },
]

// TODO: paste real quotes (e.g. Hafeez on what changed for the team).
// While a slot is null, the page shows a dashed placeholder in development
// and nothing at all in production.
const QUOTES: { problem: Quote | null; results: Quote | null } = {
  problem: null,
  results: null,
}

export default function BPATPage() {
  usePageViewTracker()
  useEndSlowdownScroll() // experimental: scrolling eases off near the bottom

  return (
    <AnimatedPage>
      <div className="page-bg min-h-screen">
        <AnimatedHeader currentPage="/bpat" />

        <StoryHero
          title={<><Highlight>Modernizing engineering</Highlight> at the Bike Parking Alliance of Toronto</>}
          subtitle="Our site is custom React, so for a long time I was the only one who could edit it. Now anyone on the team can ask for a change in WhatsApp and see it live in minutes."
          stats={STATS}
          backdrop={
            <div
              aria-hidden="true"
              className="absolute inset-y-0 right-0 w-full opacity-30 md:w-[60%] md:opacity-80"
              style={{
                backgroundImage: `url(${HERO_BACKDROP})`,
                backgroundSize: "cover",
                // When cover has to crop (wide, short heroes), keep the bottom edge,
                // where the bike racks are, and trim the sky instead.
                // 📖 Learn: CSS background-position with background-size: cover
                backgroundPosition: "center bottom",
                ...BACKDROP_MASK,
              }}
            />
          }
        />

        <StoryBody
          sidebar={
            <>
              <ShareButtons title="Modernizing Engineering at BPAT" />
              <SidebarField label="Category">Blog</SidebarField>
              <SidebarField label="Organization">Bike Parking Alliance of Toronto</SidebarField>
              <SidebarField label="Role">Head of software engineering</SidebarField>
              <SidebarField label="Pain point" divider>
                A custom-built site that only one person could edit.
              </SidebarField>
              <SidebarField label="Built with" divider>
                <SidebarTags tags={["React", "Bikespace API", "WhatsApp", "Coding agents", "GitHub"]} />
              </SidebarField>

              <div className="p-6" style={SLAB}>
                <p className="text-lg">See it live.</p>
                <p className="mt-1" style={{ color: "var(--text-3)" }}>Find or request bike parking in Toronto.</p>
                <TrackedExternalLink
                  projectId="bpat"
                  linkLabel="Visit bpat.ca"
                  location="case study sidebar"
                  href={SITE_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="mt-5 inline-block transition-transform duration-150 hover:scale-95"
                >
                  <CornerBrackets>Visit bpat.ca →</CornerBrackets>
                </TrackedExternalLink>
              </div>
            </>
          }
        >
          <StaggeredContent delay={300}>
            <p className="story-lead text-2xl leading-snug" style={{ color: "var(--text)" }}>
              Make the website something the whole team can change, not just the web developer.
            </p>
          </StaggeredContent>

          {/* ── Problem ── */}
          <section className="mt-16 space-y-5" style={{ color: "var(--text-2)" }}>
            <BracketLabel>The problem</BracketLabel>
            <h2 className="text-2xl" style={{ color: "var(--text)" }}>Custom code, one editor</h2>
            <p>
              BPAT&apos;s predecessor organization, the Lawrence Prospect, used a Wix site.
            </p>
            <p>
              Developing the site using React rather than using a website builder had benefits, such as
              creating a custom map using the Bikespace API to use their existing system to view and report
              bike parking. However, it also meant that only the web developer (me) was able to make edits.
            </p>
            <PullQuote quote={QUOTES.problem} slot="problem" />
          </section>

          {/* ── Solution ── */}
          <section className="mt-16 space-y-5" style={{ color: "var(--text-2)" }}>
            <BracketLabel>The solution</BracketLabel>
            <h2 className="text-2xl" style={{ color: "var(--text)" }}>Site edits from WhatsApp</h2>
            <p>
              As Hafeez (BPAT&apos;s founder) sent me requests, I figured that this could be fully automated
              using a WhatsApp integration, similar to the Devin integration on Slack.
            </p>
            {/* A <p> (not a <div>) so it gets the same line-length cap as the other paragraphs.
                flex + items-center vertically centres the line of text on the logo.
                📖 Learn: flexbox align-items */}
            <p className="flex items-center gap-4">
              <img src={CYCLIC_LOGO} alt="Cyclic logo" width={48} height={48} className="shrink-0" />
              <span>
                I named the agent{" "}
                <strong style={{ color: "var(--text)", fontWeight: 500 }}>Cyclic</strong>.
              </span>
            </p>
          </section>

          {/* ── Considerations ── */}
          {/* Bold lead-in + colon, per CASE_STUDY_VOICE.md. These are <p>s rather than a
              <ul> because .story-article caps line length on p tags only (globals.css). */}
          <section className="mt-16 space-y-5" style={{ color: "var(--text-2)" }}>
            <BracketLabel>Considerations</BracketLabel>
            <h2 className="text-2xl" style={{ color: "var(--text)" }}>Made for a group chat</h2>
            <p>
              <strong style={{ color: "var(--text)", fontWeight: 500 }}>Brief replies:</strong> Agent
              responses are kept brief to avoid flooding WhatsApp threads.
            </p>
            <p>
              <strong style={{ color: "var(--text)", fontWeight: 500 }}>One repo:</strong> All work is done
              within BPAT&apos;s monorepo.
            </p>
            {/* TODO(Richard): add the "Repos" consideration from your notes here, same format */}
          </section>

          {/* ── Tradeoffs ── */}
          {/* Same bold lead-in <p> pattern as Considerations. Each one is sourced from the
              Cyclic README in the bpat repo (apps/cyclic/README.md), so keep them in sync. */}
          <section className="mt-16 space-y-5" style={{ color: "var(--text-2)" }}>
            <BracketLabel>Tradeoffs</BracketLabel>
            <h2 className="text-2xl" style={{ color: "var(--text)" }}>Scrappy on purpose</h2>
            <p>
              Cyclic is deliberately simple: one Perl file, a hand-rolled HTTP server, and a TSV file as its
              database. Nothing needs installing beyond the Perl that ships with macOS, but it handles one
              request at a time and reinstalls every dependency on each job.
            </p>
            <p>
              <strong style={{ color: "var(--text)", fontWeight: 500 }}>Pull requests, not pushes:</strong> The
              fastest setup would let the agent push straight to main, but then nobody sees a change before
              it&apos;s live. Instead, Cyclic works on its own branch, opens a pull request, and texts back the
              link. A person still reviews and merges every change.
            </p>
            <p>
              <strong style={{ color: "var(--text)", fontWeight: 500 }}>No shell:</strong> A terminal would let
              the model do almost anything, including things I don&apos;t want on the machine hosting it. Instead
              it gets five fixed tools: edit files, search the code, run the app&apos;s checks, view its diff, and
              submit. The cost is that it can&apos;t open the site in a browser to see what it changed. Those
              checks still run code the agent wrote, so only people I&apos;d hand my laptop to can message it.
            </p>
            <p>
              <strong style={{ color: "var(--text)", fontWeight: 500 }}>No memory:</strong> Every message starts
              a fresh job in its own copy of the repo, so jobs never step on each other. The downside is that
              &ldquo;now make it blue&rdquo; after a PR opens starts an unrelated job, so each message has to
              describe the whole task.
            </p>
            <p>
              <strong style={{ color: "var(--text)", fontWeight: 500 }}>No hosting:</strong> It runs on a laptop
              behind a tunnel, which costs nothing but stops whenever the laptop sleeps.
            </p>
            <p style={{ color: "var(--text-3)" }}>More details and images coming soon.</p>
          </section>

          {/* ── Results ── */}
          <section className="mt-16 space-y-5" style={{ color: "var(--text-2)" }}>
            <BracketLabel>The results</BracketLabel>
            <h2 className="text-2xl" style={{ color: "var(--text)" }}>No GitHub account required</h2>
            <p>
              Anyone with permissions is now able to make adjustments to our site and see changes deployed
              within 1–5 minutes, without having to create a GitHub account, clone the BPAT repo, learn to
              use coding agents, push changes, and manage deployments.
            </p>
            <p>This also allowed the team to develop internal tooling like custom workflows for QGIS.</p>
          </section>

          <KeyResults eyebrow="Since launch" stats={STATS} />

          <CaseStudyImage
            src={SCREENSHOT}
            alt="The bpat.ca homepage"
            width={1600}
            height={862}
            loading="lazy"
            className="mt-4 h-auto w-full"
          />

          <PullQuote quote={QUOTES.results} slot="results" />

          {/* ── Takeaways ── */}
          <section className="mt-16 space-y-5" style={{ color: "var(--text-2)" }}>
            <BracketLabel>Takeaways</BracketLabel>
            <h2 className="text-2xl" style={{ color: "var(--text)" }}>Less web dev, more time</h2>
            <p>
              As much as I loved doing a lot of the manual coding work for BPAT, as it was one of my few
              opportunities to code by hand and reinforce my basics, I now have more time on my hands with
              less web development duties!
            </p>
            <p>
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
          </section>
        </StoryBody>

        {/* currentId only filters out a matching project; BPAT isn't in mainProjects,
            so this shows the first three case studies */}
        <ReadMoreProjects currentId="bpat" />

        <CollaborateCTA
          label="Talk shop"
          heading="Let's Talk Coding Agents"
          placeholder="What are you building..."
          buttonLabel="Reach out"
          subject="Coding Agents"
          intro="I read your BPAT post and wanted to talk about coding agents for small teams. Here's what I'm working on:"
        />
      </div>
    </AnimatedPage>
  )
}
