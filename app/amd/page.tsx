"use client"
// Glisse liquid-glass button (experimental, see components/animated-header.tsx)
import { Button } from "glisse"
import { AnimatedPage } from "@/components/animated-page"
import { StaggeredContent } from "@/components/staggered-content"
import { AnimatedHeader } from "@/components/animated-header"
import { X, ArrowUpRight, Lock, Users } from "lucide-react"
import { Fragment, useState, useEffect, useRef, type CSSProperties } from "react"
import { usePageViewTracker } from "@/hooks/use-page-view-tracker"
import { RelatedProjects } from "@/components/related-projects"
import { useIsPanel } from "@/hooks/use-is-panel"
import { CaseStudyNav } from "@/components/case-study-nav"
import { CollapsibleDetails, itemVariants } from "@/components/collapsible-details"
import { motion, useInView } from "framer-motion"
import { TrackedExternalLink } from "@/components/tracked-external-link"
import { AmdAtmosphere } from "@/components/amd-atmosphere"
import { CaseStudyImage } from "@/components/case-study-image"

// Prefilled mailto for the confidential card. encodeURIComponent-style escaping is
// written out literally here (%20, %0A) to match how the other case studies do it.
const CONFIDENTIAL_MAILTO =
  "mailto:r575li@uwaterloo.ca?subject=AMD%20Case%20Study&body=Hi%20Richard%2C%0A%0AI%27d%20like%20to%20hear%20more%20about%20your%20work%20at%20AMD.%0A%0A"

// ── Takeaway icons ──
// lucide doesn't have either of these shapes, so they're drawn by hand with the
// same settings lucide uses (24×24 grid, 2px round strokes, currentColor) so they
// match the Users icon beside them. Size and colour come from className/style.
// 📖 Learn: SVG viewBox and paths — https://developer.mozilla.org/en-US/docs/Web/SVG/Tutorial/Paths
type IconProps = { className?: string; style?: CSSProperties }

const ICON_SVG_PROPS = {
  xmlns: "http://www.w3.org/2000/svg",
  viewBox: "0 0 24 24",
  fill: "none",
  stroke: "currentColor",
  strokeWidth: 2,
  strokeLinecap: "round" as const,
  strokeLinejoin: "round" as const,
  "aria-hidden": true, // decorative: the heading next to it already says what it means
}

/** A desktop tower with a monitor standing in front of it. */
function PcWithMonitorIcon({ className, style }: IconProps) {
  return (
    <svg {...ICON_SVG_PROPS} className={className} style={style}>
      {/* Tower, at the back. Its left edge stops at y=8 and resumes at y=17 so it
          disappears behind the monitor instead of showing through it. */}
      <path d="M13 8V4a2 2 0 0 1 2-2h5a2 2 0 0 1 2 2v15a2 2 0 0 1-2 2h-5a2 2 0 0 1-2-2v-2" />
      <path d="M16 5h3" /> {/* drive bay */}
      <path d="M19 18h.01" /> {/* power light: a zero-length line with round caps draws a dot */}
      {/* Monitor, in front */}
      <rect x="2" y="8" width="14" height="9" rx="2" />
      <path d="M9 17v4" /> {/* stand */}
      <path d="M6 21h6" /> {/* base */}
    </svg>
  )
}

/** A circle with six small dots around it: pieces of context gathered around a model. */
function ContextDotsIcon({ className, style }: IconProps) {
  return (
    <svg {...ICON_SVG_PROPS} className={className} style={style}>
      <circle cx="12" cy="12" r="3" />
      {/* Six dots, 60° apart, 8.5 units from the centre (x = 12 ± 8.5·sin60°, y = 12 ± 8.5·cos60°).
          r=1 with a 2px stroke fills in, so each one reads as a solid dot. */}
      <circle cx="12" cy="3.5" r="1" />
      <circle cx="19.36" cy="7.75" r="1" />
      <circle cx="19.36" cy="16.25" r="1" />
      <circle cx="12" cy="20.5" r="1" />
      <circle cx="4.64" cy="16.25" r="1" />
      <circle cx="4.64" cy="7.75" r="1" />
    </svg>
  )
}

// The next three are for the last three takeaways. lucide does have Scaling,
// Megaphone and Brain icons, but these are drawn to match the two above and to
// carry each takeaway's idea (the brain is missing a piece).

/** A small box with an arrow growing out of it into a big box: start small, then scale up. */
function ScaleUpIcon({ className, style }: IconProps) {
  return (
    <svg {...ICON_SVG_PROPS} className={className} style={style}>
      <rect x="3" y="14" width="7" height="7" rx="1" /> {/* the small start */}
      {/* The big box. Its outline stops short at the bottom-left corner, where the small box sits. */}
      <path d="M3 10V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-5" />
      <path d="M11 13l6-6" /> {/* arrow shaft */}
      <path d="M12 7h5v5" /> {/* arrow head */}
    </svg>
  )
}

/** A megaphone: owning a project means doing its outreach too. */
function MegaphoneIcon({ className, style }: IconProps) {
  return (
    <svg {...ICON_SVG_PROPS} className={className} style={style}>
      {/* Mouthpiece on the left, cone opening to the right */}
      <path d="M3 10.5v3A1.5 1.5 0 0 0 4.5 15H6l8 4.5v-15L6 9H4.5A1.5 1.5 0 0 0 3 10.5z" />
      <path d="M6 9v6" /> {/* where the mouthpiece meets the cone */}
      <path d="M7.5 15.5 9 20" /> {/* handle */}
      {/* Two sound waves: arcs whose ends sit straight above and below each other */}
      <path d="M17.5 9.5a3.5 3.5 0 0 1 0 5" />
      <path d="M20.5 7a7 7 0 0 1 0 10" />
    </svg>
  )
}

/** A brain whose top-right lobe has broken off and is drifting away: thinking handed off to AI. */
function BrainDriftIcon({ className, style }: IconProps) {
  return (
    <svg {...ICON_SVG_PROPS} className={className} style={style}>
      {/* Left half: a chain of small arcs, each one a bump of the brain's outline */}
      <path d="M12 6a2.5 2.5 0 0 0-5 0a2.5 2.5 0 0 0-2.5 4.5a2.5 2.5 0 0 0 .5 5a3 3 0 0 0 7 2.5" />
      {/* Right half: the mirror image (sweep flag 1 instead of 0), minus the top-right bump */}
      <path d="M12 6a2.5 2.5 0 0 1 2.5-2.5" />
      <path d="M19.5 10.5a2.5 2.5 0 0 1-.5 5a3 3 0 0 1-7 2.5" />
      <path d="M12 6v12" /> {/* the line between the two halves */}
      {/* The missing bump, as two pieces drifting off */}
      <circle cx="18.5" cy="5.5" r="1" />
      <circle cx="21.5" cy="2.5" r="0.5" />
    </svg>
  )
}

// The words that fall off the line when the "Avoiding AI brain offloading" takeaway is hovered
// (.takeaway-fall-word in app/globals.css). Each one drops 70ms after the one
// before it and tilts its own way, so they don't fall as one stiff block.
const FALLING_WORDS = [
  { word: "lose", tilt: "-9deg" },
  { word: "track", tilt: "6deg" },
  { word: "of", tilt: "-4deg" },
  { word: "the", tilt: "11deg" },
  { word: "project", tilt: "-7deg" },
]

// Bold lead-in for list-style paragraphs ("Efficiency: ...")
function Lead({ children }: { children: React.ReactNode }) {
  return <strong style={{ color: "var(--text)" }}>{children}</strong>
}

export default function AMDPage() {
  usePageViewTracker()
  const isPanel = useIsPanel()

  // Watches the "scoping small, then scaling up" takeaway. margin "0px 0px -50% 0px"
  // pulls the bottom of the watched area up to the middle of the screen, so this turns
  // true once the takeaway has scrolled up past the middle. once: true keeps it true afterwards.
  // 📖 Learn: IntersectionObserver rootMargin: https://developer.mozilla.org/en-US/docs/Web/API/IntersectionObserver/rootMargin
  const scaleTakeawayRef = useRef<HTMLDivElement>(null)
  const scaleWordsActive = useInView(scaleTakeawayRef, { once: true, margin: "0px 0px -50% 0px" })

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
          { id: "substrate", label: "Substrate" },
          { id: "results", label: "Early Results" },
          { id: "evals", label: "Evaluation" },
          { id: "local-inference", label: "Local Inference" },
          { id: "display", label: "Display Stack" },
          { id: "other", label: "Outside the Lab" },
          // Last because the section is last on the page: the nav highlights the
          // final section you've scrolled past, so this list has to follow page order
          { id: "amd-key-takeaways", label: "Takeaways" },
        ]} />
      )}
      <div className="mx-auto">
        <AnimatedHeader currentPage="/amd" />

        <main className="max-w-3xl mx-auto py-6 px-[var(--page-gutter)] space-y-6 [&_p]:text-[var(--text-2)] [&_li]:text-[var(--text-2)]" style={{ paddingTop: isMobile ? "0px" : "40px" }}>
          <StaggeredContent delay={0}>
            {/* pr-28 (112px) in panel mode leaves room for the two 40px Glisse panel buttons, their gap and the right-4 offset */}
            <div className={`relative mb-1 ${isPanel ? "pr-28" : ""}`}>
              <div className="mb-2 flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
                <h2 className="text-4xl font-bold mb-0">AMD</h2>
              </div>
              <p className="text-m" style={{ color: "var(--text-3)" }}>Work, 2026</p>
              {isPanel && (
                <span className="right-4 top-0.5 absolute flex gap-1.5">
                  <Button icon={<ArrowUpRight className="w-5 h-5" />} onClick={() => window.parent.postMessage({ type: "panel-action", action: "open" }, "*")} aria-label="Open in full page" />
                  <Button icon={<X className="w-5 h-5" />} onClick={() => window.parent.postMessage({ type: "panel-action", action: "close" }, "*")} aria-label="Close panel" />
                </span>
              )}
            </div>
          </StaggeredContent>

          {/* Hero. There's no AMD banner asset yet, so this is the logo centred on a
              surface panel rather than an <img> that would 404. Drop a banner at
              /images/projects/amd/banner.webp and swap this block when one exists. */}
          <StaggeredContent delay={100}>
            {/* data-launch-target: the homepage card morphs into this banner (components/app-launch.tsx).
                On a wrapper because AmdAtmosphere doesn't pass extra attributes through. */}
            <div data-launch-target style={{ borderRadius: 16 }}>
            <AmdAtmosphere
              className="w-full squircle rounded-lg flex items-center justify-center"
              // 16:9, same as the homepage card, so the launch animation morphs
              // the card into this banner without any reshaping
              style={{ aspectRatio: "16/9", borderRadius: 16 }}
            >
              <img
                src="/logos/AMD_BIG.D.png"
                alt="AMD"
                // amd-logo: sized as a % of the banner width, the same on the homepage card
                // and the /amd hero, so the launch animation lands it exactly (globals.css)
                className="invert-on-light amd-logo"
                style={{ height: "auto", opacity: 0.9 }}
              />
            </AmdAtmosphere>
            </div>
          </StaggeredContent>

          {/* ── Confidential notice ──
              Placed directly under the hero, before any detail, so it frames
              everything that follows rather than reading as a footnote. */}
          <StaggeredContent delay={200}>
            {/* w-fit: as wide as its one sentence, not the whole column; py-3 keeps it short */}
            <div
              className="squircle rounded-xl w-fit px-4 py-3"
              style={{ background: "var(--surface)", border: "1px solid var(--border-2)", borderRadius: 16 }}
            >
              {/* items-center, not a margin nudge: keeps the icon and text centred
                  when the text wraps to two lines on narrow phones */}
              <div className="flex items-center gap-3">
                <span
                  className="flex shrink-0 items-center justify-center rounded-full"
                  style={{ width: 28, height: 28, background: "var(--surface-hover)", color: "var(--text-2)" }}
                >
                  <Lock className="w-4 h-4" />
                </span>
                <div className="min-w-0">
                  <p>
                    The details of this work are under NDA.
                  </p>
                </div>
              </div>
            </div>
          </StaggeredContent>

          <StaggeredContent delay={300}>
            <CollapsibleDetails labels={["Timeline", "Stats", "Overview", "Technologies"]} animateContent>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-8 mb-12">
              <div className="space-y-6">
                <motion.div variants={itemVariants}>
                  <p className="section-label mb-2">Timeline</p>
                  <p>2026 - Present</p>
                </motion.div>
                <motion.div variants={itemVariants}>
                  <p className="section-label mb-2">Stats</p>
                  <div className="space-y-1">
                    <p>1,000,000+ rows and documents indexed</p>
                    {/* <p>4 teams onboarded</p>
                    <p>60M tokens served daily</p>*/}
                  </div>
                </motion.div>
              </div>
              <div>
                <motion.div variants={itemVariants}>
                  <p className="section-label mb-2">Overview</p>
                  <div className="space-y-4">
                    <p>Building a universal data context layer so internal agents can answer questions across systems that don't talk to each other.</p>
                  </div>
                </motion.div>
                <motion.div variants={itemVariants}>
                  <p className="section-label mb-2 mt-4">Technologies</p>
                  <div className="space-y-4">
                    <p>Python, graph-based indexing, Snowflake, Kubernetes, local LLM serving on GPU</p>
                  </div>
                </motion.div>
              </div>
            </div>
            </CollapsibleDetails>
          </StaggeredContent>

          <StaggeredContent delay={350}>
            <div className="py-8">
              <p className="section-label mb-2">The Mission</p>
              <p className="text-3xl leading-snug" style={{ color: "var(--text)" }}>
                Standardize agent data retrieval with a fast, universal, self-evolving source of company data.
              </p>
            </div>
          </StaggeredContent>

          {false && (
          <StaggeredContent delay={400}>
            <div className="mb-8">
              <h2 id="amd-role" className="font-bold mb-3 text-2xl">The Role</h2>
              <p className="mb-4">
                I work on internal AI infrastructure. The through-line of everything below is the same
                problem: engineers and agents both need answers that live across a warehouse, a
                requirements system, and a nightly build pipeline, and none of those were built to be
                queried together.
              </p>

              <h2 id="amd-context-layer" className="font-bold mt-8 mb-4 text-2xl">The Context Layer</h2>
              <p className="mb-4">
                I'm architecting a universal data context layer for agents, built 0 to 1, aiming to cut
                latency on complex queries by 80%. The core of it is a graph-based index spanning over
                1,000,000 Snowflake rows and JAMA documents.
              </p>
              <p className="mb-4">
                The reason it's a graph and not just a vector store: the questions people actually ask
                are relational. Flat semantic search returns passages that each look relevant on their
                own but don't connect, so the agent has to make several round trips to assemble one
                answer, and each hop costs latency. Indexing the relationships up front means a complex
                query resolves as a traversal instead of as a chain of retrievals.
              </p>

              <h2 id="amd-infra" className="font-bold mt-8 mb-4 text-2xl">Infrastructure</h2>

              <h3 className="font-semibold mt-4 mb-2 text-lg">Kubernetes deployment</h3>
              <p className="mb-4">
                I manage the context layer's Kubernetes deployment and support adoption across 4 teams.
                Onboarding a team is usually less about the infrastructure and more about the mapping:
                each team names the same concept differently, and the index has to reconcile that before
                it's useful to them.
              </p>

              <h3 className="font-semibold mt-4 mb-2 text-lg">GPU cluster for local inference</h3>
              <p className="mb-4">
                I built a 10-node GPU cluster, managed over SSH, to serve local LLMs. It currently
                processes around 60M tokens daily. Running inference locally is what makes the rest of
                this possible at all: internal data can't leave the network, so hosted model APIs were
                never an option.
              </p>

              <h2 id="amd-triage" className="font-bold mt-8 mb-4 text-2xl">Build Triage</h2>
              <p className="mb-4">
                Nightly firmware builds fail, and someone has to find the commit that broke them. That
                was taking about an hour of manual work per failure. I built a commit bisection tool that
                brings it down to 30 minutes.
              </p>
              <p className="mb-4">
                Bisection itself is a solved idea; the work was in the constraints around it. Nightly
                builds are expensive, so the tool has to be deliberate about which commits it actually
                spends a build on, and it has to tell the difference between a real regression and a
                flaky failure before it reports anything.
              </p>
              {/* 📖 Learn: git bisect — the binary search over commit history this is modelled on.
                  https://git-scm.com/docs/git-bisect */}
            </div>
          </StaggeredContent>
          )}


          {/* ── Substrate, results, evals, local inference, display ──
              This work is under NDA and the repo is public, so comments here count as
              published too. Product names in the last two sections were checked against
              public sources (Dec 2026). */}
          <StaggeredContent delay={400}>
            <div className="mb-8">
              <h2 id="substrate" className="font-bold mb-3 text-2xl">Substrate: data layer for every agent</h2>
              <p className="mb-4">
                When I joined, Substrate was a README: an idea for a shared data layer. Our team is
                building AI agents that run the software lifecycle, from choosing which tests
                to run to reporting on results. Every one of them needs the same company data. I owned
                Substrate&apos;s design, research and development, evaluations, adoption, and more.
              </p>
              <p className="mb-4">
                Context engineering is so much more than prompt engineering.
                The biggest engineering challenge in giving agents context in an internal AI platform is managing data created by an organization pre-AI, never designed to be joined, where every team has a slightly different idea of how data should be stored. Quality of data in → quality of data out. It's not from inference layer.
              </p>

              <h2 id="results" className="font-bold mt-8 mb-4 text-2xl">Early results</h2>
              <p className="mb-4">
                <Lead>Efficiency:</Lead> Less than half the tokens. A new agent going through Substrate
                didn&apos;t have to work out the sources. Thousands of lines of data code are now written once
                and shared.
              </p>
              <p className="mb-4">
                <Lead>Adaptability:</Lead> Under 20 cents for the Substrate agent to read a client it had
                never seen and work out what Substrate should add.
              </p>
              <p className="mb-4" style={{ color: "var(--text-3)" }}>
                More info will be added once confidentiality is cleared.
              </p>

              <h2 id="evals" className="font-bold mt-8 mb-4 text-2xl">The question of evaluation</h2>
              <p className="mb-4">
                <Lead>How do you evaluate how well Substrate is doing, and make sure it&apos;s improving itself?</Lead>
              </p>
              {/* TODO(Richard): list the conformance evals here once they're cleared to share */}
              <p className="mb-4">The first type of evals I implemented were <Lead>conformance</Lead> evals.</p>
              <p className="mb-4">
                How to properly evaluate non-deterministic infrastructure, and the best practices, was a
                relatively new area for me. How do you grade the effectiveness of a reasoning system? How do
                you grade how well Substrate reshapes itself? The vast majority of the weight of evals for
                this type of work should be this type, rather than conformance, for regression testing and to
                ensure recursive self-improvement.
              </p>
              <p className="mb-4">
                <TrackedExternalLink
                  projectId="amd"
                  linkLabel="Demystifying evals for AI agents"
                  location="case study body"
                  href="https://www.anthropic.com/research/demystifying-evals-for-ai-agents"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="underline"
                  style={{ color: "var(--text)" }}
                >
                  This article from Anthropic, Demystifying evals for AI agents
                </TrackedExternalLink>
                , was very helpful.
              </p>
              <p className="mb-4">I broke down every task Substrate must do and considered these 5 questions to create evals:</p>
              <ol className="mb-4 list-decimal space-y-2 pl-5">
                <li><Lead>What goes in?</Lead> What is the input?</li>
                <li><Lead>How do you get a set of right answers,</Lead> and who writes it down?</li>
                <li><Lead>What does doing well look like,</Lead> and how do you count it?</li>
                <li><Lead>What&apos;s good enough?</Lead></li>
                <li><Lead>How do you keep the right answer hidden?</Lead></li>
              </ol>

              <h2 id="local-inference" className="font-bold mt-8 mb-4 text-2xl">A shared local inference server</h2>
              <p className="mb-4">
                Near the end of my term I started a second project: a local inference server that a small team
                of engineers can share, so agents can run on open models on our own hardware instead of paid
                cloud tokens. It&apos;s just getting started. The first phase sets out to answer two questions:
              </p>
              <ol className="mb-4 list-decimal space-y-2 pl-5">
                <li><Lead>For the admin:</Lead> is it easy to set up and keep running for a small team?</li>
                <li>
                  <Lead>For the user:</Lead> is a local model&apos;s output good enough, in quality and speed,
                  for real workflows?
                </li>
              </ol>

              <h3 className="font-semibold mt-6 mb-2 text-lg">The plan</h3>
              <p className="mb-4">
                <Lead>Automated from scratch:</Lead> Every setup step scripted, so the server can be rebuilt
                or moved to other hardware without redoing anything by hand.
              </p>
              <p className="mb-4">
                <Lead>Designed to scale:</Lead> Many users and many concurrent agents on one server, with load
                balancing across GPUs and servers later.
              </p>
              <p className="mb-4">
                <Lead>Know the limits:</Lead> The largest model the hardware can serve, how many agents can run
                at once, and how much context each user gets.
              </p>
              <p className="mb-4"><Lead>One harness, many models:</Lead> Engineers switch models without switching tools.</p>
              <p className="mb-4">
                <Lead>Guardrails:</Lead> Keep users isolated from each other, and keep agents from leaking
                internal data.
              </p>

              <h3 className="font-semibold mt-6 mb-2 text-lg">What I did</h3>
              <p className="mb-4">
                <Lead>Got hardware online:</Lead> Set up a server with AMD Radeon AI PRO R9700 GPUs (Navi 48,
                gfx1201) on Ubuntu 26.04, installed ROCm 7.1 through Ubuntu&apos;s own package repository, and
                compiled the serving engine from source.
              </p>
              <p className="mb-4">
                <Lead>Picked a serving engine:</Lead> Compared vLLM against SGLang, llama.cpp, TGI, and
                graph-compiler approaches like TensorRT-LLM and AMD&apos;s own MIGraphX. Chose vLLM: AMD has
                invested directly in its ROCm support, it supports continuous batching and PagedAttention, and
                it loads models dynamically rather than needing a separate compile step per model, which makes
                swapping models easy.
              </p>
              <p className="mb-4">
                <Lead>Picked a client-side harness:</Lead> Surveyed coding-agent harnesses that can point at a
                self-hosted, OpenAI-compatible endpoint (OpenCode, Qwen Code, Cline, Continue, Aider, Codex
                CLI) and settled on OpenCode to standardize on, given its local-model support. T3 Code, which
                came up early on, turned out to be a GUI that drives a harness like OpenCode rather than one
                itself.
              </p>
              <p className="mb-4">
                <Lead>Designed the load balancer:</Lead> A config-only load balancer (nginx or HAProxy) is the
                obvious first choice, but it has no built-in idea of which model a server has loaded or how
                busy its GPUs are. Instead I scoped a small router service: one that routes by which model a
                node has loaded, tracks real inference load rather than connection count, health-checks
                backends, passes streaming responses through without buffering, and degrades gracefully if a
                node drops. NVIDIA Dynamo and AMD&apos;s own ROCm Infera are the production-grade versions of
                this idea.
              </p>

              <h3 className="font-semibold mt-6 mb-2 text-lg">Optimizations explored, with their tradeoffs</h3>
              <p className="mb-4">
                <Lead>Tensor-parallel sizing:</Lead> Matching the degree of parallelism to the GPU count. Low
                effort, and close to a guaranteed win when it&apos;s wrong, since it decides whether every GPU
                actually gets used.
              </p>
              <p className="mb-4">
                <Lead>ROCm-specific tuning:</Lead> The flash-attention backend (Triton vs. Composable Kernel),
                RCCL settings for multi-GPU communication, and GPU topology, since how the GPUs are actually
                connected explains a lot of how well tensor parallelism scales.
              </p>
              <p className="mb-4">
                <Lead>Quantization:</Lead> Post-training quantization (AWQ, GPTQ, FP8) trades a small amount of
                output quality for a smaller memory footprint, which usually buys more concurrent requests. I
                decided to run the quantization and calibration ourselves rather than pull an
                already-quantized checkpoint, so the tradeoff is measured rather than assumed.
              </p>
              <p className="mb-4">
                <Lead>Speculative decoding:</Lead> N-gram-based speculation, built into vLLM, guesses likely
                next tokens from patterns already in the prompt, which tends to work well on code. Unlike
                quantization, it&apos;s lossless: the main model verifies every guess, so the output matches
                normal decoding, just faster when the guesses are right. I considered draft-model and
                Medusa-style speculation and set them aside: more setup and compatibility risk than the time
                available justified.
              </p>
              {/* TODO(Richard): add benchmark numbers here once they're cleared to share */}

              <h3 className="font-semibold mt-6 mb-2 text-lg">What&apos;s next</h3>
              <p className="mb-4">
                Multi-user concurrency testing: running several agent sessions against the server at once to
                see how throughput and latency hold up.
              </p>
              <p className="mb-4">
                Evaluate first. The goal is to learn where local models fit, for example routing smaller tasks
                to the local server, not to replace frontier models. The design is being built with the team
                that will run it.
              </p>

              <h2 id="display" className="font-bold mt-8 mb-4 text-2xl">Learning the display stack</h2>
              <p className="mb-4">
                Alongside my own projects, I shadowed engineers working on the Display Abstraction Layer, the
                layer that lets display code work the same way across different hardware. I followed an
                integration from the design discussions through to the code, to learn how a change moves
                through a large, long-lived driver codebase.
              </p>

              <p className="mt-8 mb-4">
                I'd like to write about this properly once there's something I can share publicly. Until
                then, if you want to talk about context layers, graph indexing, or running local
                inference on-prem, please{" "}
                <a href={CONFIDENTIAL_MAILTO} style={{ color: "var(--text)", textDecoration: "underline" }}>
                  reach out
                </a>.
              </p>
            </div>
          </StaggeredContent>

          <StaggeredContent delay={400}>
            <div className="mb-8">
              <h2 id="other" className="font-bold mt-8 mb-4 text-2xl">Outside the Lab</h2>
              <h3 className="font-semibold mt-4 mb-2 text-lg">Take Our Kids to Work Day</h3>
              <p className="mb-4">
                I was invited along with my co-intern to introduce and speak to 100 grade 9 students at AMD's Take Our Kids to Work Day. We gave two quick talks on AMD and our experiences.
              </p>
              <CaseStudyImage
                src="/images/projects/amd/take-our-kids-to-work-day.webp"
                alt="Richard speaking into a microphone to a row of seated grade 9 students at AMD, with another intern beside him and a Radeon wall behind them"
                // width/height reserve the image's box before the file loads, so the text
                // around it doesn't jump. CSS (w-full h-auto) still sets the real size.
                // loading="lazy" only downloads it when it's about to scroll into view.
                // 📖 Learn: Cumulative Layout Shift: https://web.dev/articles/cls
                width={1600}
                height={1020}
                loading="lazy"
                className="w-full h-auto squircle rounded-lg mb-4"
                style={{ borderRadius: 16 }}
              />
              <p className="mb-4">
                Take Our Kids to Work Day is a national program in Ontario, which I never got to participate in due to COVID. So this opportunity was super fulfilling.
              </p>

              <h3 className="font-semibold mt-4 mb-2 text-lg">Apple picking</h3>
              {/* Portrait photos: side by side on desktop, stacked on phones where two columns would be tiny.
                  📖 Learn: Tailwind responsive prefixes (sm:) — https://tailwindcss.com/docs/responsive-design */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mb-4">
                <CaseStudyImage
                  src="/images/projects/amd/apple-picking-1.webp"
                  alt="Group selfie at Applewood Farm, with two people balancing big pumpkins on their heads"
                  width={1200}
                  height={1600}
                  loading="lazy"
                  className="w-full h-auto squircle rounded-lg"
                  style={{ borderRadius: 16 }}
                />
                <CaseStudyImage
                  src="/images/projects/amd/apple-picking-2.webp"
                  alt="The same group at Applewood Farm, laughing with the pumpkins still balanced on two heads"
                  width={1200}
                  height={1600}
                  loading="lazy"
                  className="w-full h-auto squircle rounded-lg"
                  style={{ borderRadius: 16 }}
                />
              </div>
            </div>
          </StaggeredContent>


          <StaggeredContent delay={450}>
            <p className="mb-4">
              AMD was one of the best organization communities I've been a part of, and I'll never forget my experience.
            </p>
          </StaggeredContent>

          {/* Stacked rows (icon left, text right) instead of 3 columns: the page is only
              max-w-3xl wide, so columns left ~230px each and the longer takeaways got squished.
              📖 Learn: Flexbox — https://css-tricks.com/snippets/css/a-guide-to-flexbox/ */}
          <StaggeredContent delay={500}>
            <div className="mb-8">
              <h2 id="amd-key-takeaways" className="font-bold mt-8 mb-8 text-2xl">Takeaways</h2>
              {/* space-y-8 puts the same gap between each row without a margin on every item.
                  On each icon, shrink-0 stops flexbox from squeezing it when the text beside it
                  is long, and mt-0.5 nudges it down to line up with the title's first line. */}
              <div className="space-y-8">
                <div className="flex items-start gap-4">
                  <PcWithMonitorIcon className="w-6 h-6 shrink-0 mt-0.5" style={{ color: "var(--text)" }} />
                  <div>
                    <h3 className="font-bold mb-2">The best engineers are also tech nerds</h3>
                    <p style={{ color: "var(--text-2)" }}>I used to believe that my childhood of binging Linus Tech Tips daily gave me no edge as I pursued software, or that I need to specialize my knowledge in strictly one area, but some of the best engineers I worked with were also gamers and PC building enthusiasts, who always had answers to my questions ranging from software design to Corsair power cables. I think this fundamentally changed the way I see software, away from a grind and more as an extension of my passion for tech, like it was as a kid!</p>
                    {/* Portrait photo, so the frame is capped at max-w-sm (384px): at the column's full
                        width a 3:4 image would be about 1000px tall and bury the other takeaways.
                        .photo-frame (app/globals.css) draws the frame, mat, shadow and slight tilt.
                        mt-6 instead of mt-4: the tilted top corner lifts a few px, so it needs a bit
                        more room under the paragraph.
                        📖 Learn: Tailwind max-width (max-w-sm), the <figure> element */}
                    <figure className="photo-frame mt-6 max-w-sm">
                      <CaseStudyImage
                        src="/images/projects/amd/pc-build.webp"
                        alt="A PC on an open test bench in the AMD lab: tower CPU cooler and RGB RAM on the motherboard, a Corsair RM850x power supply and its cables below, and a monitor showing the Windows desktop behind it"
                        // Same setup as the other AMD photos: reserve the 3:4 box, load only near the viewport
                        width={1200}
                        height={1600}
                        loading="lazy"
                        // No squircle/rounded classes here: a print behind a mat has square corners
                        className="w-full h-auto"
                      />
                    </figure>
                  </div>
                </div>
                <div className="flex items-start gap-4">
                  <ContextDotsIcon className="w-6 h-6 shrink-0 mt-0.5" style={{ color: "var(--text)" }} />
                  <div>
                    <h3 className="font-bold mb-2">Context engineering and inference engineering are crucial</h3>
                    <p style={{ color: "var(--text-2)" }}>As foundation models advance, the next step in agentic workflows is properly organized context. Hardware is another bottleneck; I got the chance to learn about the emerging field of low-latency inference engineering. Really interested in this now.</p>
                  </div>
                </div>
                <div className="flex items-start gap-4">
                  <Users className="w-6 h-6 shrink-0 mt-0.5" style={{ color: "var(--text)" }} />
                  <div>
                    <h3 className="font-bold mb-2">Gaining people's trust</h3>
                    <p style={{ color: "var(--text-2)" }}>Once you are knowledgeable enough, everything is a matter of fact. I think this is crucial for allowing people to trust your vision.</p>
                  </div>
                </div>
                {/* is-scaled switches on the small/up size change (app/globals.css) */}
                <div ref={scaleTakeawayRef} className={`flex items-start gap-4 ${scaleWordsActive ? "is-scaled" : ""}`}>
                  <ScaleUpIcon className="w-6 h-6 shrink-0 mt-0.5" style={{ color: "var(--text)" }} />
                  <div>
                    <h3 className="font-bold mb-2">
                      The importance of scoping{" "}
                      <span className="takeaway-scale-word takeaway-scale-word--small">small</span>, then scaling{" "}
                      <span className="takeaway-scale-word takeaway-scale-word--up">up</span>
                    </h3>
                    <p style={{ color: "var(--text-2)" }}>In the beginning, the eventual requirements for Substrate were large; tackling it would be daunting. Scoping to 1 client first, then deciding the best way to scale, made it possible.</p>
                  </div>
                </div>
                <div className="flex items-start gap-4">
                  <MegaphoneIcon className="w-6 h-6 shrink-0 mt-0.5" style={{ color: "var(--text)" }} />
                  <div>
                    <h3 className="font-bold mb-2">Engineers are PMs too</h3>
                    <p style={{ color: "var(--text-2)" }}>Owning a project means you do the outreach for it, you drive adoption for it, you know more about it than your mentor or your manager.</p>
                  </div>
                </div>
                {/* takeaway-fall: hovering anywhere on this takeaway makes the words below fall (app/globals.css) */}
                <div className="takeaway-fall flex items-start gap-4">
                  <BrainDriftIcon className="w-6 h-6 shrink-0 mt-0.5" style={{ color: "var(--text)" }} />
                  <div>
                    <h3 className="font-bold mb-2">Avoiding AI brain offloading</h3>
                    <p style={{ color: "var(--text-2)" }}>
                      Offloading too much can cause you to{" "}
                      {FALLING_WORDS.map(({ word, tilt }, i) => (
                        <Fragment key={word}>
                          {/* CSS custom properties in a style prop aren't in React's types,
                              hence the "as CSSProperties" */}
                          <span
                            className="takeaway-fall-word"
                            style={{ "--fall-delay": `${i * 70}ms`, "--fall-tilt": tilt } as CSSProperties}
                          >
                            {word}
                          </span>
                          {/* The space stays outside the span, so the line can still wrap between words */}
                          {i < FALLING_WORDS.length - 1 ? " " : ""}
                        </Fragment>
                      ))}
                      . Some tasks just need to be done manually, even when AI can easily automate them, like writing and defining what Substrate is for, so that I can properly define evals.
                    </p>
                  </div>
                </div>
              </div>
            </div>
          </StaggeredContent>

          {!isPanel && <RelatedProjects currentId="amd" />}
        </main>
      </div>
    </AnimatedPage>
  )
}
