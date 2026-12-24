"use client"
import { Lock } from "lucide-react"
import { AnimatedPage } from "@/components/animated-page"
import { StaggeredContent } from "@/components/staggered-content"
import { AnimatedHeader } from "@/components/animated-header"
import { TrackedExternalLink } from "@/components/tracked-external-link"
import { AmdAtmosphere } from "@/components/amd-atmosphere"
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

// This work is under NDA, and this repo is public, so anything in this file counts
// as published, including comments and dev-only placeholders. Product names in the
// "Local inference" and "Display" sections were checked against public sources (Dec 2026).
// The hidden sections and commented-out stats in app/amd/page.tsx stay out of this page.

const CONFIDENTIAL_MAILTO =
  "mailto:r575li@uwaterloo.ca?subject=AMD%20Case%20Study&body=Hi%20Richard%2C%0A%0AI%27d%20like%20to%20hear%20more%20about%20your%20work%20at%20AMD.%0A%0A"

// Shown in the hero and repeated in the Key Results box
const STATS: Stat[] = [
  { value: "1M+", label: "Rows and documents indexed" },
  { value: "1 source", label: "Of company data for every agent" },
  { value: "On-prem", label: "LLMs served locally on GPU" },
]

// TODO: paste real quotes. Check they're cleared for public use first,
// since the rest of this work is under NDA.
const QUOTES: { problem: Quote | null; results: Quote | null } = {
  problem: null,
  results: null,
}

// Bold lead-in for list-style paragraphs, the same look as app/bpat/page.tsx.
// A small component because this page repeats it about 15 times.
function Lead({ children }: { children: React.ReactNode }) {
  return <strong style={{ color: "var(--text)", fontWeight: 500 }}>{children}</strong>
}

// Sub-heading inside a story section
function SubHeading({ children }: { children: React.ReactNode }) {
  return <h3 className="pt-4 text-lg" style={{ color: "var(--text)" }}>{children}</h3>
}

// Dashed reminder that only shows in `npm run dev`, like PullQuote's empty state.
// 📖 Learn: process.env.NODE_ENV (replaced at build time, so this never ships)
function DevPlaceholder({ children }: { children: React.ReactNode }) {
  if (process.env.NODE_ENV === "production") return null
  return (
    <div className="border border-dashed border-[var(--text-4)] p-5 text-sm" style={{ color: "var(--text-3)" }}>
      {children}
    </div>
  )
}

export default function AMDCaseStudyPage() {
  usePageViewTracker()
  useEndSlowdownScroll() // experimental: scrolling eases off near the bottom

  return (
    <AnimatedPage>
      <div className="page-bg min-h-screen">
        <AnimatedHeader currentPage="/amd" />

        <StoryHero
          title={<>Building a <Highlight>universal data context layer</Highlight> for AMD&apos;s internal agents</>}
          subtitle="Internal agents need answers from systems that don't talk to each other. I'm building one fast, universal source of company data for them to query."
          stats={STATS}
          backdrop={
            // Wrapper does the positioning and fade, so AmdAtmosphere's own
            // styles (globals.css) can't override them
            <div
              aria-hidden="true"
              className="absolute inset-y-0 right-0 w-full opacity-30 md:w-[60%] md:opacity-80"
              style={BACKDROP_MASK}
            >
              <AmdAtmosphere className="flex h-full w-full items-center justify-center">
                <img src="/logos/AMD_BIG.D.png" alt="" className="invert-on-light amd-logo" style={{ height: "auto", opacity: 0.9 }} />
              </AmdAtmosphere>
            </div>
          }
        />

        <StoryBody
          sidebar={
            <>
              <ShareButtons title="AMD Case Study" />
              <SidebarField label="Category">Work</SidebarField>
              <SidebarField label="Timeline">2026 - Present</SidebarField>
              <SidebarField label="Pain point" divider>
                Company data created before AI, never designed to be joined, and stored differently by
                every team.
              </SidebarField>
              <SidebarField label="Built with" divider>
                <SidebarTags tags={["Python", "Graph indexing", "Snowflake", "Kubernetes", "Local LLMs"]} />
              </SidebarField>

              <div className="p-6" style={SLAB}>
                <p className="flex items-center gap-2 text-lg">
                  <Lock className="h-4 w-4" style={{ color: "var(--text-3)" }} />
                  Under NDA.
                </p>
                <p className="mt-1" style={{ color: "var(--text-3)" }}>The details of this work are confidential.</p>
                <TrackedExternalLink
                  projectId="amd"
                  linkLabel="Email for details"
                  location="case study sidebar"
                  href={CONFIDENTIAL_MAILTO}
                  className="mt-5 inline-block transition-transform duration-150 hover:scale-95"
                >
                  <CornerBrackets>Email for details →</CornerBrackets>
                </TrackedExternalLink>
              </div>
            </>
          }
        >
          <StaggeredContent delay={300}>
            <p className="story-lead text-2xl leading-snug" style={{ color: "var(--text)" }}>
              Standardize agent data retrieval with a single, fast, universal source of company data.
            </p>
            <p className="mt-6" style={{ color: "var(--text-2)" }}>
              That&apos;s the mission. Agents are only as useful as the context they can reach, and at a
              company this size, that context is spread across systems that were never built to be
              queried together.
            </p>
          </StaggeredContent>

          {/* ── Substrate ── */}
          <section className="mt-16 space-y-5" style={{ color: "var(--text-2)" }}>
            <BracketLabel>My role</BracketLabel>
            <h2 className="text-2xl" style={{ color: "var(--text)" }}>Substrate: data layer for every agent</h2>
            <p>
              When I joined, Substrate was a README: an idea for a shared data layer, with no code behind
              it. Our team is building AI agents that run the software lifecycle, from choosing which tests
              to run to reporting on results. Every one of them needs the same company data. I owned
              Substrate&apos;s design, research and development, evaluations, adoption, and more.
            </p>
          </section>

          {/* ── Problem ── */}
          <section className="mt-16 space-y-5" style={{ color: "var(--text-2)" }}>
            <BracketLabel>The problem</BracketLabel>
            <h2 className="text-2xl" style={{ color: "var(--text)" }}>Data built before agents existed</h2>
            <p>
              The hardest part of giving agents context isn&apos;t the model. It&apos;s data an organization
              created before AI, never designed to be joined, where every team has a slightly different
              idea of how data should be stored.
            </p>
            <p>
              Quality of data in, quality of answers out. No amount of work at the inference layer makes
              up for context the agent can&apos;t find or can&apos;t trust.
            </p>
            <PullQuote quote={QUOTES.problem} slot="problem" />
          </section>

          {/* ── Solution ── */}
          <section className="mt-16 space-y-5" style={{ color: "var(--text-2)" }}>
            <BracketLabel>The solution</BracketLabel>
            <h2 className="text-2xl" style={{ color: "var(--text)" }}>One context layer for every agent</h2>
            <p>
              Instead of every agent wiring up its own retrieval for every system, the context layer
              gives them one place to ask. The stack is Python, graph-based indexing, Snowflake,
              Kubernetes, and local LLM serving on GPU.
            </p>
          </section>

          {/* ── Early results ── */}
          {/* Bold lead-in <p>s instead of a <ul>: .story-article caps line length on
              p tags only (globals.css) */}
          <section className="mt-16 space-y-5" style={{ color: "var(--text-2)" }}>
            <BracketLabel>What we found</BracketLabel>
            <h2 className="text-2xl" style={{ color: "var(--text)" }}>Early results</h2>
            <p>
              <Lead>Efficiency:</Lead> Less than half the tokens. A new agent going through Substrate
              didn&apos;t have to work out the sources. Thousands of lines of data code are now written once
              and shared.
            </p>
            <p>
              <Lead>Adaptability:</Lead> Under 20 cents for the Substrate agent to read a client it had
              never seen and work out what Substrate should add.
            </p>
            <p style={{ color: "var(--text-3)" }}>
              More info will be added once confidentiality is cleared.
            </p>
          </section>

          {/* ── Evaluation ── */}
          <section className="mt-16 space-y-5" style={{ color: "var(--text-2)" }}>
            <BracketLabel>Evaluation</BracketLabel>
            <h2 className="text-2xl" style={{ color: "var(--text)" }}>The question of evaluation</h2>
            <p>
              <Lead>How do you evaluate how well Substrate is doing, and make sure it&apos;s improving itself?</Lead>
            </p>
            <p>The first type of evals I implemented were <Lead>conformance</Lead> evals.</p>
            <DevPlaceholder>List the conformance evals here once they&apos;re cleared to share.</DevPlaceholder>
            <p>
              How to properly evaluate non-deterministic infrastructure, and the best practices, was a
              relatively new area for me. How do you grade the effectiveness of a reasoning system? How do
              you grade how well Substrate reshapes itself? The vast majority of the weight of evals for
              this type of work should be this type, rather than conformance, for regression testing and to
              ensure recursive self-improvement.
            </p>
            <p>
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
            <p>I broke down every task Substrate must do and considered these 5 questions to create evals:</p>
            {/* max-w-[68ch] matches the paragraph line length, which .story-article only sets on <p> */}
            <ol className="max-w-[68ch] list-decimal space-y-2 pl-5 leading-relaxed">
              <li><Lead>What goes in?</Lead> What is the input?</li>
              <li><Lead>How do you get a set of right answers,</Lead> and who writes it down?</li>
              <li><Lead>What does doing well look like,</Lead> and how do you count it?</li>
              <li><Lead>What&apos;s good enough?</Lead></li>
              <li><Lead>How do you keep the right answer hidden?</Lead></li>
            </ol>
          </section>

          {/* ── Local inference ── */}
          <section className="mt-16 space-y-5" style={{ color: "var(--text-2)" }}>
            <BracketLabel>Local inference</BracketLabel>
            <h2 className="text-2xl" style={{ color: "var(--text)" }}>A shared local inference server</h2>
            <p>
              Near the end of my term I started a second project: a local inference server that a small team
              of engineers can share, so agents can run on open models on our own hardware instead of paid
              cloud tokens. It&apos;s just getting started. The first phase sets out to answer two questions:
            </p>
            <ol className="max-w-[68ch] list-decimal space-y-2 pl-5 leading-relaxed">
              <li><Lead>For the admin:</Lead> is it easy to set up and keep running for a small team?</li>
              <li>
                <Lead>For the user:</Lead> is a local model&apos;s output good enough, in quality and speed,
                for real workflows?
              </li>
            </ol>

            <SubHeading>The plan</SubHeading>
            <p>
              <Lead>Automated from scratch:</Lead> Every setup step scripted, so the server can be rebuilt
              or moved to other hardware without redoing anything by hand.
            </p>
            <p>
              <Lead>Designed to scale:</Lead> Many users and many concurrent agents on one server, with load
              balancing across GPUs and servers later.
            </p>
            <p>
              <Lead>Know the limits:</Lead> The largest model the hardware can serve, how many agents can run
              at once, and how much context each user gets.
            </p>
            <p><Lead>One harness, many models:</Lead> Engineers switch models without switching tools.</p>
            <p>
              <Lead>Guardrails:</Lead> Keep users isolated from each other, and keep agents from leaking
              internal data.
            </p>

            <SubHeading>What I did</SubHeading>
            <p>
              <Lead>Got hardware online:</Lead> Set up a server with AMD Radeon AI PRO R9700 GPUs (Navi 48,
              gfx1201) on Ubuntu 26.04, installed ROCm 7.1 through Ubuntu&apos;s own package repository, and
              compiled the serving engine from source.
            </p>
            <p>
              <Lead>Picked a serving engine:</Lead> Compared vLLM against SGLang, llama.cpp, TGI, and
              graph-compiler approaches like TensorRT-LLM and AMD&apos;s own MIGraphX. Chose vLLM: AMD has
              invested directly in its ROCm support, it supports continuous batching and PagedAttention, and
              it loads models dynamically rather than needing a separate compile step per model, which makes
              swapping models easy.
            </p>
            <p>
              <Lead>Picked a client-side harness:</Lead> Surveyed coding-agent harnesses that can point at a
              self-hosted, OpenAI-compatible endpoint (OpenCode, Qwen Code, Cline, Continue, Aider, Codex
              CLI) and settled on OpenCode to standardize on, given its local-model support. T3 Code, which
              came up early on, turned out to be a GUI that drives a harness like OpenCode rather than one
              itself.
            </p>
            <p>
              <Lead>Designed the load balancer:</Lead> A config-only load balancer (nginx or HAProxy) is the
              obvious first choice, but it has no built-in idea of which model a server has loaded or how
              busy its GPUs are. Instead I scoped a small router service: one that routes by which model a
              node has loaded, tracks real inference load rather than connection count, health-checks
              backends, passes streaming responses through without buffering, and degrades gracefully if a
              node drops. NVIDIA Dynamo and AMD&apos;s own ROCm Infera are the production-grade versions of
              this idea.
            </p>

            <SubHeading>Optimizations explored, with their tradeoffs</SubHeading>
            <p>
              <Lead>Tensor-parallel sizing:</Lead> Matching the degree of parallelism to the GPU count. Low
              effort, and close to a guaranteed win when it&apos;s wrong, since it decides whether every GPU
              actually gets used.
            </p>
            <p>
              <Lead>ROCm-specific tuning:</Lead> The flash-attention backend (Triton vs. Composable Kernel),
              RCCL settings for multi-GPU communication, and GPU topology, since how the GPUs are actually
              connected explains a lot of how well tensor parallelism scales.
            </p>
            <p>
              <Lead>Quantization:</Lead> Post-training quantization (AWQ, GPTQ, FP8) trades a small amount of
              output quality for a smaller memory footprint, which usually buys more concurrent requests. I
              decided to run the quantization and calibration ourselves rather than pull an
              already-quantized checkpoint, so the tradeoff is measured rather than assumed.
            </p>
            <p>
              <Lead>Speculative decoding:</Lead> N-gram-based speculation, built into vLLM, guesses likely
              next tokens from patterns already in the prompt, which tends to work well on code. Unlike
              quantization, it&apos;s lossless: the main model verifies every guess, so the output matches
              normal decoding, just faster when the guesses are right. I considered draft-model and
              Medusa-style speculation and set them aside: more setup and compatibility risk than the time
              available justified.
            </p>
            <DevPlaceholder>Add benchmark numbers here once they&apos;re cleared to share.</DevPlaceholder>

            <SubHeading>What&apos;s next</SubHeading>
            <p>
              Multi-user concurrency testing: running several agent sessions against the server at once to
              see how throughput and latency hold up.
            </p>
            <p style={{ color: "var(--text-3)" }}>
              Evaluate first. The goal is to learn where local models fit, for example routing smaller tasks
              to the local server, not to replace frontier models. The design is being built with the team
              that will run it.
            </p>
          </section>

          {/* ── Display ── */}
          <section className="mt-16 space-y-5" style={{ color: "var(--text-2)" }}>
            <BracketLabel>Display Abstraction Layer · shadowing</BracketLabel>
            <h2 className="text-2xl" style={{ color: "var(--text)" }}>Learning the display stack</h2>
            <p>
              Alongside my own projects, I shadowed engineers working on the Display Abstraction Layer, the
              layer that lets display code work the same way across different hardware. I followed an
              integration from the design discussions through to the code, to learn how a change moves
              through a large, long-lived driver codebase.
            </p>
          </section>

          {/* ── Confidential ── */}
          <section className="mt-16 space-y-5" style={{ color: "var(--text-2)" }}>
            <BracketLabel>The details</BracketLabel>
            <h2 className="text-2xl" style={{ color: "var(--text)" }}>The rest is under NDA</h2>
            <p>
              I&apos;d like to write about this properly once there&apos;s something I can share publicly.
              Until then, if you want to hear more,{" "}
              <a href={CONFIDENTIAL_MAILTO} className="underline" style={{ color: "var(--text)" }}>
                email me
              </a>.
            </p>
          </section>

          {/* ── Results ── */}
          <section className="mt-16 space-y-5" style={{ color: "var(--text-2)" }}>
            <BracketLabel>The results</BracketLabel>
            <h2 className="text-2xl" style={{ color: "var(--text)" }}>Takeaways, so far</h2>
            <p>Context engineering is so much more than prompt engineering.</p>
          </section>

          <KeyResults eyebrow="So far" stats={STATS} />

          <PullQuote quote={QUOTES.results} slot="results" />
        </StoryBody>

        <ReadMoreProjects currentId="amd" />

        <CollaborateCTA
          label="Talk shop"
          heading="Let's Talk Context Layers"
          placeholder="What are you building..."
          buttonLabel="Reach out"
          subject="Context Layers"
          intro="I'd like to talk about context layers, graph indexing, or local inference. Here's what I'm working on:"
        />
      </div>
    </AnimatedPage>
  )
}
