"use client"
// Draws a case study from its data (lib/case-study.ts), in the standard case study layout
// (the same one app/bpat/page.tsx was hand-built in): title, hero image, collapsible
// details, mission, then the sections with a side nav. Used by the case study pages
// (app/[caseStudy]/page.tsx) and by the editor's live preview, so the preview is exactly
// what the page will look like.
//
// The animations come with the layout: each part fades in after the one before
// (StaggeredContent), the details open with a stagger, and the side nav plays its intro.
// Anything more particular is a custom block (components/case-study-custom-blocks.tsx).
import { useEffect, useState, type ReactNode } from "react"
import Link from "next/link"
import ReactMarkdown, { type Components } from "react-markdown"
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
import { CUSTOM_BLOCKS } from "@/components/case-study-custom-blocks"
import placeholders from "@/lib/image-placeholders.json"
import type { Block, CaseStudy, Img } from "@/lib/case-study"

const SIZES = placeholders as Record<string, { w: number; h: number }>

/** The image's size: as stored if known, else from the generated placeholder list. */
function sizeOf(image: Img): { width?: number; height?: number } {
  if (image.width && image.height) return { width: image.width, height: image.height }
  const known = SIZES[image.src]
  return known ? { width: known.w, height: known.h } : {}
}

const isExternal = (href: string) => /^(https?:|mailto:)/.test(href)

/**
 * Text with **bold**, `code` and [links](…). Only those: headings, images and raw HTML in a
 * text field are shown as plain text, so a paragraph can't break the page's structure.
 * 📖 Learn: react-markdown allowedElements and unwrapDisallowed
 */
function Inline({ text, projectId, as: Tag = "p", className }: { text: string; projectId: string; as?: "p" | "span" | "li"; className?: string }) {
  const components: Components = {
    p: ({ children }) => <>{children}</>, // the wrapper below is the paragraph
    strong: ({ children }) => <strong style={{ color: "var(--text)" }}>{children}</strong>,
    code: ({ children }) => (
      <code className="text-sm px-1 py-0.5 rounded" style={{ background: "var(--surface)", color: "var(--text)" }}>{children}</code>
    ),
    a: ({ href = "", children }) =>
      isExternal(href) ? (
        <TrackedExternalLink projectId={projectId} linkLabel={String(children)} location="case study body" href={href} target="_blank" rel="noopener noreferrer" className="underline" style={{ color: "var(--text)" }}>
          {children}
        </TrackedExternalLink>
      ) : (
        <Link href={href} className="underline" style={{ color: "var(--text)" }}>{children}</Link>
      ),
  }
  return (
    <Tag className={className}>
      <ReactMarkdown allowedElements={["p", "strong", "em", "code", "a"]} unwrapDisallowed components={components}>
        {text}
      </ReactMarkdown>
    </Tag>
  )
}

function BlockView({ block, projectId, inSubsection }: { block: Block; projectId: string; inSubsection: boolean }) {
  // Paragraphs under a subheading sit closer together, as in the hand-built pages
  const gap = inSubsection ? "mb-2" : "mb-4"
  switch (block.type) {
    case "paragraph":
      if (!block.icon?.src) return <Inline text={block.text} projectId={projectId} className={gap} />
      return (
        <div className="mb-4 flex items-center gap-4">
          <img src={block.icon.src} alt={block.icon.alt} width={48} height={48} className="shrink-0" />
          <Inline text={block.text} projectId={projectId} />
        </div>
      )
    case "subheading":
      return <h3 className="font-semibold mt-4 mb-2 text-lg">{block.text}</h3>
    case "image":
      if (!block.image.src) return null
      return (
        <figure className="my-6">
          <CaseStudyImage src={block.image.src} alt={block.image.alt} {...sizeOf(block.image)} loading="lazy" className="w-full h-auto squircle rounded-lg" style={{ borderRadius: 16 }} />
          {block.caption && <figcaption className="mt-2 text-sm" style={{ color: "var(--text-3)" }}>{block.caption}</figcaption>}
        </figure>
      )
    case "list":
      return (
        <ul className={`${gap} list-disc pl-5 space-y-1`}>
          {block.items.map((item, i) => <Inline key={i} as="li" text={item} projectId={projectId} />)}
        </ul>
      )
    case "quote":
      return (
        <blockquote className="my-6 border-l-2 pl-5" style={{ borderColor: "var(--border-2)" }}>
          <p className="text-xl leading-snug" style={{ color: "var(--text)" }}>{block.text}</p>
          {block.by && <p className="mt-2 text-sm" style={{ color: "var(--text-3)" }}>{block.by}</p>}
        </blockquote>
      )
    case "note":
      return <Inline text={block.text} projectId={projectId} className="mt-4 mb-4 [&]:text-[var(--text-3)]" />
    case "custom": {
      const custom = CUSTOM_BLOCKS[block.name]
      if (custom) return <custom.Component />
      // A typo or a removed component: show nothing to visitors, but say so while developing.
      // 📖 Learn: process.env.NODE_ENV ("development" in npm run dev/edit, "production" in builds)
      if (process.env.NODE_ENV === "production") return null
      return (
        <div className="my-4 border border-dashed p-4 text-sm" style={{ borderColor: "var(--text-4)", color: "var(--text-3)" }}>
          No custom block called &ldquo;{block.name}&rdquo; in components/case-study-custom-blocks.tsx
        </div>
      )
    }
  }
}

function Detail({ label, children, first }: { label: string; children: ReactNode; first?: boolean }) {
  return (
    <motion.div variants={itemVariants}>
      <p className={`section-label mb-2 ${first ? "" : "mt-4"}`}>{label}</p>
      {children}
    </motion.div>
  )
}

export function CaseStudyView({ study }: { study: CaseStudy }) {
  // Phones get no extra top padding, same as the hand-built case studies
  const [isMobile, setIsMobile] = useState(false)
  useEffect(() => {
    const check = () => setIsMobile(window.innerWidth < 768)
    check()
    window.addEventListener("resize", check)
    return () => window.removeEventListener("resize", check)
  }, [])

  const d = study.details
  // The labels under the collapsed details, in the order the parts appear
  const detailLabels = [
    d?.role && "Role", d?.stats?.length && "Stats", d?.links?.length && "Links", d?.overview && "Overview", d?.technologies && "Technologies",
  ].filter(Boolean) as string[]

  return (
    <AnimatedPage>
      <CaseStudyNav sections={study.sections.map((s) => ({ id: s.id, label: s.title }))} />
      <div className="mx-auto">
        <AnimatedHeader currentPage={`/${study.id}`} />

        <main className="max-w-3xl mx-auto py-6 px-[var(--page-gutter)] space-y-6 [&_p]:text-[var(--text-2)] [&_li]:text-[var(--text-2)]" style={{ paddingTop: isMobile ? "0px" : "40px" }}>
          <StaggeredContent delay={0}>
            <div className="relative mb-1">
              <div className="mb-2 flex items-start justify-between gap-x-4">
                <h2 className="text-4xl font-bold mb-0">{study.title}</h2>
                {study.link?.href && (
                  <TrackedExternalLink
                    projectId={study.id}
                    linkLabel="Website icon"
                    location="header links"
                    href={study.link.href}
                    target="_blank"
                    rel="noopener noreferrer"
                    aria-label={`${study.link.label || "Website"} (opens in a new tab)`}
                    className="inline-flex shrink-0 rounded-md p-2 text-[var(--text-3)] transition-colors hover:text-[var(--text)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--text-3)]"
                  >
                    <ExternalLink className="h-5 w-5" />
                  </TrackedExternalLink>
                )}
              </div>
            </div>
          </StaggeredContent>

          {study.hero?.src && (
            <StaggeredContent delay={100}>
              <CaseStudyImage
                src={study.hero.src}
                alt={study.hero.alt}
                {...sizeOf(study.hero)}
                loading="eager" // first thing on the page, so don't wait for scrolling
                className="w-full h-auto squircle rounded-lg"
                style={{ borderRadius: 16 }}
              />
            </StaggeredContent>
          )}

          {d && detailLabels.length > 0 && (
            <StaggeredContent delay={300}>
              <CollapsibleDetails labels={detailLabels} animateContent>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-8 mb-12">
                  <div className="space-y-6">
                    {d.role && <Detail label="Role" first><p>{d.role}</p></Detail>}
                    {d.stats?.length ? (
                      <Detail label="Stats" first>
                        <div className="space-y-1">{d.stats.map((s, i) => <p key={i}>{s}</p>)}</div>
                      </Detail>
                    ) : null}
                    {d.links?.length ? (
                      <Detail label="Links" first>
                        <div className="space-y-1">
                          {d.links.map((l, i) => (
                            <TrackedExternalLink key={i} projectId={study.id} linkLabel={l.label} location="links section" href={l.href} target="_blank" rel="noopener noreferrer" className="flex items-center gap-2 hover:underline">
                              <ExternalLink className="w-4 h-4" />
                              {l.label || l.href}
                            </TrackedExternalLink>
                          ))}
                        </div>
                      </Detail>
                    ) : null}
                  </div>
                  <div>
                    {d.overview && <Detail label="Overview" first><p>{d.overview}</p></Detail>}
                    {d.technologies && <Detail label="Technologies" first={!d.overview}><p>{d.technologies}</p></Detail>}
                  </div>
                </div>
              </CollapsibleDetails>
            </StaggeredContent>
          )}

          {study.mission && (
            <StaggeredContent delay={350}>
              <div className="py-8">
                <p className="section-label mb-2">The Mission</p>
                <p className="text-3xl leading-snug" style={{ color: "var(--text)" }}>{study.mission}</p>
              </div>
            </StaggeredContent>
          )}

          <StaggeredContent delay={400}>
            <div className="mb-8">
              {study.sections.map((section, i) => {
                let inSubsection = false
                return (
                  <section key={section.id}>
                    <h2 id={section.id} className={`font-bold text-2xl ${i === 0 ? "mb-3" : "mt-8 mb-4"}`}>{section.title}</h2>
                    {section.blocks.map((block) => {
                      if (block.type === "subheading") inSubsection = true
                      return <BlockView key={block.id} block={block} projectId={study.id} inSubsection={inSubsection && block.type !== "subheading"} />
                    })}
                  </section>
                )
              })}
            </div>
          </StaggeredContent>

          <RelatedProjects currentId={study.id} />
        </main>
      </div>
    </AnimatedPage>
  )
}
