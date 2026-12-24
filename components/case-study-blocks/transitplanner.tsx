"use client"
// Hand-coded pieces of the Transit Planner case study (content/case-studies/transitplanner.md),
// placed there with "::custom <name>". The code is moved from the hand-built
// app/transitplanner/page.tsx, which keeps serving /transitplanner until the Markdown
// version is switched on. Nothing here imports from that page, so it can be deleted then.
//
// The diagrams and the models table were already their own components, so they're
// registered as they are. The rest needed state (zoom, open/closed) that used to live at
// the top of the page; each block now keeps its own.
import { useState, type ComponentType } from "react"
import { createPortal } from "react-dom"
// Glisse liquid-glass button (experimental, see components/animated-header.tsx)
import { Button } from "glisse"
import Image from "next/image"
import { ChevronDown, X } from "lucide-react"
import { CaseStudyImage } from "@/components/case-study-image"
import { SyntaxCodeBlock } from "@/components/syntax-code-block"
import { TrackedExternalLink } from "@/components/tracked-external-link"
import { TransitPlannerModels } from "@/components/transit-planner-models"
import { TransitPlannerCouncilGraph } from "@/components/transit-planner-diagrams/council-graph"
import { TransitPlannerArchitecture } from "@/components/transit-planner-diagrams/architecture"

const PROPOSE_ROUTE_TOOL_SNIPPET = `const PROPOSE_ROUTE_TOOL: ToolDefinition = {
  name: "propose_route",
  description: "Submit the proposed subway route after your written analysis.",
  inputSchema: {
    type: "object",
    properties: {
      name:  { type: "string" },
      type:  { type: "string", enum: ["subway"] },
      color: { type: "string", description: "Hex colour, e.g. #2563eb" },
      stops: {
        type: "array",
        minItems: 6,
        maxItems: 20,
        items: {
          type: "object",
          properties: {
            name:   { type: "string" },
            coords: { type: "array", items: { type: "number" }, minItems: 2 },
          },
          required: ["name", "coords"],
        },
      },
    },
    required: ["name", "type", "color", "stops"],
  },
};`

/**
 * The full-screen image viewer: scroll to zoom towards the cursor, drag to pan, click the
 * picture to zoom in or back out, click outside it to close.
 *
 * On the hand-built page this sat at the top of the page and was shared by every zoomable
 * picture. Here each block that opens it draws its own copy, and closing it unmounts it,
 * which is what resets the zoom (the old page reset it by hand on close).
 *
 * createPortal draws it straight into <body> instead of where the block sits. The case
 * study layout wraps the sections in StaggeredContent, which leaves a CSS transform on its
 * wrapper after fading in, and an ancestor with a transform traps `position: fixed`
 * inside itself, so without the portal the viewer would only cover the page column.
 * 📖 Learn: React createPortal, the CSS containing block (position: fixed under a transform)
 */
function ZoomedImage({ src, onClose }: { src: string; onClose: () => void }) {
  const [zoom, setZoom] = useState({ scale: 1, tx: 0, ty: 0 })
  const [dragging, setDragging] = useState<{ startX: number; startY: number; startTx: number; startTy: number } | null>(null)

  return createPortal(
    <div
      onClick={onClose}
      className="fixed inset-0 z-[200] overflow-hidden"
      style={{ background: "rgba(0,0,0,0.75)", backdropFilter: "blur(8px)", WebkitBackdropFilter: "blur(8px)", cursor: dragging ? "grabbing" : zoom.scale > 1 ? "grab" : "zoom-in" }}
      onWheel={(e) => {
        e.preventDefault()
        // Cursor position relative to the viewport
        const cx = e.clientX
        const cy = e.clientY
        const factor = e.deltaY < 0 ? 1.15 : 1 / 1.15
        const newScale = Math.min(Math.max(zoom.scale * factor, 1), 8)
        // Keep the pixel under the cursor fixed: shift translate proportionally
        setZoom(prev => ({
          scale: newScale,
          tx: cx - (cx - prev.tx) * (newScale / prev.scale),
          ty: cy - (cy - prev.ty) * (newScale / prev.scale),
        }))
      }}
      onMouseDown={(e) => {
        if (zoom.scale <= 1) return
        e.stopPropagation()
        setDragging({ startX: e.clientX, startY: e.clientY, startTx: zoom.tx, startTy: zoom.ty })
      }}
      onMouseMove={(e) => {
        if (!dragging) return
        setZoom(prev => ({ ...prev, tx: dragging.startTx + (e.clientX - dragging.startX), ty: dragging.startTy + (e.clientY - dragging.startY) }))
      }}
      onMouseUp={() => setDragging(null)}
      onMouseLeave={() => setDragging(null)}
    >
      {/* A Glisse glass close button, over the zoomed image. Position goes in the
          inline style (not Tailwind classes) so it beats the `position: relative`
          Glisse's own stylesheet gives its glass. */}
      <Button
        icon={<X className="w-4 h-4" />}
        onClick={(e) => { e.stopPropagation(); onClose() }}
        aria-label="Close image"
        style={{ position: "absolute", top: 16, right: 16, zIndex: 10 }}
      />
      <img
        src={src}
        alt="Enlarged view of the image you clicked" // was missing: screen readers and AI agents skip images with no alt
        onClick={(e) => {
          e.stopPropagation()
          if (zoom.scale > 1) {
            setZoom({ scale: 1, tx: 0, ty: 0 })
          } else {
            const newScale = 2.5
            const cx = e.clientX
            const cy = e.clientY
            setZoom(prev => ({
              scale: newScale,
              tx: cx - (cx - prev.tx) * (newScale / prev.scale),
              ty: cy - (cy - prev.ty) * (newScale / prev.scale),
            }))
          }
        }}
        draggable={false}
        className="absolute max-w-[90vw] max-h-[90vh] w-auto h-auto rounded-xl shadow-2xl"
        style={{
          top: "50%",
          left: "50%",
          transformOrigin: "0 0",
          transform: `translate(calc(-50% + ${zoom.tx}px), calc(-50% + ${zoom.ty}px)) scale(${zoom.scale})`,
          transition: dragging ? "none" : "transform 0.15s ease-out",
          cursor: zoom.scale > 1 ? "zoom-out" : "zoom-in",
        }}
      />
    </div>,
    document.body,
  )
}

/** The Hack Canada award line and the "Try it out!" button (above the details on the old page). */
function AwardAndTryIt() {
  return (
    <div className="flex space-x-3 mb-4">
      <div className="flex squircle bg-zinc-200 dark:bg-zinc-800 max-width w-full rounded-xl border-2">
        <p className="p-2 py-3 px-3.5 text-zinc-800 dark:text-zinc-300">🥇 This project was awarded at Hack Canada 2026</p>
      </div>
      <TrackedExternalLink
        projectId="transitplanner"
        linkLabel="Try it out"
        location="hero CTA"
        href="https://www.transitplanner.app/map"
        target="_blank"
        rel="noopener noreferrer"
        className="truncate squircle rounded-xl flex items-center justify-center p-2 py-3 px-3.5 bg-zinc-800 text-zinc-200 dark:text-zinc-800 dark:bg-zinc-200 transition-transform duration-150 hover:scale-95 active:scale-90"
      >
        Try it out!
      </TrackedExternalLink>
    </div>
  )
}

/** The map and the launch post side by side; tapping one opens it full size. */
function OriginsPictures() {
  const [zoomedImage, setZoomedImage] = useState<string | null>(null)
  return (
    <>
      {zoomedImage && <ZoomedImage src={zoomedImage} onClose={() => setZoomedImage(null)} />}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 my-5">
        <button
          onClick={() => setZoomedImage("/images/projects/transitplanner/banner.png")}
          className="overflow-hidden squircle rounded-lg cursor-zoom-in p-0 border-0 bg-[var(--surface)]"
          style={{ aspectRatio: "4/3" }}
        >
          {/* Inline thumbnail uses a 1600px JPEG (165 KB vs the 3.8 MB PNG); the zoom
              modal still opens the full-size original, so it only downloads on tap.
              images.unoptimized is on, so Next.js won't resize these for us. */}
          <CaseStudyImage src="/images/projects/transitplanner/banner-web.jpg" alt="Transit Planner map" decoding="async" className="w-full h-full object-cover" />
        </button>
        <button
          onClick={() => setZoomedImage("/images/projects/transitplanner/launch-tweet.png")}
          className="overflow-hidden squircle rounded-lg cursor-zoom-in p-0 border-0 bg-[var(--surface)]"
          style={{ aspectRatio: "4/3" }}
        >
          {/* 1600px JPEG (225 KB vs the 4.2 MB PNG); zoom still opens the original */}
          <CaseStudyImage src="/images/projects/transitplanner/launch-tweet-web.jpg" alt="Transit Planner launch on X" decoding="async" className="w-full h-full object-cover" />
        </button>
      </div>
    </>
  )
}

/** "The initial architecture we drew": folded until clicked, and the drawing opens full size. */
function InitialArchitecture() {
  const [zoomedImage, setZoomedImage] = useState<string | null>(null)
  const [showDiagram, setShowDiagram] = useState(false)
  return (
    <>
      {zoomedImage && <ZoomedImage src={zoomedImage} onClose={() => setZoomedImage(null)} />}
      <button
        onClick={() => setShowDiagram(v => !v)}
        className="flex items-center gap-2 mb-3"
        style={{ background: "none", border: "none", padding: 0, cursor: "pointer", color: "var(--text-3)" }}
      >
        <ChevronDown
          className="w-4 h-4 transition-transform duration-200"
          style={{ transform: showDiagram ? "rotate(0deg)" : "rotate(-90deg)" }}
        />
        The initial architecture we drew
      </button>
      {showDiagram && (
        <div className="photo-card mb-6" style={{ padding: 0, overflow: "hidden", borderRadius: 20 }}>
          <button
            onClick={() => setZoomedImage("/images/projects/transitplanner/initial-system-diagram.png")}
            className="w-full p-0 border-0 bg-transparent cursor-zoom-in"
          >
            <Image
              src="/images/projects/transitplanner/initial-system-diagram.png"
              alt="Transit Planner System Diagram"
              width={1678}
              height={1760}
              className="w-full h-auto"
              style={{ display: "block", borderRadius: 20 }}
            />
          </button>
        </div>
      )}
    </>
  )
}

/**
 * The whole CI/CD paragraph, because its "preview badge" words show the badge picture on
 * hover, and a custom block can't sit inside a sentence. Edit the wording here, not in the
 * Markdown file.
 */
function CiCdWithPreviewBadge() {
  return (
    <p className="mb-2">CI runs the test suite and a route-data validator on every PR; deploys go through Vercel on push. Test builds are released at <a className="hover:underline" href="https://test.transitplanner.app/">https://test.transitplanner.app/</a> for testing. Personally love this{" "}
      {/* The badge image only shows while these words are hovered. tabIndex={0} makes
          the words focusable, so group-focus also reveals it for keyboard users and on
          phones, where a tap focuses the element (touch screens have no hover).
          📖 Learn: Tailwind group-hover / group-focus */}
      <span
        tabIndex={0}
        className="group relative cursor-help underline decoration-dotted underline-offset-4 outline-none"
        style={{ color: "var(--text)" }}
      >
        preview badge
        {/* Solid card behind the image: badge.png has transparent, faded edges,
            which let the paragraph underneath show through. */}
        <span
          className="pointer-events-none absolute bottom-full left-1/2 z-20 mb-3 block w-[min(420px,80vw)] -translate-x-1/2 translate-y-1 rounded-xl border p-1.5 opacity-0 shadow-2xl transition duration-200 group-hover:translate-y-0 group-hover:opacity-100 group-focus:translate-y-0 group-focus:opacity-100"
          style={{ background: "var(--card-bg)", borderColor: "var(--border-2)" }}
        >
          {/* loading="lazy" still works here: the hidden image sits in the page layout,
              so it loads as you scroll near it, ready before you hover.
              📖 Learn: native lazy loading (loading="lazy"), decoding="async" */}
          <CaseStudyImage
            src="/images/projects/transitplanner/badge.png"
            alt="The yellow PREVIEW BUILD badge on test builds of Transit Planner"
            loading="lazy"
            decoding="async"
            className="block w-full rounded-lg"
          />
        </span>
      </span>
      .
    </p>
  )
}

/** The propose_route schema, folded to one line like a code editor until it's opened. */
function ToolSchema() {
  const [showToolSchema, setShowToolSchema] = useState(false)
  if (showToolSchema) {
    return (
      <>
        {/* Same full-width bar as the folded state, so open and close are equally easy to hit */}
        <button
          onClick={() => setShowToolSchema(false)}
          aria-expanded={true}
          className="mb-2 flex w-full items-center gap-2 rounded-lg border px-4 py-3 text-left font-mono text-[13px] leading-relaxed transition-[filter] hover:brightness-125"
          style={{ background: "#1e1e1e", color: "#858585", borderColor: "var(--border-2)", cursor: "pointer" }}
        >
          <ChevronDown className="h-4 w-4 shrink-0" />
          Hide code
        </button>
        <SyntaxCodeBlock language="typescript" code={PROPOSE_ROUTE_TOOL_SNIPPET} />
      </>
    )
  }
  // Folded like an editor: the code block's own dark rectangle, first line only,
  // with VS Code Dark+ token colours so it reads as code before it's opened.
  return (
    <button
      onClick={() => setShowToolSchema(true)}
      aria-expanded={false}
      aria-label="Expand the propose_route tool schema"
      className="mb-6 flex w-full items-center gap-2 rounded-lg border px-4 py-3 text-left font-mono text-[13px] leading-relaxed transition-[filter] hover:brightness-125"
      style={{ background: "#1e1e1e", color: "#d4d4d4", borderColor: "var(--border-2)", cursor: "pointer" }}
    >
      <ChevronDown className="h-4 w-4 shrink-0" style={{ transform: "rotate(-90deg)", color: "#858585" }} />
      <span className="truncate">
        <span style={{ color: "#569cd6" }}>const</span>{" "}
        <span style={{ color: "#4fc1ff" }}>PROPOSE_ROUTE_TOOL</span>:{" "}
        <span style={{ color: "#4ec9b0" }}>ToolDefinition</span> = {"{"}
        <span className="mx-0.5 rounded px-1" style={{ background: "#3a3d41", color: "#c5c5c5" }}>…</span>
        {"}"}
      </span>
    </button>
  )
}

// The names below are what goes after "::custom" in the Markdown file.
export const transitplannerBlocks: Record<string, { label: string; Component: ComponentType }> = {
  "transitplanner-award": { label: "Transit Planner: Hack Canada award and Try it out button", Component: AwardAndTryIt },
  "transitplanner-origins-pictures": { label: "Transit Planner: map and launch post side by side (tap to zoom)", Component: OriginsPictures },
  "transitplanner-council-graph": { label: "Transit Planner: AI council graph", Component: TransitPlannerCouncilGraph },
  "transitplanner-architecture": { label: "Transit Planner: architecture diagram", Component: TransitPlannerArchitecture },
  "transitplanner-initial-architecture": { label: "Transit Planner: the initial architecture we drew (folds open)", Component: InitialArchitecture },
  "transitplanner-ci-cd": { label: "Transit Planner: CI/CD paragraph with the preview badge on hover", Component: CiCdWithPreviewBadge },
  "transitplanner-tool-schema": { label: "Transit Planner: propose_route tool schema (folds open)", Component: ToolSchema },
  "transitplanner-models": { label: "Transit Planner: models", Component: TransitPlannerModels },
}
