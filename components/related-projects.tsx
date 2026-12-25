"use client"
import { useMemo } from "react"
import { useRouter } from "next/navigation"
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

  // Detect video sources so we render <video> for .mov/.mp4 and <img> for stills.
  // 📖 Learn: HTMLVideoElement autoplay requires `muted` + `playsInline` on iOS Safari.
  const thumbSrc = next.image
  const isVideo = thumbSrc.endsWith(".mp4") || thumbSrc.endsWith(".mov")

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
          {isVideo ? (
            <video
              src={thumbSrc}
              muted
              autoPlay
              loop
              playsInline
              style={{ width: "100%", height: "100%", objectFit: "cover", display: "block" }}
            />
          ) : (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={thumbSrc}
              alt={next.title}
              style={{ width: "100%", height: "100%", objectFit: "cover", display: "block" }}
            />
          )}
        </span>
        <span className="hdr-light" aria-hidden="true" /> {/* brighter-than-white light on HDR screens (globals.css) */}
      </Button>
    </div>
  )
}
