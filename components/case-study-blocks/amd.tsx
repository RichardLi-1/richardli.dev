"use client"
// Hand-coded pieces of the AMD case study (content/case-studies/amd.md), moved here from
// app/amd/page.tsx. The Markdown places them with "::custom <name>", and the banner with
// "hero-custom: amd-horizon". Their text lives in this file, not in the Markdown, so it
// can't be changed in the case study editor: edit it here.
//
// Each takeaway is its own block (rather than one block for the whole list) so the editor
// can reorder them, or put ordinary text between them.
import { Fragment, useRef, type ComponentType, type CSSProperties } from "react"
import { Lock, Users } from "lucide-react"
import { useInView } from "framer-motion"
import { AmdAtmosphere } from "@/components/amd-atmosphere"
import { CaseStudyImage } from "@/components/case-study-image"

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

// ── Banner ("hero-custom: amd-horizon") ──

function AmdHorizonBanner() {
  // Hero. There's no AMD banner asset yet, so this is the logo centred on a
  // surface panel rather than an <img> that would 404. Drop a banner at
  // /images/projects/amd/banner.webp and swap this block when one exists.
  //
  // data-launch-target: the homepage card morphs into this banner (components/app-launch.tsx).
  // The shared layout (components/case-study-view.tsx) already puts it on the wrapper
  // around every banner, which suits this one: AmdAtmosphere doesn't pass extra attributes through.
  return (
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
  )
}

// ── Confidential notice ("::custom amd-nda-notice") ──

function AmdNdaNotice() {
  // ── Confidential notice ──
  // Placed directly under the hero, before any detail, so it frames
  // everything that follows rather than reading as a footnote.
  // In the Markdown layout nothing can sit between the banner and the details, so it
  // opens the first section instead: still before any of the write-up.
  return (
    <div
      // mb-4 matches the gap the shared layout leaves under a paragraph.
      // w-fit: as wide as its one sentence, not the whole column; py-3 keeps it short.
      className="squircle rounded-xl w-fit px-4 py-3 mb-4"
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
  )
}

// ── Apple picking photos ("::custom amd-apple-picking") ──
// A custom block because the Markdown format has no side-by-side images: as two
// ordinary image blocks, each 3:4 photo would fill the column and be about 1000px tall.

function AmdApplePicking() {
  return (
    // Portrait photos: side by side on desktop, stacked on phones where two columns would be tiny.
    // 📖 Learn: Tailwind responsive prefixes (sm:) — https://tailwindcss.com/docs/responsive-design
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
  )
}

// ── Takeaways ("::custom amd-takeaway-…") ──
// Stacked rows (icon left, text right) instead of 3 columns: the page is only
// max-w-3xl wide, so columns left ~230px each and the longer takeaways got squished.
// 📖 Learn: Flexbox — https://css-tricks.com/snippets/css/a-guide-to-flexbox/
//
// On the hand-built page the rows sat in one "space-y-8" list. As separate blocks there's
// no shared parent to space them, so each row carries its own mb-8 for the same gap.
// On each icon, shrink-0 stops flexbox from squeezing it when the text beside it
// is long, and mt-0.5 nudges it down to line up with the title's first line.

function AmdTakeawayTechNerds() {
  return (
    <div className="flex items-start gap-4 mb-8">
      <PcWithMonitorIcon className="w-6 h-6 shrink-0 mt-0.5" style={{ color: "var(--text)" }} />
      <div>
        <h3 className="font-bold mb-2">The best engineers are also tech nerds</h3>
        <p style={{ color: "var(--text-2)" }}>I used to believe that my childhood of binging Linus Tech Tips daily gave me no edge as I pursued software, or that I need to specialize my knowledge in strictly one area, but some of the best engineers I worked with were also gamers and PC building enthusiasts, who always had answers to my questions ranging from software design to Corsair power cables. I think this fundamentally changed the way I see software, away from a grind and more as an extension of my passion for tech, like it was as a kid!</p>
        {/* Portrait photo, so the frame is capped at max-w-sm (384px): at the column's full
            width a 3:4 image would be about 1000px tall and bury the other takeaways.
            .photo-frame (app/globals.css) draws the paper, its shadow and slight tilt.
            mt-6 instead of mt-4: the tilted top corner lifts a few px, so it needs a bit
            more room under the paragraph.
            📖 Learn: Tailwind max-width (max-w-sm), the <figure> element */}
        <figure className="photo-frame mt-6 max-w-sm">
          {/* The torn edge. .photo-frame::before (app/globals.css) points at this filter
              with filter: url(#torn-paper-edge). It does two things:
                1. feTurbulence paints random cloudy noise ("fractalNoise"). baseFrequency
                   0.04 means bumps about 25px apart; numOctaves 4 adds three finer layers
                   on top (12px, 6px, 3px), the small jagged fibres of a real tear. seed
                   picks one fixed pattern, so the tear looks the same on every visit.
                2. feDisplacementMap moves each pixel of the paper by the noise: the red
                   channel pushes it sideways, green up or down, by up to scale / 2 px.
                   Inside the paper every pixel is the same colour, so moving them
                   changes nothing; only the edge, where paper meets nothing, gets ragged.
              x/y/width/height make the filter's canvas a bit bigger than the paper, so
              edges pushed outward aren't cut off. colorInterpolationFilters="sRGB" keeps
              the noise centred on "no movement" (the default, linearRGB, shifts it).
              The <svg> itself is 0 by 0 and absolute, so it takes no space on the page.
              📖 Learn: SVG filters (feTurbulence, feDisplacementMap) */}
          <svg aria-hidden="true" width="0" height="0" className="absolute">
            <filter
              id="torn-paper-edge"
              x="-5%"
              y="-5%"
              width="110%"
              height="110%"
              colorInterpolationFilters="sRGB"
            >
              <feTurbulence type="fractalNoise" baseFrequency="0.04" numOctaves={4} seed={7} result="noise" />
              <feDisplacementMap in="SourceGraphic" in2="noise" scale={8} xChannelSelector="R" yChannelSelector="G" />
            </filter>
          </svg>
          <CaseStudyImage
            src="/images/projects/amd/pc-build.webp"
            alt="A PC on an open test bench in the AMD lab: tower CPU cooler and RGB RAM on the motherboard, a Corsair RM850x power supply and its cables below, and a monitor showing the Windows desktop behind it"
            // Same setup as the other AMD photos: reserve the 3:4 box, load only near the viewport
            width={1200}
            height={1600}
            loading="lazy"
            // No squircle/rounded classes here: a print has square corners
            className="w-full h-auto"
          />
        </figure>
      </div>
    </div>
  )
}

function AmdTakeawayContext() {
  return (
    <div className="flex items-start gap-4 mb-8">
      <ContextDotsIcon className="w-6 h-6 shrink-0 mt-0.5" style={{ color: "var(--text)" }} />
      <div>
        <h3 className="font-bold mb-2">Context engineering and inference engineering are crucial</h3>
        <p style={{ color: "var(--text-2)" }}>As foundation models advance, the next step in agentic workflows is properly organized context. Hardware is another bottleneck; I got the chance to learn about the emerging field of low-latency inference engineering. Really interested in this now.</p>
      </div>
    </div>
  )
}

function AmdTakeawayTrust() {
  return (
    <div className="flex items-start gap-4 mb-8">
      <Users className="w-6 h-6 shrink-0 mt-0.5" style={{ color: "var(--text)" }} />
      <div>
        <h3 className="font-bold mb-2">Gaining people's trust</h3>
        <p style={{ color: "var(--text-2)" }}>Once you are knowledgeable enough, everything is a matter of fact. I think this is crucial for allowing people to trust your vision.</p>
      </div>
    </div>
  )
}

function AmdTakeawayScaleUp() {
  // Watches the "scoping small, then scaling up" takeaway. margin "0px 0px -50% 0px"
  // pulls the bottom of the watched area up to the middle of the screen, so this turns
  // true once the takeaway has scrolled up past the middle. once: true keeps it true afterwards.
  // 📖 Learn: IntersectionObserver rootMargin: https://developer.mozilla.org/en-US/docs/Web/API/IntersectionObserver/rootMargin
  const scaleTakeawayRef = useRef<HTMLDivElement>(null)
  const scaleWordsActive = useInView(scaleTakeawayRef, { once: true, margin: "0px 0px -50% 0px" })

  return (
    // is-scaled switches on the small/up size change (app/globals.css)
    <div ref={scaleTakeawayRef} className={`flex items-start gap-4 mb-8 ${scaleWordsActive ? "is-scaled" : ""}`}>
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
  )
}

function AmdTakeawayPms() {
  return (
    <div className="flex items-start gap-4 mb-8">
      <MegaphoneIcon className="w-6 h-6 shrink-0 mt-0.5" style={{ color: "var(--text)" }} />
      <div>
        <h3 className="font-bold mb-2">Engineers are PMs too</h3>
        <p style={{ color: "var(--text-2)" }}>Owning a project means you do the outreach for it, you drive adoption for it, you know more about it than your mentor or your manager.</p>
      </div>
    </div>
  )
}

function AmdTakeawayFallingWords() {
  return (
    // takeaway-fall: hovering anywhere on this takeaway makes the words below fall (app/globals.css)
    <div className="takeaway-fall flex items-start gap-4 mb-8">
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
  )
}

// Names are what the Markdown uses, so renaming one means updating content/case-studies/amd.md too.
// Labels are what the case study editor shows in its "Custom" block picker.
export const amdBlocks: Record<string, { label: string; Component: ComponentType }> = {
  "amd-horizon": { label: "AMD: animated banner with the logo", Component: AmdHorizonBanner },
  "amd-nda-notice": { label: "AMD: NDA notice card", Component: AmdNdaNotice },
  "amd-apple-picking": { label: "AMD: apple picking photos, side by side", Component: AmdApplePicking },
  "amd-takeaway-tech-nerds": { label: "AMD takeaway: tech nerds, with the framed PC photo", Component: AmdTakeawayTechNerds },
  "amd-takeaway-context": { label: "AMD takeaway: context and inference engineering", Component: AmdTakeawayContext },
  "amd-takeaway-trust": { label: "AMD takeaway: gaining people's trust", Component: AmdTakeawayTrust },
  "amd-takeaway-scale-up": { label: "AMD takeaway: scoping small, then scaling up (type effect)", Component: AmdTakeawayScaleUp },
  "amd-takeaway-pms": { label: "AMD takeaway: engineers are PMs too", Component: AmdTakeawayPms },
  "amd-takeaway-falling-words": { label: "AMD takeaway: AI brain offloading (falling words)", Component: AmdTakeawayFallingWords },
}
