"use client"
import { useState, useEffect } from "react"
import { createPortal } from "react-dom"
import { X } from "lucide-react"
// Glisse liquid-glass components (experimental, see components/animated-header.tsx)
import { Button, Glass, SearchField } from "glisse"
import { StaggeredContent } from "@/components/staggered-content"

export interface ContentfulPhoto {
  id: string
  url: string
  title: string
  description: string
  featured?: boolean
  agency?: string
  station?: string
  vehicle?: string
  fStop?: string
  exposureTime?: string
  focal?: string
  camera?: string
}

const SKELETON_COLORS = [
  "#c8d4c8", // sage green
  "#b0c4d8", // steel blue
  "#d4c8b0", // warm sand
  "#c4b8d0", // soft lavender
  "#b8d4c0", // mint
  "#d0c4b8", // warm beige
]

export function FanningGallery({ photos }: { photos: ContentfulPhoto[] }) {
  const [selected, setSelected] = useState<ContentfulPhoto | null>(null)
  const [search, setSearch] = useState("")
  const [loadedIds, setLoadedIds] = useState<Set<string>>(new Set())
  const [featuredLoaded, setFeaturedLoaded] = useState(false)
  const [mounted, setMounted] = useState(false)
  const [isMobile, setIsMobile] = useState(false)
  useEffect(() => setMounted(true), [])
  useEffect(() => {
    const check = () => setIsMobile(window.innerWidth < 768)
    check()
    window.addEventListener("resize", check)
    return () => window.removeEventListener("resize", check)
  }, [])
  useEffect(() => {
    const handleKey = (e: KeyboardEvent) => { if (e.key === "Escape") setSelected(null) }
    document.addEventListener("keydown", handleKey)
    return () => document.removeEventListener("keydown", handleKey)
  }, [])

  // Use the explicitly featured photo, fallback to first
  const featured = photos.find((p) => p.featured) ?? photos[0] ?? null
  const gridPhotos = photos.filter((p) => p !== featured)

  const filtered = gridPhotos.filter(
    (p) =>
      search === "" ||
      p.title.toLowerCase().includes(search.toLowerCase()) ||
      p.description.toLowerCase().includes(search.toLowerCase()),
  )

  return (
    <main className="main max-w-[815px] mx-auto">
      {/* No visible title: the page opens straight onto the photos. The heading
          stays for screen readers and search engines, which use a page's h1 to
          know what it's about. sr-only hides it visually without removing it.
          📖 Learn: visually hidden text (Tailwind sr-only) */}
      <h1 className="sr-only">Transit Fanning</h1>

      {/* ── Featured card ── */}
      {featured && (
        <StaggeredContent delay={0}>
          <div className="featured-card" onClick={() => setSelected(featured)} style={{ cursor: "pointer" }}>
            <div className="featured-image-wrap" style={{ position: "relative", minHeight: featuredLoaded ? undefined : 240 }}>
              <div className="featured-image-placeholder" style={{ position: "absolute", inset: 0, opacity: featuredLoaded ? 0 : 1, transition: "opacity 0.4s ease", pointerEvents: "none" }} />
              <img
                ref={(el) => { if (el?.complete && !featuredLoaded) setFeaturedLoaded(true) }}
                src={`${featured.url}?w=1400`}
                alt={featured.title}
                onLoad={() => setFeaturedLoaded(true)}
                onError={() => setFeaturedLoaded(true)}
                style={{
                  width: "100%",
                  height: "100%",
                  objectFit: "cover",
                  display: "block",
                  opacity: featuredLoaded ? 1 : 0,
                  transition: "opacity 0.4s ease",
                }}
              />
            </div>
            <div className="featured-caption-row">
              <div className="featured-caption-left">
                <p className="featured-title">{featured.title}</p>
                <p className="featured-by">@_transitfanner</p>
              </div>
              <div className="featured-meta-grid">
                {(featured.agency || featured.station || featured.vehicle) && (
                  <div className="meta-col">
                    {featured.agency    && <span>{featured.agency}</span>}
                    {featured.station   && <span>{featured.station}</span>}
                    {featured.vehicle   && <span>{featured.vehicle}</span>}
                  </div>
                )}
                {(featured.camera || featured.focal || featured.fStop || featured.exposureTime) && (
                  <div className="meta-col">
                    {featured.camera       && <span>{featured.camera}</span>}
                    {featured.focal        && <span>{featured.focal}</span>}
                    {featured.fStop        && <span>f/{featured.fStop}</span>}
                    {featured.exposureTime && <span>{featured.exposureTime}s</span>}
                  </div>
                )}
              </div>
            </div>
          </div>
        </StaggeredContent>
      )}

      {/* ── Search toolbar ── */}
      <StaggeredContent delay={100}>
        <div className="toolbar">
          {/* A Glisse <SearchField>: glass capsule with its own magnifier icon and a
              clear (×) button, so the hand-drawn icon and .search-input aren't needed.
              onValueChange hands over the new text directly (not an event). */}
          <SearchField
            value={search}
            onValueChange={setSearch}
            placeholder="Search photos…"
            aria-label="Search photos"
          />
        </div>
      </StaggeredContent>

      {/* ── Photo grid ── */}
      <StaggeredContent delay={200}>
        <div className="fanning-grid">
          {filtered.length === 0 ? (
            <p style={{ color: "var(--text-3)", fontSize: 14 }}>
              {gridPhotos.length === 0 ? "No photos yet." : "No photos match your search."}
            </p>
          ) : (
            filtered.map((photo, i) => (
              <div key={photo.id} className="photo-item" onClick={() => setSelected(photo)}>
                <div
                  className="photo-thumb"
                  style={{
                    ...(loadedIds.has(photo.id)
                      ? { backgroundImage: "none", animation: "none" }
                      : { backgroundColor: SKELETON_COLORS[i % SKELETON_COLORS.length], minHeight: "120px" }),
                  }}
                >
                  <img
                    src={`${photo.url}?w=800`}
                    alt={photo.title}
                    ref={(el) => { if (el?.complete && !loadedIds.has(photo.id)) setLoadedIds(s => new Set(s).add(photo.id)) }}
                    onLoad={() => setLoadedIds(s => new Set(s).add(photo.id))}
                    onError={() => setLoadedIds(s => new Set(s).add(photo.id))}
                    style={{
                      display: "block",
                      width: "100%",
                      height: "auto",
                      opacity: loadedIds.has(photo.id) ? 1 : 0,
                      transition: "opacity 0.3s ease",
                    }}
                  />
                </div>
                {photo.title && <p className="photo-attr">{photo.title}</p>}
              </div>
            ))
          )}
        </div>
      </StaggeredContent>

      {/* ── Modal ── */}
      {selected && mounted && createPortal(
        <div
          onClick={() => setSelected(null)}
          style={{
            position: "fixed",
            inset: 0,
            zIndex: 100,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            // 45%, not darker: the photo card below is glass, and glass only shows
            // when there's something behind it to see through
            background: "rgba(0,0,0,0.45)",
            backdropFilter: "blur(10px)",
            WebkitBackdropFilter: "blur(10px)",
          }}
        >
          {/* The photo card: Glisse regular glass, like the chat sheet, so the info
              panel under the photo is frosted glass over the gallery instead of a
              solid card. spec-surface adds the corner highlights and, in dark mode,
              the darker glass that keeps the text readable (globals.css). */}
          <Glass
            variant="regular"
            className="spec-surface"
            onClick={(e) => e.stopPropagation()}
            style={{
              borderRadius: 28,
              width: isMobile ? "92vw" : "fit-content",
              maxWidth: isMobile ? "92vw" : "70vw",
              // Never taller than the window: on short screens (a laptop with a panel open)
              // the 70vh photo + details don't fit, and a centred modal would be cut off at
              // both ends. Instead it stays fully on screen and the details scroll.
              // dvh = the height actually visible on phones, as their browser bars come and go.
              // 📖 Learn: CSS dynamic viewport units (dvh)
              maxHeight: "calc(100dvh - 32px)",
              overflowX: "hidden",
              overflowY: "auto",
              boxShadow: "0 24px 80px rgba(0,0,0,0.45)",
            }}
          >
            <img
              src={`${selected.url}?w=1400`}
              alt={selected.title}
              style={{
                display: "block",
                margin: "0 auto", // centred if the photo is narrower than the fixed-width mobile modal
                maxHeight: "70vh",
                maxWidth: "100%",
                width: "auto",
                height: "auto",
              }}
            />
            {/* width 0 + minWidth 100%: the details don't count toward the modal's fit-content
                width, so the photo alone sets it, then they stretch to fill that width. Without
                this, a tall photo is narrower than the details grid and leaves a strip beside it.
                📖 Learn: CSS intrinsic sizing (fit-content, min-content) */}
            <div style={{ padding: "20px 24px 24px", width: 0, minWidth: "100%", boxSizing: "border-box" }}>
              {/* Title row + close button */}
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", marginBottom: 16 }}>
                <div>
                  <p style={{ fontFamily: "var(--font-ui)", fontSize: 17, color: "var(--text)", marginBottom: 4, letterSpacing: "0.01em" }}>
                    {selected.title}
                  </p>
                  <p style={{ fontSize: 12, color: "var(--text-3)", letterSpacing: "0.04em", textTransform: "uppercase" }}>
                    @_transitfanner
                  </p>
                </div>
                {/* A Glisse glass close button */}
                <Button
                  icon={<X style={{ width: 16, height: 16 }} />}
                  onClick={() => setSelected(null)}
                  aria-label="Close photo"
                  style={{ flexShrink: 0 }}
                />
              </div>

              {/* 2-column metadata grid */}
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "8px 24px" }}>
                {[
                  selected.agency        ? ["Agency",        selected.agency]                  : null,
                  selected.camera        ? ["Camera",        selected.camera]                  : null,
                  selected.station       ? ["Station",       selected.station]                 : null,
                  selected.focal         ? ["Focal Length",  selected.focal]                   : null,
                  selected.vehicle       ? ["Vehicle",       selected.vehicle]                 : null,
                  selected.fStop         ? ["Aperture",      `f/${selected.fStop}`]            : null,
                  selected.exposureTime  ? ["Exposure",      `${selected.exposureTime}s`]      : null,
                ].filter(Boolean).map(([label, value]) => (
                  <div key={label as string}>
                    <p style={{ fontSize: 10, letterSpacing: "0.07em", textTransform: "uppercase", color: "var(--text-4)", marginBottom: 2 }}>
                      {label}
                    </p>
                    <p style={{ fontSize: 13, color: "var(--text-2)", letterSpacing: "0.02em" }}>
                      {value}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          </Glass>
        </div>,
        document.body
      )}
    </main>
  )
}
