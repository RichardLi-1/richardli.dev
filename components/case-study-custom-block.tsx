"use client"
// Draws one "::custom <name>" block on a case study page, downloading only the file its
// page's blocks live in. Importing CUSTOM_BLOCKS (components/case-study-custom-blocks.tsx)
// here instead would put every page's animations into every case study's download: about
// 60 KB of JavaScript extra per page, measured when the pages switched to Markdown.
//
// Which file: a block's name starts with its page's id ("amd-horizon" is in
// components/case-study-blocks/amd.tsx), so the part before the first dash picks it.
//
// next/dynamic splits each file into its own download, fetched only by pages that use it.
// It still renders on the server, so the block is in the page's HTML from the start and
// nothing jumps when the code arrives. The import() has to be written inside each dynamic()
// call like this for Next to know which file to fetch early.
// 📖 Learn: next/dynamic, code splitting
import dynamic from "next/dynamic"
import type { ComponentType } from "react"

type Blocks = Record<string, { label: string; Component: ComponentType }>

/** Turns a file's list of blocks into one component that draws the block with the given name. */
function pickFrom(blocks: Blocks) {
  return function Block({ name }: { name: string }) {
    const found = blocks[name]
    return found ? <found.Component /> : <Missing name={name} />
  }
}

const FILES: Record<string, ComponentType<{ name: string }>> = {
  amd: dynamic(() => import("@/components/case-study-blocks/amd").then((m) => pickFrom(m.amdBlocks))),
  boink: dynamic(() => import("@/components/case-study-blocks/boink").then((m) => pickFrom(m.boinkBlocks))),
  safuture: dynamic(() => import("@/components/case-study-blocks/safuture").then((m) => pickFrom(m.safutureBlocks))),
  transitplanner: dynamic(() => import("@/components/case-study-blocks/transitplanner").then((m) => pickFrom(m.transitplannerBlocks))),
}

export function CustomBlock({ name }: { name: string }) {
  const File = FILES[name.split("-")[0]]
  return File ? <File name={name} /> : <Missing name={name} />
}

/** A typo or a removed block: nothing for visitors, but a note while developing. */
function Missing({ name }: { name: string }) {
  // 📖 Learn: process.env.NODE_ENV ("development" in npm run dev/edit, "production" in builds)
  if (process.env.NODE_ENV === "production") return null
  return (
    <div className="my-4 border border-dashed p-4 text-sm" style={{ borderColor: "var(--text-4)", color: "var(--text-3)" }}>
      {name ? <>No custom block called &ldquo;{name}&rdquo; (see components/case-study-custom-blocks.tsx)</> : "Pick a custom block"}
    </div>
  )
}
