import type { CSSProperties, ReactNode } from "react"

interface WindowFrameProps {
  children: ReactNode // the media inside the window: an image, a video, a ProjectImageCycler…
  contentAspect: number // the media's width ÷ height, e.g. 960 / 594, so it's never cropped
  title?: string // faint text in the middle of the title bar
}

/**
 * Shows media as an app window: a title bar with the three macOS "traffic
 * light" dots, rounded corners and a soft shadow, on a gradient.
 * It fills its parent, so give the parent a size (the homepage cards are a
 * 16:9 box). The window sits in the top-left corner with a gap and runs off
 * the right and bottom edges, keeping the media's shape. `title` is optional
 * (the homepage leaves it out: just the dots).
 *
 * Pure CSS ("Window frame" in app/globals.css): no images, so it adds nothing
 * to download. No hooks either, so it works in server and client components.
 */
export function WindowFrame({ children, contentAspect, title }: WindowFrameProps) {
  return (
    // The CSS reads the media's shape from this variable
    // 📖 Learn: CSS custom properties set from inline styles
    <div className="window-frame-backdrop" style={{ "--window-content-aspect": contentAspect } as CSSProperties}>
      <div className="window-frame">
        {/* Decoration only, so screen readers skip it */}
        <div className="window-frame-bar" aria-hidden="true">
          <span className="window-frame-dot window-frame-dot-close" />
          <span className="window-frame-dot window-frame-dot-minimize" />
          <span className="window-frame-dot window-frame-dot-zoom" />
          {title && <span className="window-frame-title">{title}</span>}
        </div>
        <div className="window-frame-content">{children}</div>
      </div>
    </div>
  )
}
