"use client"
// Inline formatting inside case study text: **bold**, *italic*, ***both***, `code` and [links](…).
// Its own file so it can be tested without the rest of the page (lib/case-study-inline.test.tsx).
import type { ReactNode } from "react"
import Link from "next/link"
import { TrackedExternalLink } from "@/components/tracked-external-link"
// The pattern lives in lib/markdown-format.ts, next to the editor's formatting shortcuts, so
// the page and the shortcuts always agree on what counts as bold, italic, code or a link.
import { INLINE } from "@/lib/markdown-format"

const isExternal = (href: string) => /^(https?:|mailto:)/.test(href)

/**
 * Text with **bold**, *italic*, `code` and [links](…), the only formatting the case study
 * format allows. Anything else (headings, images, HTML) stays plain text, so a paragraph
 * can't break the page's structure. A small reader written here rather than the react-markdown
 * library, which added 34 KB (compressed) to every case study page just for these four.
 */
export function Inline({ text, projectId, linkClass = "underline" }: { text: string; projectId: string; linkClass?: string }) {
  return <>{readInline(text, projectId, linkClass)}</>
}

/** Splits text into plain strings and formatted pieces. Bold, italic and link labels can hold more formatting, so they're read again inside. */
function readInline(text: string, projectId: string, linkClass: string): ReactNode[] {
  const out: ReactNode[] = []
  let last = 0
  for (const m of text.matchAll(INLINE)) {
    const at = m.index ?? 0
    if (at > last) out.push(text.slice(last, at))
    const [, boldItalic, bold, italic, code, label, href, escaped] = m
    if (boldItalic !== undefined) {
      out.push(<strong key={at} style={{ color: "var(--text)" }}><em>{readInline(boldItalic, projectId, linkClass)}</em></strong>)
    } else if (bold !== undefined) {
      out.push(<strong key={at} style={{ color: "var(--text)" }}>{readInline(bold, projectId, linkClass)}</strong>)
    } else if (italic !== undefined) {
      out.push(<em key={at}>{readInline(italic, projectId, linkClass)}</em>)
    } else if (code !== undefined) {
      out.push(<code key={at} className="text-sm px-1 py-0.5 rounded" style={{ background: "var(--surface)", color: "var(--text)" }}>{code}</code>)
    } else if (label !== undefined && href !== undefined) {
      const children = readInline(label, projectId, linkClass)
      out.push(
        isExternal(href) ? (
          <TrackedExternalLink key={at} projectId={projectId} linkLabel={label.replace(/[*`]/g, "")} location="case study body" href={href} target="_blank" rel="noopener noreferrer" className={linkClass} style={{ color: "var(--text)" }}>
            {children}
          </TrackedExternalLink>
        ) : (
          <Link key={at} href={href} className={linkClass} style={{ color: "var(--text)" }}>{children}</Link>
        ),
      )
    } else {
      out.push(escaped)
    }
    last = at + m[0].length
  }
  if (last < text.length) out.push(text.slice(last))
  return out
}
