import { getImageProps } from "next/image"

// Raster formats the image optimizer can shrink. SVGs are already small and
// sharp at any size, and GIFs may be animated, so those are left alone.
const OPTIMIZABLE = /\.(png|jpe?g|webp)$/i

// The case study pages' text column (max-w-3xl in Tailwind = 768px)
const COLUMN_WIDTH = 768

// Quality for the optimized copies. Higher than Next's default 75 because many
// of these images are screenshots with small text. Must also be listed in
// images.qualities in next.config.mjs.
export const OPTIMIZED_QUALITY = 85

/**
 * The src / srcSet / sizes for a plain <img> that downloads a resized WebP copy
 * from Next's image optimizer instead of the original file. Many case study
 * images are 2000px+ PNGs (up to 3.8 MB) shown in a 768px column; through the
 * optimizer the browser gets one about as wide as it needs, as WebP.
 *
 * Why not just use <Image> from next/image: these pages style their images with
 * classes on a plain <img> (w-full, rounded-lg, object-cover…), and <Image>
 * changes the markup. getImageProps gives the same optimized URLs to put on an
 * ordinary <img>, so nothing about how it lays out changes.
 *
 * `sizes` tells the browser how wide the image will be shown, so it can pick a
 * file from srcSet before layout. With srcSet, the browser also treats the
 * `sizes` width as the image's natural width, so it must not be wider than the
 * image used to appear: by default it's the full screen on phones, and on wider
 * screens the column's width or the image's own width, whichever is smaller.
 * Pages that know better can pass their own (e.g. "32px" for a small logo).
 * 📖 Learn: responsive images (srcset and sizes), next/image getImageProps
 *
 * Returns null for anything it can't optimize (remote URLs, SVGs, GIFs, or an
 * image whose size isn't known), so callers keep their original src.
 */
export function optimizedImageProps(
  src: string,
  size: { w: number; h: number } | undefined,
  sizes?: string,
): { src: string; srcSet?: string; sizes?: string } | null {
  if (!size || !src.startsWith("/images/") || !OPTIMIZABLE.test(src)) return null

  const shownWidth = Math.min(size.w, COLUMN_WIDTH)
  const { props } = getImageProps({
    src,
    alt: "", // required by the type; only the URLs are used
    width: size.w,
    height: size.h,
    quality: OPTIMIZED_QUALITY,
    sizes: sizes ?? `(max-width: ${shownWidth}px) 100vw, ${shownWidth}px`,
  })
  return { src: props.src, srcSet: props.srcSet, sizes: props.sizes }
}
