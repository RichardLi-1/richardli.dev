"use client"
// Hand-coded pieces a case study can place with "::custom <name>" (see lib/case-study-markdown.ts):
// animations and one-off layouts that plain text and images can't describe, like the AMD
// page's falling words. The case study editor lists these names in its "Custom" block.
//
// To add one: write the component in components/case-study-blocks/<page>.tsx, export it in
// that file's list, and spread the list in below. A new file also needs a line in FILES in
// components/case-study-custom-block.tsx, which loads a page's blocks only on that page. The name is what goes in the Markdown, so
// keep it lowercase with dashes, starting with the page's id.
import type { ComponentType } from "react"
import { amdBlocks } from "@/components/case-study-blocks/amd"
import { boinkBlocks } from "@/components/case-study-blocks/boink"
import { safutureBlocks } from "@/components/case-study-blocks/safuture"
import { transitplannerBlocks } from "@/components/case-study-blocks/transitplanner"

export const CUSTOM_BLOCKS: Record<string, { label: string; Component: ComponentType }> = {
  ...amdBlocks,
  ...boinkBlocks,
  ...safutureBlocks,
  ...transitplannerBlocks,
}
