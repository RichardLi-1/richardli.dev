"use client"
// Hand-coded pieces a case study can place with "::custom <name>" (see lib/case-study-markdown.ts):
// animations and one-off layouts that plain text and images can't describe, like the AMD
// page's falling words. The case study editor lists these names in its "Custom" block.
//
// To add one: write the component (in its own file, or here if it's small), then add it below.
// The name is what goes in the Markdown, so keep it lowercase with dashes.
import type { ComponentType } from "react"
import { transitplannerBlocks } from "@/components/case-study-blocks/transitplanner"
import { safutureBlocks } from "@/components/case-study-blocks/safuture"

export const CUSTOM_BLOCKS: Record<string, { label: string; Component: ComponentType }> = {
  // "amd-falling-words": { label: "AMD: falling words takeaway", Component: AmdFallingWords },
  ...transitplannerBlocks,
  ...safutureBlocks,
}
