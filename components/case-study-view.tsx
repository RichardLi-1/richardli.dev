"use client"
// Draws a case study from its data (lib/case-study.ts), in the standard case study layout:
// title, banner, collapsible details, mission, then the sections with a side nav. Used by
// the case study pages (app/[caseStudy]/page.tsx), and by the editor, which draws the page
// exactly as visitors see it and edits it in place.
//
// The animations come with the layout: each part fades in after the one before
// (StaggeredContent), the details open with a stagger, and the side nav plays its intro.
// Anything more particular is a custom block (components/case-study-custom-blocks.tsx).
//
// Editing: the editor passes `edit`, a set of functions that wrap each piece of the page
// (a text, an image, a block…) in its editing controls. Without it, nothing is editable and
// none of the editor's code is downloaded: visitors only ever get this file.
import { useEffect, useMemo, useState, type ReactNode } from "react"
import Link from "next/link"
import ReactMarkdown, { type Components } from "react-markdown"
import { ArrowUpRight, ExternalLink, Github, X } from "lucide-react"
import { motion } from "framer-motion"
import { Button } from "glisse"
import { AnimatedPage } from "@/components/animated-page"
import { StaggeredContent } from "@/components/staggered-content"
import { AnimatedHeader } from "@/components/animated-header"
import { CaseStudyImage } from "@/components/case-study-image"
import { CaseStudyNav } from "@/components/case-study-nav"
import { CollapsibleDetails, itemVariants } from "@/components/collapsible-details"
import { RelatedProjects } from "@/components/related-projects"
import { SyntaxCodeBlock } from "@/components/syntax-code-block"
import { TrackedExternalLink } from "@/components/tracked-external-link"
import { CUSTOM_BLOCKS } from "@/components/case-study-custom-blocks"
import { AppStoreIcon } from "@/components/icons/app-store-icon"
import { useIsPanel } from "@/hooks/use-is-panel"
import placeholders from "@/lib/image-placeholders.json"
import type { Block, CaseStudy, Img, Video } from "@/lib/case-study"

const SIZES = placeholders as Record<string, { w: number; h: number }>

/** Where a value lives in the case study, e.g. ["sections", 2, "blocks", 0, "text"]. */
export type Path = (string | number)[]

/** The editor's hooks (see components/case-study-editor.tsx). Each returns what to draw. */
export interface EditHooks {
  /** A piece of text. `display` is how it looks when not being edited. */
  text(spot: { path: Path; value: string; display: ReactNode; placeholder: string; multiline?: boolean; formatted?: boolean }): ReactNode
  /** An image or video, with controls to replace it. */
  media(spot: { path: Path; kind: "image" | "video" | "icon" | "banner"; display: ReactNode }): ReactNode
  /** One block, with its hover controls (drag, add, move, delete). */
  block(spot: { section: number; index: number; display: ReactNode }): ReactNode
  /** One section, with its controls. */
  section(spot: { index: number; display: ReactNode }): ReactNode
  /** The "add a block" row at the end of a section, and "add a section" after the last. */
  sectionEnd(index: number): ReactNode
  afterSections(): ReactNode
  /** Under the left table of contents: a button to add a section. */
  navEnd(): ReactNode
  /** The details, as an editable list of labels and lines. */
  details(): ReactNode
}

/** The image's size: as stored if known, else from the generated placeholder list. */
function sizeOf(src: string, image?: Img): { width?: number; height?: number } {
  if (image?.width && image?.height) return { width: image.width, height: image.height }
  const known = SIZES[src]
  return known ? { width: known.w, height: known.h } : {}
}

const isExternal = (href: string) => /^(https?:|mailto:)/.test(href)

/**
 * Text with **bold**, `code` and [links](…). Only those: headings, images and raw HTML in a
 * text field are shown as plain text, so a paragraph can't break the page's structure.
 * 📖 Learn: react-markdown allowedElements and unwrapDisallowed
 */
export function Inline({ text, projectId, linkClass = "underline" }: { text: string; projectId: string; linkClass?: string }) {
  const components: Components = {
    p: ({ children }) => <>{children}</>, // whoever uses this supplies the paragraph
    strong: ({ children }) => <strong style={{ color: "var(--text)" }}>{children}</strong>,
    code: ({ children }) => (
      <code className="text-sm px-1 py-0.5 rounded" style={{ background: "var(--surface)", color: "var(--text)" }}>{children}</code>
    ),
    a: ({ href = "", children }) =>
      isExternal(href) ? (
        <TrackedExternalLink projectId={projectId} linkLabel={String(children)} location="case study body" href={href} target="_blank" rel="noopener noreferrer" className={linkClass} style={{ color: "var(--text)" }}>
          {children}
        </TrackedExternalLink>
      ) : (
        <Link href={href} className={linkClass} style={{ color: "var(--text)" }}>{children}</Link>
      ),
  }
  return (
    <ReactMarkdown allowedElements={["p", "strong", "em", "code", "a"]} unwrapDisallowed components={components}>
      {text}
    </ReactMarkdown>
  )
}

/** An image, or a light and a dark version of one (the site's theme picks which shows). */
function Picture({ image, className, eager }: { image: Img; className: string; eager?: boolean }) {
  const common = { alt: image.alt, loading: eager ? ("eager" as const) : ("lazy" as const), style: { borderRadius: 16 } }
  if (!image.dark) return <CaseStudyImage src={image.src} {...sizeOf(image.src, image)} {...common} className={className} />
  return (
    <>
      <CaseStudyImage src={image.src} {...sizeOf(image.src, image)} {...common} className={`${className} dark:hidden`} />
      <CaseStudyImage src={image.dark} {...sizeOf(image.dark)} {...common} className={`${className} hidden dark:block`} />
    </>
  )
}

/** A looping, silent video that plays by itself, like the hand-built pages' demos. */
function LoopingVideo({ video, className }: { video: Video; className: string }) {
  // The poster's size reserves the video's box, so the page doesn't jump when it loads
  const size = video.poster ? SIZES[video.poster] : undefined
  return (
    <video
      src={video.src}
      poster={video.poster}
      aria-label={video.label}
      className={className}
      style={size ? { aspectRatio: `${size.w} / ${size.h}` } : undefined}
      autoPlay
      loop
      muted
      playsInline
      disablePictureInPicture
      disableRemotePlayback
    />
  )
}

function CustomBlock({ name }: { name: string }) {
  const custom = CUSTOM_BLOCKS[name]
  if (custom) return <custom.Component />
  // A typo or a removed component: show nothing to visitors, but say so while developing.
  // 📖 Learn: process.env.NODE_ENV ("development" in npm run dev/edit, "production" in builds)
  if (process.env.NODE_ENV === "production") return null
  return (
    <div className="my-4 border border-dashed p-4 text-sm" style={{ borderColor: "var(--text-4)", color: "var(--text-3)" }}>
      {name ? <>No custom block called &ldquo;{name}&rdquo; in components/case-study-custom-blocks.tsx</> : "Pick a custom block"}
    </div>
  )
}

function BlockView({ block, at, projectId, inSubsection, edit }: { block: Block; at: Path; projectId: string; inSubsection: boolean; edit?: EditHooks }) {
  // Paragraphs under a subheading sit closer together, as in the hand-built pages
  const gap = inSubsection ? "mb-2" : "mb-4"
  /** A text spot: editable while editing, plain otherwise. */
  const text = (key: string, value: string, display: ReactNode, placeholder: string, opts: { multiline?: boolean; formatted?: boolean } = {}) =>
    edit ? edit.text({ path: [...at, key], value, display, placeholder, ...opts }) : display
  const formatted = (value: string) => <Inline text={value} projectId={projectId} />

  switch (block.type) {
    case "paragraph": {
      const body = text("text", block.text, formatted(block.text), "Write something…", { multiline: true, formatted: true })
      // A paragraph with no icon; or one being added in the editor, which has no file yet
      if (!block.icon || (!block.icon.src && !edit)) return <p className={gap}>{body}</p>
      const icon = block.icon.src ? <img src={block.icon.src} alt={block.icon.alt} width={48} height={48} className="shrink-0" /> : null
      return (
        <div className="mb-4 flex items-center gap-4">
          {edit ? edit.media({ path: [...at, "icon"], kind: "icon", display: icon }) : icon}
          <p>{body}</p>
        </div>
      )
    }
    case "subheading":
      return <h3 className="font-semibold mt-4 mb-2 text-lg">{text("text", block.text, block.text, "Subheading")}</h3>
    case "image": {
      const picture = block.image.src ? <Picture image={block.image} className="w-full h-auto squircle rounded-lg" /> : null
      if (!picture && !edit) return null
      return (
        <figure className="my-6">
          {edit ? edit.media({ path: [...at, "image"], kind: "image", display: picture }) : picture}
          {(block.caption || edit) && (
            <figcaption className="mt-2 text-sm" style={{ color: "var(--text-3)" }}>{text("caption", block.caption ?? "", block.caption, "Add a caption (optional)")}</figcaption>
          )}
        </figure>
      )
    }
    case "video": {
      const player = block.video.src ? <LoopingVideo video={block.video} className="w-full squircle rounded-lg" /> : null
      if (!player && !edit) return null
      return (
        <figure className="my-6">
          {edit ? edit.media({ path: [...at, "video"], kind: "video", display: player }) : player}
          {(block.caption || edit) && (
            <figcaption className="mt-2 text-sm" style={{ color: "var(--text-3)" }}>{text("caption", block.caption ?? "", block.caption, "Add a caption (optional)")}</figcaption>
          )}
        </figure>
      )
    }
    case "embed": {
      // 16:9 box with the player filling it. 📖 Learn: aspect-ratio
      const player = block.src ? (
        <div className="relative w-full overflow-hidden rounded-lg" style={{ aspectRatio: "16 / 9" }}>
          <iframe
            className="absolute inset-0 h-full w-full"
            src={block.src}
            title={block.title || "Video"}
            allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
            referrerPolicy="strict-origin-when-cross-origin"
            allowFullScreen
            loading="lazy"
          />
        </div>
      ) : null
      if (!player && !edit) return null
      return (
        <div className="my-6">
          {player}
          {edit && <div className="mt-2 text-sm" style={{ color: "var(--text-3)" }}>{text("src", block.src, block.src, "Paste a YouTube or Vimeo player address (…/embed/…)")}</div>}
        </div>
      )
    }
    case "code":
      return (
        <div className="my-4">
          {edit
            ? edit.text({ path: [...at, "code"], value: block.code, display: <SyntaxCodeBlock language={block.language} code={block.code || " "} />, placeholder: "Code", multiline: true })
            : <SyntaxCodeBlock language={block.language} code={block.code} />}
        </div>
      )
    case "list": {
      // <ol> numbers its items (1, 2, 3) by itself, <ul> draws bullets. Same items either way.
      // 📖 Learn: <ol> vs <ul>, and Tailwind's list-decimal / list-disc
      const items = block.items.map((item, i) => <li key={i}>{formatted(item)}</li>)
      const shown = block.ordered
        ? <ol className="list-decimal pl-5 space-y-1">{items}</ol>
        : <ul className="list-disc pl-5 space-y-1">{items}</ul>
      return (
        <div className={gap}>
          {edit
            ? edit.text({
                path: [...at, "items"],
                value: block.items.join("\n"),
                display: shown,
                placeholder: "One item per line",
                multiline: true,
                formatted: true,
              })
            : shown}
        </div>
      )
    }
    case "quote":
      return (
        <blockquote className="my-6 border-l-2 pl-5" style={{ borderColor: "var(--border-2)" }}>
          <p className="text-xl leading-snug" style={{ color: "var(--text)" }}>{text("text", block.text, block.text, "The quote", { multiline: true })}</p>
          {(block.by || edit) && <p className="mt-2 text-sm" style={{ color: "var(--text-3)" }}>{text("by", block.by ?? "", block.by, "Who said it (optional)")}</p>}
        </blockquote>
      )
    case "note":
      return <p className="mt-4 mb-4 [&]:text-[var(--text-3)]">{text("text", block.text, formatted(block.text), "A quieter line", { formatted: true })}</p>
    case "custom":
      return <CustomBlock name={block.name} />
  }
}

/**
 * The banner: a hand-coded one, a video, or an image. With `heroAspect` it's cropped to that
 * shape (object-cover fills the box and trims what doesn't fit), as most hand-built pages did
 * with 16:9; without it, it shows whole. 📖 Learn: aspect-ratio, object-fit: cover
 */
function Banner({ study }: { study: CaseStudy }) {
  if (study.heroCustom) return <CustomBlock name={study.heroCustom} />
  const hero = study.hero
  if (!hero?.src) return null
  const crop = study.heroAspect
  const fill = crop ? "w-full h-full object-cover" : "w-full h-auto"
  const media = "kind" in hero
    ? <LoopingVideo video={hero} className={`block ${fill} squircle`} />
    : <Picture image={hero} eager className={`${fill} squircle rounded-lg`} />
  if (!crop && !("kind" in hero)) return media
  return (
    <div className="relative w-full overflow-hidden squircle rounded-lg bg-[var(--surface)]" style={{ borderRadius: 16, aspectRatio: crop }}>
      {media}
    </div>
  )
}

/** One line in the details: a link row with an icon under "Links", else formatted text. */
function DetailLine({ label, line, projectId }: { label: string; line: string; projectId: string }) {
  const link = line.match(/^\[([^\]]+)\]\(([^)\s]+)\)$/)
  if (label === "Links" && link && isExternal(link[2])) {
    return (
      <TrackedExternalLink projectId={projectId} linkLabel={link[1]} location="links section" href={link[2]} target="_blank" rel="noopener noreferrer" className="flex items-center gap-2 hover:underline">
        <ExternalLink className="w-4 h-4" />
        {link[1]}
      </TrackedExternalLink>
    )
  }
  return <p><Inline text={line} projectId={projectId} linkClass="hover:underline" /></p>
}

export function CaseStudyView({ study, edit }: { study: CaseStudy; edit?: EditHooks }) {
  // Opened inside the projects page's side panel (?panel=1): no site header or side nav,
  // and two buttons to open the page in full or close the panel
  const isPanel = useIsPanel()
  // Phones get no extra top padding, same as the hand-built case studies
  const [isMobile, setIsMobile] = useState(false)
  useEffect(() => {
    const check = () => setIsMobile(window.innerWidth < 768)
    check()
    window.addEventListener("resize", check)
    return () => window.removeEventListener("resize", check)
  }, [])

  const text = (path: Path, value: string, display: ReactNode, placeholder: string, opts: { multiline?: boolean } = {}) =>
    edit ? edit.text({ path, value, display, placeholder, ...opts }) : display

  // Details: everything before "Overview" in the left column, Overview and after on the right
  const details = study.details ?? []
  const split = details.findIndex((d) => d.label === "Overview")
  const left = split === -1 ? details : details.slice(0, split)
  const right = split === -1 ? [] : details.slice(split)
  const hasBanner = !!(study.heroCustom || study.hero?.src)

  // The side nav's list, rebuilt only when a section's anchor or title really changes. In the
  // editor every keystroke redraws the page, and a brand-new array each time would make the
  // nav think its sections changed and replay its opening animation on every edit.
  // 📖 Learn: useMemo, and why React compares arrays by identity, not contents
  const navKey = study.sections.map((s) => `${s.id}=${s.title}`).join("|")
  const navSections = useMemo(() => study.sections.map((s) => ({ id: s.id, label: s.title })), [navKey]) // eslint-disable-line react-hooks/exhaustive-deps -- navKey stands in for the sections

  return (
    <AnimatedPage>
      {!isPanel && <CaseStudyNav sections={navSections} footer={edit?.navEnd()} />}
      {isPanel && (
        <div style={{ position: "fixed", top: 16, right: 16, display: "flex", gap: 6, zIndex: 50 }}>
          <Button icon={<ArrowUpRight className="w-4 h-4" />} onClick={() => window.parent.postMessage({ type: "panel-action", action: "open" }, "*")} aria-label="Open in full page" />
          <Button icon={<X className="w-4 h-4" />} onClick={() => window.parent.postMessage({ type: "panel-action", action: "close" }, "*")} aria-label="Close panel" />
        </div>
      )}
      <div className="mx-auto">
        <AnimatedHeader currentPage={`/${study.id}`} />

        <main className="max-w-3xl mx-auto py-6 px-[var(--page-gutter)] space-y-6 [&_p]:text-[var(--text-2)] [&_li]:text-[var(--text-2)]" style={{ paddingTop: isMobile ? "0px" : "40px" }}>
          <StaggeredContent delay={0}>
            <div className={`relative mb-1 ${isPanel ? "pr-28" : ""}`}>
              <div className="mb-2 flex items-start justify-between gap-x-4">
                <h2 className="text-4xl font-bold mb-0 flex items-center gap-2">
                  {study.logo?.src && <CaseStudyImage src={study.logo.src} alt={study.logo.alt} className="w-8 h-8 object-contain shrink-0" />}
                  <span>{text(["title"], study.title, study.title, "Title")}</span>
                </h2>
                {study.titleLinks?.length ? (
                  <div className="flex shrink-0">
                    {study.titleLinks.map((l, i) => {
                      const github = /github\.com/.test(l.href)
                      const appStore = /apps\.apple\.com/.test(l.href)
                      return (
                        <TrackedExternalLink
                          key={i}
                          projectId={study.id}
                          linkLabel={github ? "GitHub icon" : appStore ? "App Store icon" : "Website icon"}
                          location="header links"
                          href={l.href}
                          target="_blank"
                          rel="noopener noreferrer"
                          aria-label={`${l.label || (github ? "GitHub" : "Website")} (opens in a new tab)`}
                          className="inline-flex shrink-0 rounded-md p-2 text-[var(--text-3)] transition-colors hover:text-[var(--text)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--text-3)]"
                        >
                          {github ? <Github className="h-5 w-5" /> : appStore ? <AppStoreIcon className="h-5 w-5" /> : <ExternalLink className="h-5 w-5" />}
                        </TrackedExternalLink>
                      )
                    })}
                  </div>
                ) : null}
              </div>
              {(study.subtitle || edit) && (
                <p className="text-m" style={{ color: "var(--text-3)" }}>{text(["subtitle"], study.subtitle ?? "", study.subtitle, "Subtitle, e.g. Web App, 2026 (optional)")}</p>
              )}
            </div>
          </StaggeredContent>

          {(hasBanner || edit) && (
            <StaggeredContent delay={100}>
              {/* data-launch-target: the homepage card morphs into this banner (components/app-launch.tsx) */}
              <div data-launch-target>
                {edit ? edit.media({ path: ["hero"], kind: "banner", display: hasBanner ? <Banner study={study} /> : null }) : <Banner study={study} />}
              </div>
            </StaggeredContent>
          )}

          {study.belowBanner && (
            <StaggeredContent delay={200}>
              <CustomBlock name={study.belowBanner} />
            </StaggeredContent>
          )}

          {edit ? (
            <StaggeredContent delay={300}>{edit.details()}</StaggeredContent>
          ) : details.length > 0 && (
            <StaggeredContent delay={300}>
              <CollapsibleDetails labels={details.map((d) => d.label)} animateContent>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-8 mb-12">
                  <div className="space-y-6">
                    {left.map((d, i) => (
                      <motion.div key={i} variants={itemVariants}>
                        <p className="section-label mb-2">{d.label}</p>
                        <div className="space-y-1">{d.lines.map((line, j) => <DetailLine key={j} label={d.label} line={line} projectId={study.id} />)}</div>
                      </motion.div>
                    ))}
                  </div>
                  <div>
                    {right.map((d, i) => (
                      <motion.div key={i} variants={itemVariants}>
                        <p className={`section-label mb-2 ${i ? "mt-4" : ""}`}>{d.label}</p>
                        <div className="space-y-1">{d.lines.map((line, j) => <DetailLine key={j} label={d.label} line={line} projectId={study.id} />)}</div>
                      </motion.div>
                    ))}
                  </div>
                </div>
              </CollapsibleDetails>
            </StaggeredContent>
          )}

          {(study.mission || edit) && (
            <StaggeredContent delay={350}>
              <div className="py-8">
                <p className="section-label mb-2">The Mission</p>
                <p className="text-3xl leading-snug" style={{ color: "var(--text)" }}>{text(["mission"], study.mission ?? "", study.mission, "The one-line goal of the project (optional)", { multiline: true })}</p>
              </div>
            </StaggeredContent>
          )}

          <StaggeredContent delay={400}>
            <div className="mb-8">
              {study.sections.map((section, si) => {
                let inSubsection = false
                const drawn = (
                  <section>
                    <h2 id={section.id} className={`font-bold text-2xl ${si === 0 ? "mb-3" : "mt-8 mb-4"}`}>
                      {text(["sections", si, "title"], section.title, section.title, "Section title")}
                    </h2>
                    {section.blocks.map((block, bi) => {
                      if (block.type === "subheading") inSubsection = true
                      const view = <BlockView block={block} at={["sections", si, "blocks", bi]} projectId={study.id} inSubsection={inSubsection && block.type !== "subheading"} edit={edit} />
                      return <div key={block.id}>{edit ? edit.block({ section: si, index: bi, display: view }) : view}</div>
                    })}
                    {edit?.sectionEnd(si)}
                  </section>
                )
                return <div key={edit ? si : section.id}>{edit ? edit.section({ index: si, display: drawn }) : drawn}</div>
              })}
              {edit?.afterSections()}
            </div>
          </StaggeredContent>

          {!isPanel && !edit && <RelatedProjects currentId={study.id} />}
        </main>
      </div>
    </AnimatedPage>
  )
}
