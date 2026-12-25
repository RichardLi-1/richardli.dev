"use client"
import { useMemo } from "react"
import { useRouter } from "next/navigation"
import Image from "next/image"
import { mainProjects } from "@/components/mainProjects"
// Glisse liquid-glass button (experimental, see components/animated-header.tsx)
import { Button } from "glisse"

export function RelatedProjects({ currentId }: { currentId: string }) {
  const router = useRouter()

  const next = useMemo(() => {
    // Visible projects, in the order they're declared in mainProjects.ts.
    // Sequential walk: find the current project's position, return the next one,
    // wrapping back to index 0 after the last project.
    // 📖 Learn: the `%` (modulo) operator gives the remainder — pairing it with
    // `length` is the standard JS idiom for wrap-around indexing.
    // externalOnly projects (e.g. cbtc) have no on-site /[id] case study page —
    // they live at externalLink — so exclude them or this button would 404.
    const visible = mainProjects.filter(p => !(p as any).hidden && !(p as any).externalOnly)
    const currentIdx = visible.findIndex(p => p.id === currentId)
    // If currentId isn't in the visible list (e.g. it's hidden), fall back to the
    // first project so the button never disappears unexpectedly.
    if (currentIdx === -1) return visible[0]
    return visible[(currentIdx + 1) % visible.length]
  }, [currentId])

  if (!next) return null

  // The thumbnail is only 48px, so it's always a still: the project's small `thumb` if it has
  // one, else its main image. Never a video: the old version autoplayed the project's whole
  // video here, 19 MB for Transit Planner, just to fill this little square.
  // A project whose image is a video must have a `thumb`; without one we show the empty grey
  // square rather than download the video.
  const thumb = (next as { thumb?: string }).thumb
  const isVideoFile = /\.(mov|mp4|webm)$/i.test(next.image)
  const thumbSrc = thumb ?? (isVideoFile ? null : next.image)

  return (
    <div style={{ marginTop: 48 }}>
      {/* A Glisse glass button (background, hover and cursor come from Glisse).
          The style only reshapes it from Glisse's 40px capsule into this 60px pill.
          No cornerShape: squircle here: Glisse bends light along plain rounded
          corners, so a squircle outline wouldn't match its refraction edge. */}
      <Button
        onClick={() => router.push(`/${next.id}`)}
        aria-label={`Go to ${next.title}`}
        style={{
          gap: 12,
          padding: 6,
          borderRadius: 16,
          height: 60,
        }}
      >
        {/* Arrow circle. On HDR screens (light mode) its grey turns to light too, so the
            whole button glows: .hdr-disc in globals.css swaps --disc-bg for the light. */}
        <span className="hdr-disc" style={{
          width: 32,
          height: 32,
          borderRadius: "50%",
          background: "var(--disc-bg, var(--surface-hover))",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          flexShrink: 0,
        }}>
          <svg width="14" height="14" viewBox="0 0 14 14" fill="none">
            <path d="M2 7h10M8 3l4 4-4 4" stroke="var(--text-3)" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </span>

        {/* Label */}
        <span style={{
          fontFamily: "var(--font-ui)",
          fontSize: 13,
          color: "var(--text-3)",
          letterSpacing: "0.02em",
          paddingRight: 4,
        }}>
          next case study
        </span>

        {/* Thumbnail nested on the right inside the same pill */}
        <span
          style={{
            width: 48,
            height: 48,
            // Concentric with the pill: inner radius = outer radius (16) − padding (6),
            // so the gap between the two curves is even all the way round the corner
            borderRadius: 10,
            cornerShape: "squircle",
            overflow: "hidden",
            background: "var(--surface-hover)",
            flexShrink: 0,
            display: "block",
          } as React.CSSProperties}
        >
          {thumbSrc && (
            // next/image at 48x48: Vercel sends a copy resized to this size (and twice that for
            // Retina screens) instead of the original file, which for some projects is a
            // multi-MB screenshot. loading="lazy": only once the button is near the screen.
            // 📖 Learn: next/image, srcset and lazy loading
            <Image
              src={thumbSrc}
              alt={next.title}
              width={48}
              height={48}
              loading="lazy"
              style={{ width: "100%", height: "100%", objectFit: "cover", display: "block" }}
            />
          )}
        </span>
        <span className="hdr-light" aria-hidden="true" /> {/* brighter-than-white light on HDR screens (globals.css) */}
      </Button>
    </div>
  )
}
