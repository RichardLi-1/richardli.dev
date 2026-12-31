"use client"
// The case study editor (only under `npm run edit`; the pages are app/edit/*.local.tsx).
//
// You edit the page itself: it's drawn by the same layout visitors see
// (components/case-study-view.tsx), which calls the hooks below to make each piece
// editable. Click text to edit it; hover a block for its controls; the floating bar at the
// bottom has save status, undo, settings, the Markdown view, Save draft and Push to git.
//
// Drafts and publishing: every change autosaves to a draft (content/case-studies/.drafts/,
// ignored by git). "Save draft" writes the real file (content/case-studies/<id>.md) on this
// Mac, and "Push to git" sends it to GitHub's main, which Vercel deploys: three steps, so
// nothing reaches the live site by accident.
//
// The whole case study lives in one piece of React state. Every edit makes a new copy with
// the change (never changing the old one in place), which is what lets React notice and
// redraw, and what makes undo a matter of keeping the old copies.
// 📖 Learn: immutable updates in React state
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from "react"
import { useRouter } from "next/navigation"
import { ArrowDown, ArrowUp, BookmarkPlus, Code, Copy, Film, GripVertical, Heading2, ImagePlus, List, ListOrdered, MonitorPlay, MoreHorizontal, Pilcrow, Plus, Puzzle, Quote, StickyNote, Trash2, Upload, X, type LucideIcon } from "lucide-react"
// Renamed on import: the editor also uses the browser's own `new Image()` to measure pictures
import { Image as ImageIcon } from "lucide-react"
import { CaseStudyView, type EditHooks, type Path } from "@/components/case-study-view"
import { CUSTOM_BLOCKS } from "@/components/case-study-custom-blocks"
import { emptyBlock, isVideoFile, newId, slugify, type Block, type BlockType, type CaseStudy, type Detail, type Img, type Section, type Video } from "@/lib/case-study"
import { toMarkdown } from "@/lib/case-study-markdown"
import { changedPart, pasteLink, shownPositionToSource, toggleFormat, toggleLink, type Format, type FormatResult } from "@/lib/markdown-format"

// ── Small shared pieces ──────────────────────────────────────────────────────

const field = "w-full rounded-md border px-2.5 py-1.5 text-sm bg-[var(--bg)] text-[var(--text)] border-[var(--border-2)] focus:outline-none focus:border-[var(--text-4)]"
const chip = "inline-flex items-center gap-1 rounded-md border px-2 py-1 text-xs bg-[var(--bg)] text-[var(--text-2)] border-[var(--border-2)] hover:text-[var(--text)] shadow-sm disabled:opacity-40"
const iconButton = "inline-flex items-center justify-center rounded p-1 text-[var(--text-3)] hover:text-[var(--text)] hover:bg-[var(--surface-hover)] disabled:opacity-30 disabled:pointer-events-none"
const danger = { color: "hsl(var(--destructive))" } // the site's shadcn red, stored as an HSL triple

// Hover controls: hidden until their block, section, picture or detail is hovered.
// - `invisible` (visibility: hidden) makes hidden buttons unclickable too, so they never sit
//   on top of the text beside them and steal its clicks.
// - Showing is instant, but hiding waits 300ms (delay-300). That grace period lets you move
//   from the text over to its buttons without them vanishing under the pointer on the way.
//   It works because a `visibility` transition keeps the element visible until it ends.
// Tailwind only builds class names it can find written out in full, hence one string per group.
// 📖 Learn: transitioning `visibility`, Tailwind named groups (group/block, group-hover/block:)
const reveal = "invisible opacity-0 transition-[opacity,visibility] duration-150 delay-300 focus-within:visible focus-within:opacity-100 focus-within:delay-0"
const showOnBlockHover = `${reveal} group-hover/block:visible group-hover/block:opacity-100 group-hover/block:delay-0`
const showOnSectionHover = `${reveal} group-hover/section:visible group-hover/section:opacity-100 group-hover/section:delay-0`
const showOnMediaHover = `${reveal} group-hover/media:visible group-hover/media:opacity-100 group-hover/media:delay-0`
const showOnDetailHover = `${reveal} group-hover/detail:visible group-hover/detail:opacity-100 group-hover/detail:delay-0`
const showOnGapHover = `${reveal} group-hover/gap:visible group-hover/gap:opacity-100 group-hover/gap:delay-0`

/** Reads the value at a path, e.g. ["sections", 2, "title"]. */
function getAt(value: unknown, path: Path): unknown {
  return path.reduce<unknown>((v, key) => (v as Record<string | number, unknown> | undefined)?.[key], value)
}

/** A copy of `value` with the thing at `path` replaced, and everything else shared. */
function setAt<T>(value: T, path: Path, next: unknown): T {
  if (!path.length) return next as T
  const [key, ...rest] = path
  const copy = (Array.isArray(value) ? [...value] : { ...(value as object) }) as Record<string | number, unknown>
  copy[key] = setAt(copy[key], rest, next)
  return copy as T
}

/**
 * A section added in the editor starts with a stand-in anchor (#new-section). When you finish
 * typing its title, the anchor becomes the title's, so "Results" gives /page#results. It
 * happens once, at the end (not per keystroke, when "R" alone would already have taken it).
 * Sections with a real anchor keep it when renamed: links elsewhere may point at it
 * (change those in Settings).
 */
function anchorFromTitle(study: CaseStudy, path: Path): CaseStudy {
  const [where, index, field] = path
  if (where !== "sections" || field !== "title" || typeof index !== "number") return study
  const section = study.sections[index]
  if (!/^new-section(-\d+)?$/.test(section.id)) return study
  const base = slugify(section.title)
  if (!base || base.startsWith("new-section")) return study
  let id = base
  for (let n = 2; study.sections.some((s, i) => i !== index && s.id === id); n++) id = `${base}-${n}`
  return { ...study, sections: study.sections.map((s, i) => (i === index ? { ...s, id } : s)) }
}

/** Moves one item of a list to a new place. `to` is a position counted before the move. */
function reorder<T>(list: T[], from: number, to: number): T[] {
  const copy = [...list]
  const [item] = copy.splice(from, 1)
  copy.splice(to > from ? to - 1 : to, 0, item)
  return copy
}

/** Measures an image in the browser, so a new one has its size straight away. */
function measure(src: string): Promise<{ width: number; height: number }> {
  return new Promise((resolve) => {
    const img = new Image()
    img.onload = () => resolve({ width: img.naturalWidth, height: img.naturalHeight })
    img.onerror = () => resolve({ width: 0, height: 0 })
    img.src = src
  })
}

/**
 * Which lines changed between two versions of a file, for the publish review. The classic
 * "longest common subsequence" method: find the most lines both versions share in order;
 * everything else was removed or added. 📖 Learn: LCS diff
 */
export function diffLines(before: string, after: string): { kind: " " | "-" | "+"; line: string }[] {
  const a = before ? before.split("\n") : []
  const b = after.split("\n")
  // common[i][j] = how many lines a[i..] and b[j..] share, in order
  const common = Array.from({ length: a.length + 1 }, () => new Array<number>(b.length + 1).fill(0))
  for (let i = a.length - 1; i >= 0; i--) {
    for (let j = b.length - 1; j >= 0; j--) {
      common[i][j] = a[i] === b[j] ? common[i + 1][j + 1] + 1 : Math.max(common[i + 1][j], common[i][j + 1])
    }
  }
  const out: { kind: " " | "-" | "+"; line: string }[] = []
  let i = 0
  let j = 0
  while (i < a.length || j < b.length) {
    if (i < a.length && j < b.length && a[i] === b[j]) {
      out.push({ kind: " ", line: a[i] })
      i++
      j++
    } else if (j < b.length && (i === a.length || common[i][j + 1] >= common[i + 1][j])) {
      out.push({ kind: "+", line: b[j++] })
    } else {
      out.push({ kind: "-", line: a[i++] })
    }
  }
  return out
}

/** Calls the editor's server. Returns its JSON, or { error } with a readable reason. */
async function api(body: unknown): Promise<Record<string, unknown> & { error?: string }> {
  const response = await fetch("/api/edit", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }).catch(() => null)
  if (!response) return { error: "Couldn't reach the editor's server. Is `npm run edit` still running?" }
  const data = await response.json().catch(() => ({}))
  return response.ok ? data : { error: data.error ?? `Failed (${response.status})` }
}

// ── Formatting shortcuts ─────────────────────────────────────────────────────
// ⌘B bold, ⌘I italic, ⌘E code, ⌘K link, and pasting an address over selected text, in the
// text boxes whose text the page draws with formatting (paragraphs, lists, the quieter lines,
// details). The text logic (which markers to add or take away) is in lib/markdown-format.ts.

/** True on a Mac, where the shortcuts use ⌘. Elsewhere they use Ctrl. */
const onMac = () => typeof navigator !== "undefined" && /Mac|iPhone|iPad/.test(navigator.userAgent)

const SHORTCUT_KEYS: Record<string, Format | "link"> = { b: "bold", i: "italic", e: "code", k: "link" }

/** The formatting a key press asks for, or null for any other key. */
function shortcutFor(e: React.KeyboardEvent): Format | "link" | null {
  // On a Mac only ⌘ counts: Ctrl+B, Ctrl+E and Ctrl+K already move the cursor back, to the end
  // of the line, and delete to the end of it, in every Mac text box.
  const modifier = onMac() ? e.metaKey && !e.ctrlKey : e.ctrlKey && !e.metaKey
  // isComposing: the key is part of typing an accented letter or Chinese/Japanese characters
  // 📖 Learn: KeyboardEvent.isComposing (IME composition)
  if (!modifier || e.shiftKey || e.altKey || e.nativeEvent.isComposing) return null
  return SHORTCUT_KEYS[e.key.toLowerCase()] ?? null
}

/**
 * Puts a formatting change into the text box the way typing would: through the box's own input
 * event, so it reaches the box's onChange like a keystroke, and the editor saves it as an undo
 * step like any other edit (a step of its own, as it changes more than one character). Only the
 * part that changed is replaced (changedPart).
 * 📖 Learn: document.execCommand("insertText"), the input event
 */
function applyToBox(box: HTMLTextAreaElement, result: FormatResult, setText: (text: string) => void) {
  if (result.text !== box.value) {
    const { from, to, insert } = changedPart(box.value, result.text)
    box.setSelectionRange(from, to)
    // execCommand is marked deprecated, but it's still the only way for code to edit a text box
    // as typing does: it fires the usual input event, which React passes on to the box's
    // onChange like any keystroke.
    const done = insert ? document.execCommand("insertText", false, insert) : document.execCommand("delete")
    if (!done || box.value !== result.text) {
      // The browser wouldn't: set the text directly instead, and select once React has drawn it
      setText(result.text)
      requestAnimationFrame(() => box.setSelectionRange(result.start, result.end))
      return
    }
  }
  box.setSelectionRange(result.start, result.end)
}

/**
 * onKeyDown and onPaste for a text box with formatting. `setText` is only used if the browser
 * won't make the change itself (see applyToBox). onKeyDown returns true if it used the key.
 */
function formattingHandlers(setText: (text: string) => void) {
  return {
    onKeyDown: (e: React.KeyboardEvent<HTMLTextAreaElement>): boolean => {
      const shortcut = shortcutFor(e)
      if (!shortcut) return false
      // Claimed even when there's nothing to do (only spaces selected, bold inside code), so
      // the browser's own ⌘B/⌘I/⌘E/⌘K (Firefox's bookmarks, Safari's "use selection for
      // find") never go off while typing here
      e.preventDefault()
      const box = e.currentTarget
      const { value, selectionStart: start, selectionEnd: end } = box
      const result = shortcut === "link" ? toggleLink(value, start, end) : toggleFormat(value, start, end, shortcut)
      if (result) applyToBox(box, result, setText)
      return true
    },
    onPaste: (e: React.ClipboardEvent<HTMLTextAreaElement>) => {
      const box = e.currentTarget
      const result = pasteLink(box.value, box.selectionStart, box.selectionEnd, e.clipboardData.getData("text/plain"))
      if (!result) return // not an address over selected text: an ordinary paste
      e.preventDefault()
      applyToBox(box, result, setText)
    },
  }
}

/** The shortcuts, listed under a text box that has them while it's being edited */
function FormattingHint() {
  const key = onMac() ? "⌘" : "Ctrl+"
  return (
    <span
      className="pointer-events-none absolute right-0 top-full z-[70] mt-1 whitespace-nowrap rounded px-1.5 py-0.5 text-[11px]"
      style={{ background: "var(--surface)", color: "var(--text-3)", fontFamily: "var(--font-ui)", letterSpacing: "normal", lineHeight: 1.4 }}
    >
      {key}B bold · {key}I italic · {key}E code · {key}K link
    </span>
  )
}

// ── Where a click lands in the written text ──────────────────────────────────
// Clicking shown text opens a box with the text as written (with its ** and [links](…)). These
// find the spot you clicked, or the words you dragged over, in that written text, so the box
// opens with the cursor or the selection right there.

/** The browser's text position under a point on screen: a node, and how far into it. */
function caretAt(x: number, y: number): { node: Node; offset: number } | null {
  // caretPositionFromPoint is the standard one (Firefox, Chrome); Safari only has caretRangeFromPoint
  // 📖 Learn: document.caretPositionFromPoint, document.caretRangeFromPoint
  const doc = document as Document & { caretRangeFromPoint?: (x: number, y: number) => Range | null }
  if (typeof doc.caretPositionFromPoint === "function") {
    const at = doc.caretPositionFromPoint(x, y)
    return at ? { node: at.offsetNode, offset: at.offset } : null
  }
  const range = doc.caretRangeFromPoint?.(x, y)
  return range ? { node: range.startContainer, offset: range.startOffset } : null
}

/** How many characters of `root`'s shown text come before a position in it. 📖 Learn: Range.toString */
function shownBefore(root: Node, node: Node, offset: number): number {
  const range = document.createRange()
  range.setStart(root, 0)
  range.setEnd(node, offset)
  return range.toString().length
}

/**
 * Where a click (at x, y) or a drag over `display` (the shown text) lands in `value` (the text
 * as written): [start, end], the same for a click. `formatted`: the shown text hides markers
 * (see shownPositionToSource). `lines`: a list, each <li> one line of `value`. Null if it can't
 * tell (then the box opens with the cursor at the end).
 */
function clickedPlace(display: HTMLElement, value: string, x: number, y: number, formatted: boolean, lines: boolean): [number, number] | null {
  // A drag leaves a selection behind; a click doesn't (or leaves an empty one)
  const selection = window.getSelection()
  let ends: { node: Node; offset: number; side: "start" | "end" }[]
  if (selection && !selection.isCollapsed && selection.rangeCount && display.contains(selection.anchorNode) && display.contains(selection.focusNode)) {
    const range = selection.getRangeAt(0)
    ends = [
      { node: range.startContainer, offset: range.startOffset, side: "start" },
      { node: range.endContainer, offset: range.endOffset, side: "end" },
    ]
  } else {
    const caret = caretAt(x, y)
    if (!caret || !display.contains(caret.node)) return null
    ends = [{ ...caret, side: "end" }, { ...caret, side: "end" }] // a cursor sits with the character before it
  }
  const toWritten = (text: string, shown: number, side: "start" | "end") =>
    formatted ? shownPositionToSource(text, shown, side) : Math.min(shown, text.length)
  const place = (end: (typeof ends)[number]): number | null => {
    if (!lines) return toWritten(value, shownBefore(display, end.node, end.offset), end.side)
    // A list: which item, then where in that item's line
    const element = end.node instanceof Element ? end.node : end.node.parentElement
    const item = element?.closest("li")
    const items = Array.from(display.querySelectorAll("li"))
    const lineList = value.split("\n")
    const k = item ? items.indexOf(item) : -1
    if (k < 0 || k >= lineList.length) return null
    const lineStart = lineList.slice(0, k).reduce((sum, line) => sum + line.length + 1, 0) // + 1 for each "\n"
    return lineStart + toWritten(lineList[k], shownBefore(item!, end.node, end.offset), end.side)
  }
  const start = place(ends[0])
  const end = place(ends[1])
  return start === null || end === null ? null : [start, Math.max(start, end)]
}

/**
 * A paragraph's text split at its blank lines: the parts, and which part the cursor (at `cursor`
 * in the whole text) is in and how far into it. Spaces at the end of each part are dropped.
 */
function splitAtBlankLines(text: string, cursor: number): { parts: string[]; cursorPart: number; cursorAt: number } {
  const parts: string[] = []
  const starts: number[] = []
  let from = 0
  // A blank line: a line break, maybe spaces, another line break, then any more blank lines
  for (const m of text.matchAll(/\n[^\S\n]*\n\s*/g)) {
    parts.push(text.slice(from, m.index).replace(/\s+$/, ""))
    starts.push(from)
    from = (m.index ?? 0) + m[0].length
  }
  parts.push(text.slice(from).replace(/\s+$/, ""))
  starts.push(from)
  // The cursor is in the last part that starts at or before it (inside a blank line counts as the next part's start)
  let cursorPart = 0
  for (let i = 0; i < starts.length; i++) if (starts[i] <= cursor || (i > 0 && cursor > starts[i - 1] + parts[i - 1].length)) cursorPart = i
  const cursorAt = Math.min(Math.max(0, cursor - starts[cursorPart]), parts[cursorPart].length)
  return { parts, cursorPart, cursorAt }
}

// ── Editable text ────────────────────────────────────────────────────────────

/**
 * Shows the text as it looks on the page; click it to edit the text underneath (with its
 * **bold**, `code` and [links](…) written out), and click away to see it drawn again.
 */
function EditableText({ value, display, placeholder, multiline, block, mono, formatted, onNewStep, onChange, onDone, autoStart, autoStartAt, onAutoStarted, onSlash, onSplit }: {
  value: string
  display: ReactNode
  placeholder: string
  multiline?: boolean
  block?: boolean // the display is a block (a list, code) rather than a run of text
  mono?: boolean
  formatted?: boolean // the page draws **bold**, *italic*, `code` and [links] in it: the formatting shortcuts work
  onNewStep: () => void // editing starts: the next change is a new undo step
  onChange: (value: string) => void
  onDone?: () => void // editing finished (clicked away, Enter or Escape)
  autoStart?: boolean // open for typing straight away, with the text selected (a new section's title)
  autoStartAt?: number // ...or with the cursor here instead (the paragraph after a split)
  onAutoStarted?: () => void
  onSlash?: (choice: AddChoice, before: string) => void // paragraphs only: "/" opens the add menu
  // Paragraphs only: a blank line (Enter twice) splits the text into paragraphs. `cursorPart`
  // and `cursorAt`: which part the cursor ended up in, and where in it.
  onSplit?: (parts: string[], cursorPart: number, cursorAt: number) => void
}) {
  const [editing, setEditing] = useState(false)
  const ref = useRef<HTMLTextAreaElement>(null)
  const displayRef = useRef<HTMLElement>(null)
  // Where the cursor goes when the box appears: everything selected (so typing replaces it), the
  // end, or a spot in the text (where it was clicked, or [start, end] for words dragged over)
  const place = useRef<"all" | "end" | [number, number] | null>(null)

  useEffect(() => {
    if (!autoStart) return
    place.current = autoStartAt === undefined ? "all" : [autoStartAt, autoStartAt]
    setEditing(true)
    onAutoStarted?.()
  }, [autoStart]) // eslint-disable-line react-hooks/exhaustive-deps -- only when it's asked for

  // Grow with the text, so nothing hides behind a scrollbar
  useEffect(() => {
    const el = ref.current
    if (!el) return
    el.style.height = "auto"
    el.style.height = `${el.scrollHeight}px`
    const where = place.current
    if (!where) return
    place.current = null
    if (where === "all") {
      el.select()
      el.scrollIntoView({ block: "center", behavior: "smooth" }) // a new section may be far down the page
    } else if (where === "end") {
      el.setSelectionRange(el.value.length, el.value.length)
    } else {
      el.setSelectionRange(where[0], where[1])
      if (autoStart) el.scrollIntoView({ block: "nearest" }) // a paragraph split off below may be off screen
    }
  }, [editing, value]) // eslint-disable-line react-hooks/exhaustive-deps -- autoStart is only read

  const start = (where: [number, number] | null) => {
    place.current = where ?? "end"
    onNewStep()
    setEditing(true)
  }

  // Undo or redo while the box is open changes its text from outside. React then puts the new
  // text in the box with the cursor at the very end; put it where the change happened instead.
  // `sent` is the text as this box last sent it, so its own typing isn't mistaken for that.
  // useLayoutEffect: before the browser draws, so the cursor never flickers at the end first.
  // 📖 Learn: useLayoutEffect vs useEffect
  const sent = useRef(value)
  useLayoutEffect(() => {
    const el = ref.current
    if (editing && el && value !== sent.current && document.activeElement === el) {
      const { from, insert } = changedPart(sent.current, value)
      el.setSelectionRange(from + insert.length, from + insert.length)
    }
    sent.current = value
  }, [value, editing])

  // ── The "/" menu (paragraphs only) ──
  // Open while the text just before the cursor is "/" plus letters, at the very start or after
  // a space: "/", "/co", "Some text /img". `start` is where the "/" is, so picking can remove it.
  // 📖 Learn: textarea selectionStart (the cursor's position in the text)
  const [slash, setSlash] = useState<{ query: string; start: number; above: boolean } | null>(null)
  const [pick, setPick] = useState(0) // which match Enter would choose
  const matches = slash ? ADD_CHOICES.filter((c) => `${c.label} ${c.keywords}`.toLowerCase().includes(slash.query.toLowerCase())) : []
  const checkSlash = (el: HTMLTextAreaElement) => {
    if (!onSlash) return
    const upToCursor = el.value.slice(0, el.selectionStart)
    const m = upToCursor.match(/(^|\s)\/([a-z0-9]*)$/i)
    const above = window.innerHeight - el.getBoundingClientRect().bottom < MENU_ROOM // too close to the bottom: open upward
    setSlash(m ? { query: m[2], start: upToCursor.length - m[2].length - 1, above } : null)
    setPick(0)
  }
  const choose = (choice: AddChoice) => {
    if (!slash || !onSlash) return
    const cursor = ref.current?.selectionStart ?? value.length
    const before = value.slice(0, slash.start) + value.slice(cursor) // the text without "/word"
    setSlash(null)
    setEditing(false)
    onSlash(choice, before)
  }

  // The same cleanup as typing gets (below), for when the browser won't apply a shortcut itself
  const formatting = formattingHandlers((text) => onChange(multiline ? text : text.replace(/\n/g, " ")))

  if (editing) {
    const box = (
      <textarea
        ref={ref}
        autoFocus
        rows={1}
        value={value}
        placeholder={onSlash ? `${placeholder}, or type / to add a block` : placeholder}
        onChange={(e) => {
          const next = multiline ? e.target.value : e.target.value.replace(/\n/g, " ")
          // Paragraphs: a blank line (Enter pressed twice, or pasted text with blank lines) ends
          // the paragraph, as it does in the Markdown file, so split it into paragraphs there
          if (onSplit && /\n[^\S\n]*\n/.test(next)) {
            const { parts, cursorPart, cursorAt } = splitAtBlankLines(next, e.target.selectionStart)
            sent.current = parts[0]
            onSplit(parts, cursorPart, cursorAt)
            return
          }
          sent.current = next
          onChange(next)
          checkSlash(e.target)
        }}
        onBlur={() => {
          setSlash(null)
          setEditing(false)
          onDone?.()
        }}
        onPaste={formatted ? formatting.onPaste : undefined}
        onKeyDown={(e) => {
          if (formatted && formatting.onKeyDown(e)) return
          // While the "/" menu is open, the arrow keys, Enter and Escape belong to it
          if (slash && matches.length) {
            if (e.key === "ArrowDown" || e.key === "ArrowUp") {
              e.preventDefault()
              setPick((p) => (p + (e.key === "ArrowDown" ? 1 : matches.length - 1)) % matches.length)
              return
            }
            if (e.key === "Enter") {
              e.preventDefault()
              choose(matches[Math.min(pick, matches.length - 1)].choice)
              return
            }
            if (e.key === "Escape") {
              e.preventDefault()
              setSlash(null)
              return
            }
          }
          if (e.key === "Escape" || (!multiline && e.key === "Enter")) {
            e.preventDefault()
            e.currentTarget.blur()
          }
        }}
        className={`${block ? "block" : "inline-block align-top"} w-full resize-none rounded-md px-1 -mx-1 outline outline-1 outline-[var(--text-4)] ${mono ? "font-mono text-sm" : ""}`}
        style={{ font: mono ? undefined : "inherit", color: "inherit", letterSpacing: "inherit", lineHeight: "inherit", background: "var(--surface)" }}
      />
    )
    const menuOpen = !!slash && matches.length > 0
    if (!onSlash && !formatted) return box
    // The box plus what shows under it: the shortcuts hint, or (paragraphs) the "/" menu in its
    // place. The wrapper is what they're positioned against.
    return (
      <span className={`relative ${block ? "block" : "inline-block w-full align-top"}`}>
        {box}
        {formatted && !menuOpen && <FormattingHint />}
        {menuOpen && slash && (
          <span className={`absolute left-0 z-[80] grid max-h-[50vh] w-80 overflow-auto rounded-lg border p-1 shadow-lg ${slash.above ? "bottom-full mb-1" : "top-full mt-1"}`} style={{ background: "var(--bg)", borderColor: "var(--border-2)" }}>
            {matches.map(({ choice, label, hint, Icon }, i) => (
              <button
                key={label}
                className="flex items-start gap-2.5 rounded px-2 py-1.5 text-left"
                style={{ background: i === pick ? "var(--surface-hover)" : undefined, font: "initial", fontFamily: "var(--font-ui)" }}
                // mousedown + preventDefault: picking with the mouse mustn't blur the text box first
                onMouseDown={(e) => {
                  e.preventDefault()
                  choose(choice)
                }}
                onMouseEnter={() => setPick(i)}
              >
                <Icon className="mt-0.5 h-4 w-4 shrink-0" style={{ color: "var(--text-3)" }} />
                <span>
                  <span className="block text-sm" style={{ color: "var(--text)" }}>{label}</span>
                  <span className="block text-xs" style={{ color: "var(--text-3)" }}>{hint}</span>
                </span>
              </button>
            ))}
          </span>
        )}
      </span>
    )
  }
  const Tag = block ? "div" : "span"
  return (
    <Tag
      ref={displayRef as React.Ref<HTMLDivElement & HTMLSpanElement>}
      role="button"
      tabIndex={0}
      title="Click to edit"
      // The site's pointer (components/ipad-cursor.tsx) turns into a grey pill behind anything
      // with role="button", sized to the line under it: over a paragraph that was a one-line
      // bar. This is text you click into, so it gets the text I-beam instead, as in a text box.
      data-cursor="text"
      // Capture phase: a link inside the text should open the editor, not leave the page.
      // The box opens with the cursor where you clicked, or the words you dragged over selected
      // (a list's lines are its <li>s; code and plain text are shown exactly as written).
      onClickCapture={(e) => {
        e.preventDefault()
        e.stopPropagation()
        const shown = displayRef.current
        start(value && shown ? clickedPlace(shown, value, e.clientX, e.clientY, !!formatted, !!block && !mono) : null)
      }}
      onKeyDown={(e) => {
        if (e.key === "Enter") {
          e.preventDefault()
          start(null) // from the keyboard: the cursor goes at the end
        }
      }}
      // multiline (paragraphs, quotes, the mission): a block, so the dashed hover outline is one
      // rectangle around the text, not a ragged shape traced line by line. Each of these is the
      // only thing in its <p>, so nothing else moves. 📖 Learn: how outline draws on inline boxes
      className={`${multiline ? "block " : ""}cursor-text rounded-sm outline-dashed outline-1 outline-offset-2 outline-transparent hover:outline-[var(--text-4)] focus-visible:outline-[var(--text-3)]`}
    >
      {value ? display : <span style={{ opacity: 0.4, fontStyle: "italic" }}>{placeholder}</span>}
    </Tag>
  )
}

// ── Images and videos ────────────────────────────────────────────────────────

let mediaCache: Promise<string[]> | null = null // fetched once per visit, shared by every picker
const loadMedia = () => (mediaCache ??= fetch("/api/edit?media").then((r) => r.json()).then((d) => d.media as string[]).catch(() => []))

function MediaPicker({ videos, onPick, onClose }: { videos: boolean; onPick: (src: string) => void; onClose: () => void }) {
  const [media, setMedia] = useState<string[] | null>(null)
  const [query, setQuery] = useState("")
  useEffect(() => {
    loadMedia().then(setMedia)
  }, [])
  const shown = (media ?? []).filter((src) => (videos || !isVideoFile(src)) && src.toLowerCase().includes(query.toLowerCase())).slice(0, 120)
  return (
    <div className="fixed inset-0 z-[90] flex items-center justify-center p-8" style={{ background: "rgb(0 0 0 / 0.5)" }} onClick={onClose}>
      <div className="flex max-h-full w-full max-w-4xl flex-col rounded-xl border p-4" style={{ background: "var(--bg)", borderColor: "var(--border-2)" }} onClick={(e) => e.stopPropagation()}>
        <div className="mb-3 flex items-center gap-2">
          <input autoFocus data-own-undo className={field} placeholder="Search by file name, e.g. bpat" value={query} onChange={(e) => setQuery(e.target.value)} />
          <button className={iconButton} onClick={onClose} aria-label="Close"><X className="h-4 w-4" /></button>
        </div>
        <div className="grid grid-cols-4 gap-3 overflow-auto">
          {media === null && <p className="text-sm" style={{ color: "var(--text-3)" }}>Loading…</p>}
          {shown.map((src) => (
            <button key={src} className="rounded-lg border p-1 text-left" style={{ borderColor: "var(--border-2)" }} onClick={() => onPick(src)}>
              {isVideoFile(src)
                ? <video src={src} muted preload="metadata" className="aspect-video w-full rounded object-contain" style={{ background: "var(--surface)" }} />
                : <img src={src} alt="" loading="lazy" className="aspect-video w-full rounded object-contain" style={{ background: "var(--surface)" }} />}
              <span className="mt-1 block truncate text-[11px]" style={{ color: "var(--text-3)" }}>{src.replace(/^\/(images|videos)\//, "")}</span>
            </button>
          ))}
        </div>
      </div>
    </div>
  )
}

/** Uploads a file to public/images/projects/<id>/ (or public/videos/…), returning its address. */
async function uploadFile(studyId: string, file: File): Promise<{ src?: string; error?: string }> {
  const form = new FormData()
  form.append("id", studyId)
  form.append("file", file)
  const response = await fetch("/api/edit", { method: "POST", body: form }).catch(() => null)
  const data = await response?.json().catch(() => null)
  if (!response?.ok || !data?.src) return { error: data?.error ?? "Upload failed" }
  mediaCache = null // so the picker shows it next time
  return { src: data.src }
}

type MediaValue = Img | (Video & { kind?: "video" })

/**
 * An image or video on the page, with controls on hover: choose one from the site, upload,
 * and a menu for its description, dark-mode version or poster, and removing it.
 */
function MediaSpot({ kind, value, display, studyId, onChange }: {
  kind: "image" | "video" | "icon" | "banner"
  value: MediaValue | undefined
  display: ReactNode
  studyId: string
  onChange: (next: MediaValue | undefined, typingIn?: "alt" | "label") => void // typingIn: typed into the description or label box
}) {
  const [picking, setPicking] = useState<"main" | "dark" | "poster" | null>(null)
  const [menu, setMenu] = useState(false)
  const [problem, setProblem] = useState("")
  const fileRef = useRef<HTMLInputElement>(null)
  const allowsVideo = kind === "video" || kind === "banner"
  const video = value && "label" in value ? value : null
  const image = value && !("label" in value) ? value : null

  /** A new main file: videos become a Video, images an Img, keeping the old description. */
  const useSrc = async (src: string, describe?: string) => {
    setPicking(null)
    const words = describe ?? video?.label ?? image?.alt ?? ""
    if (isVideoFile(src)) onChange({ src, label: words, ...(kind === "banner" ? { kind: "video" as const } : {}) })
    else onChange({ src, alt: words, ...(await measure(src)) })
  }
  const upload = async (file: File) => {
    setProblem("")
    const { src, error } = await uploadFile(studyId, file)
    if (error || !src) return setProblem(error ?? "Upload failed")
    useSrc(src, file.name.replace(/\.[^.]+$/, "").replace(/[-_]+/g, " "))
  }

  // A file dragged from Finder onto this picture replaces it (uploaded first, like Upload)
  const [fileOver, setFileOver] = useState(false)
  const onFileDrop = (e: React.DragEvent) => {
    if (!hasFiles(e.dataTransfer)) return
    e.preventDefault()
    e.stopPropagation() // handled here: the block around it mustn't also add it as a new block
    setFileOver(false)
    const file = e.dataTransfer.files[0]
    if (!file) return
    if (file.type.startsWith("video/") && !allowsVideo) return setProblem("Only an image can go here")
    upload(file)
  }

  return (
    <div
      className="group/media relative rounded-xl"
      data-media-drop
      onDragOver={(e) => {
        if (!hasFiles(e.dataTransfer)) return
        e.preventDefault()
        e.dataTransfer.dropEffect = "copy"
        setFileOver(true)
      }}
      onDragLeave={(e) => {
        // dragleave also fires when moving onto a child, so only count really leaving the picture
        if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setFileOver(false)
      }}
      onDrop={onFileDrop}
      style={fileOver ? { outline: "2px dashed var(--text-3)", outlineOffset: 4 } : undefined}
    >
      {fileOver && (
        <div className="pointer-events-none absolute inset-0 z-20 flex items-center justify-center rounded-xl text-sm" style={{ background: "rgb(0 0 0 / 0.45)", color: "#fff" }}>
          Drop to replace
        </div>
      )}
      {display ?? (
        <div className={`flex w-full items-center justify-center rounded-lg border border-dashed text-sm ${kind === "icon" ? "h-12 w-12" : "aspect-[16/7]"}`} style={{ borderColor: "var(--text-4)", color: "var(--text-3)" }}>
          {kind === "icon" ? "" : `No ${kind} yet`}
        </div>
      )}
      <div className={`absolute right-2 top-2 z-10 flex gap-1 ${display ? showOnMediaHover : ""} ${kind === "icon" ? "left-14 right-auto" : ""}`}>
        <button className={chip} onClick={() => setPicking("main")}><ImagePlus className="h-3.5 w-3.5" />Choose</button>
        <button className={chip} onClick={() => fileRef.current?.click()}><Upload className="h-3.5 w-3.5" />Upload</button>
        {value && <button className={chip} onClick={() => setMenu((m) => !m)} aria-label="More"><MoreHorizontal className="h-3.5 w-3.5" /></button>}
      </div>
      {menu && value && (
        <div className="absolute right-2 top-11 z-20 w-80 space-y-2 rounded-lg border p-3 text-sm shadow-lg" style={{ background: "var(--bg)", borderColor: "var(--border-2)" }}>
          <label className="block">
            <span className="mb-1 block text-xs" style={{ color: "var(--text-3)" }}>{video ? "What it shows (for screen readers)" : "Description (for screen readers)"}</span>
            <input className={field} value={video ? video.label : image!.alt} onChange={(e) => onChange(video ? { ...video, label: e.target.value } : { ...image!, alt: e.target.value }, video ? "label" : "alt")} />
          </label>
          {image && kind !== "icon" && (
            <div className="flex items-center gap-2 text-xs" style={{ color: "var(--text-3)" }}>
              Dark-mode version: {image.dark ? <span className="truncate">{image.dark}</span> : "none"}
              <button className="underline" onClick={() => setPicking("dark")}>choose</button>
              {image.dark && <button className="underline" onClick={() => onChange({ ...image, dark: undefined })}>remove</button>}
            </div>
          )}
          {video && (
            <div className="flex items-center gap-2 text-xs" style={{ color: "var(--text-3)" }}>
              Still image while it loads: {video.poster ? <span className="truncate">{video.poster}</span> : "none"}
              <button className="underline" onClick={() => setPicking("poster")}>choose</button>
            </div>
          )}
          <p className="truncate text-[11px]" style={{ color: "var(--text-4)" }}>{value.src}</p>
          <button className="text-xs underline" style={danger} onClick={() => { setMenu(false); onChange(undefined) }}>Remove the {kind}</button>
        </div>
      )}
      {problem && <p className="mt-1 text-xs" style={danger}>{problem}</p>}
      <input ref={fileRef} type="file" hidden accept={`image/png,image/jpeg,image/webp,image/gif,image/avif${allowsVideo ? ",video/mp4,video/quicktime,video/webm" : ""}`} onChange={(e) => { const f = e.target.files?.[0]; if (f) upload(f); e.target.value = "" }} />
      {picking && (
        <MediaPicker
          videos={picking === "main" && allowsVideo}
          onClose={() => setPicking(null)}
          onPick={(src) => {
            if (picking === "main") return useSrc(src)
            setPicking(null)
            if (picking === "dark" && image) onChange({ ...image, dark: src })
            if (picking === "poster" && video) onChange({ ...video, poster: src })
          }}
        />
      )}
    </div>
  )
}

// ── Adding blocks ────────────────────────────────────────────────────────────

/** What the add menu can add: a block, or a new section (which isn't a block: it's a big heading that starts a new entry in the left table of contents). */
type AddChoice = { kind: "block"; type: BlockType; ordered?: boolean } | { kind: "section" }

const ADD_CHOICES: { choice: AddChoice; label: string; hint: string; Icon: LucideIcon; keywords: string }[] = [
  { choice: { kind: "block", type: "paragraph" }, label: "Paragraph", hint: "Text. **bold** and [links](…) work", Icon: Pilcrow, keywords: "text p" },
  { choice: { kind: "block", type: "subheading" }, label: "Subheading", hint: "A smaller heading inside this section", Icon: Heading2, keywords: "heading h3 title" },
  { choice: { kind: "section" }, label: "New section", hint: "A big heading, listed in the left table of contents", Icon: BookmarkPlus, keywords: "heading h2 chapter" },
  { choice: { kind: "block", type: "image" }, label: "Image", hint: "Or drop image files onto the page", Icon: ImageIcon, keywords: "img picture photo screenshot" },
  { choice: { kind: "block", type: "video" }, label: "Video", hint: "A looping video file", Icon: Film, keywords: "mp4 movie clip" },
  { choice: { kind: "block", type: "embed" }, label: "YouTube", hint: "A YouTube or Vimeo player", Icon: MonitorPlay, keywords: "vimeo embed player" },
  { choice: { kind: "block", type: "list" }, label: "Bulleted list", hint: "One item per line", Icon: List, keywords: "bullets ul" },
  { choice: { kind: "block", type: "list", ordered: true }, label: "Numbered list", hint: "1, 2, 3, one item per line", Icon: ListOrdered, keywords: "ordered ol steps" },
  { choice: { kind: "block", type: "quote" }, label: "Quote", hint: "With who said it", Icon: Quote, keywords: "blockquote testimonial" },
  { choice: { kind: "block", type: "code" }, label: "Code", hint: "With syntax colours", Icon: Code, keywords: "snippet program script" },
  { choice: { kind: "block", type: "note" }, label: "Note", hint: "A quieter line, e.g. \"More coming soon\"", Icon: StickyNote, keywords: "aside callout muted" },
  { choice: { kind: "block", type: "custom" }, label: "Custom", hint: "A hand-coded piece, like an animation", Icon: Puzzle, keywords: "animation component" },
]

/**
 * A "+" button and the menu it opens. `look` picks the button: a small icon (beside a block),
 * a labelled chip (end of a section), or a round one (on the line between two blocks).
 */
// A menu is about 600px tall. With less room than this under its button it opens upward
// instead, or its last items would hide behind the floating bar at the bottom of the screen.
const MENU_ROOM = 420

function AddMenu({ onAdd, look, title }: { onAdd: (choice: AddChoice) => void; look: "icon" | "chip" | "round"; title: string }) {
  const [open, setOpen] = useState(false)
  const [above, setAbove] = useState(false) // open upward (not enough room below)
  // Escape closes the menu, as it would any menu
  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false)
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  }, [open])
  const button =
    look === "chip" ? chip
    : look === "round" ? "inline-flex h-5 w-5 items-center justify-center rounded-full border bg-[var(--bg)] text-[var(--text-2)] border-[var(--text-4)] hover:text-[var(--text)] shadow-sm"
    : iconButton
  return (
    <span className="relative inline-block">
      <button
        className={button}
        onClick={(e) => {
          setAbove(window.innerHeight - e.currentTarget.getBoundingClientRect().bottom < MENU_ROOM)
          setOpen((o) => !o)
        }}
        aria-label={title}
        aria-expanded={open}
        title={title}
      >
        <Plus className="h-3.5 w-3.5" />{look === "chip" && "Add a block or section"}
      </button>
      {open && (
        <span
          className={`absolute left-0 z-[80] grid max-h-[60vh] w-80 overflow-auto rounded-lg border p-1 shadow-lg ${above ? "bottom-full mb-1" : "top-full mt-1"}`}
          style={{ background: "var(--bg)", borderColor: "var(--border-2)" }}
          onMouseLeave={() => setOpen(false)}
        >
          {ADD_CHOICES.map(({ choice, label, hint, Icon }) => (
            <button
              key={label}
              className="flex items-start gap-2.5 rounded px-2 py-1.5 text-left hover:bg-[var(--surface-hover)]"
              onClick={() => { setOpen(false); onAdd(choice) }}
            >
              <Icon className="mt-0.5 h-4 w-4 shrink-0" style={{ color: "var(--text-3)" }} />
              <span>
                <span className="block text-sm" style={{ color: "var(--text)" }}>{label}</span>
                <span className="block text-xs" style={{ color: "var(--text-3)" }}>{hint}</span>
              </span>
            </button>
          ))}
        </span>
      )}
    </span>
  )
}

/**
 * The thin strip above each block: hover it and a line with a round "+" appears, to add
 * something exactly there. It sits in the 16px margin between blocks (absolute, 12px tall,
 * pulled up 14px), so it doesn't change the page's spacing or cover the text around it.
 */
function InsertGap({ onAdd }: { onAdd: (choice: AddChoice) => void }) {
  return (
    <div className="group/gap absolute inset-x-0 -top-3.5 z-20 flex h-3 items-center">
      <div className={`flex w-full items-center gap-2 ${showOnGapHover}`}>
        <AddMenu look="round" title="Add a block or section here" onAdd={onAdd} />
        <div className="h-px flex-1" style={{ background: "var(--text-4)" }} />
      </div>
    </div>
  )
}

// ── Dragging ─────────────────────────────────────────────────────────────────
// Native HTML drag and drop, no library: the dragged item says where it came from, and the
// block or section under the pointer says whether the drop lands before or after it (top or
// bottom half). Refs hold the drag itself, because a ref changes at once while state only
// changes on the next redraw, and a quick drag can be over by then.
// 📖 Learn: the HTML Drag and Drop API, useRef vs useState

type DragItem = { kind: "block"; section: number; index: number } | { kind: "section"; index: number }
type DropSpot = DragItem

const sameSpot = (a: DropSpot | null, b: DropSpot) => !!a && a.kind === b.kind && a.index === b.index && (a.kind === "section" || (b.kind === "block" && a.section === b.section))

/** True while what's being dragged is files from outside the page, e.g. photos from Finder. */
const hasFiles = (data: DataTransfer | null) => !!data && Array.from(data.types).includes("Files")

function DropLine({ show }: { show: boolean }) {
  return <div className="h-0.5 rounded-full" style={{ background: "var(--text)", opacity: show ? 0.6 : 0 }} />
}

// ── The editor ───────────────────────────────────────────────────────────────

export function CaseStudyEditor({ initial, publishedMarkdown: publishedAtStart, pushedMarkdown: pushedAtStart, handBuilt }: { initial: CaseStudy; publishedMarkdown: string | null; pushedMarkdown: string | null; handBuilt: boolean }) {
  const router = useRouter()
  const [study, setStudy] = useState<CaseStudy>(initial)
  const [published, setPublished] = useState(publishedAtStart) // the saved file's text, or null if never saved
  const [pushed, setPushed] = useState(pushedAtStart) // the file as it is on GitHub's main, or null if never pushed
  const [pushLink, setPushLink] = useState("") // the commit on GitHub, after a push from here
  const [saveState, setSaveState] = useState<"idle" | "saving" | "saved" | "error">("idle")
  const [problem, setProblem] = useState("")
  const [panel, setPanel] = useState<"settings" | "markdown" | "publish" | "push" | null>(null)
  const [drag, setDrag] = useState<DragItem | null>(null)
  const [drop, setDrop] = useState<DropSpot | null>(null)
  const dragRef = useRef<DragItem | null>(null)
  const dropRef = useRef<DropSpot | null>(null)
  const fileClaimed = useRef(false) // a drop spot took the files being dragged right now (see the window listeners)
  const [autoEdit, setAutoEdit] = useState<string | null>(null) // a text to open ready to type, e.g. "sections.3.title"
  const [autoCursor, setAutoCursor] = useState<number | null>(null) // where to put the cursor in it (null: select all of it)
  const [uploading, setUploading] = useState("") // "Uploading photo.jpg…" while dropped files upload
  // Undo and redo: copies of the whole case study. Each change makes a new object and leaves the
  // old one untouched, so keeping the old ones is all undo needs (see the note at the top).
  const past = useRef<CaseStudy[]>([]) // earlier versions, newest last: what undo goes back to
  const future = useRef<CaseStudy[]>([]) // versions undone, newest last: what redo goes forward to
  const current = useRef(initial) // the version on screen, kept in step with `study` (see setVersion)
  const typing = useRef<{ key: string; at: number; deleting: boolean } | null>(null) // the typing being grouped into one step
  const [, setHistoryCount] = useState(0) // only so the Undo and Redo buttons redraw

  const markdown = useMemo(() => toMarkdown(study), [study])
  const unpublished = markdown !== published

  // ── Changing things, undo and redo ──
  // One history for everything: adding, moving and deleting blocks, and typing. Typing is saved
  // in small steps (about a word at a time), so ⌘Z steps back gradually even after you've
  // clicked away from the text, in the order things were done.

  /**
   * Shows `next`. With `newStep`, the version before it is kept for undo first (the last 200),
   * and anything undone is forgotten: after a new change there's nothing left to redo.
   * The version on screen lives in a ref as well as in React state, so two changes in a row
   * (before React has drawn the first) each start from the latest version.
   * 📖 Learn: useRef vs useState (a ref changes at once, state on the next render)
   */
  const setVersion = (next: CaseStudy, newStep: boolean) => {
    if (newStep) {
      past.current = [...past.current.slice(-199), current.current]
      future.current = []
      setHistoryCount((n) => n + 1)
    }
    current.current = next
    setStudy(next)
  }

  /** A change that's one undo step of its own: adding, moving or deleting a block, a picture, a link. */
  const change = (update: (s: CaseStudy) => CaseStudy) => {
    typing.current = null
    setVersion(update(current.current), true)
  }

  /** A change that belongs to the step before it (tidying up after an edit), not a step of its own. */
  const adjust = (update: (s: CaseStudy) => CaseStudy) => setVersion(update(current.current), false)

  /** The next change starts a new undo step (called when a text box or settings field is clicked into). */
  const newStep = useCallback(() => {
    typing.current = null
  }, [])

  /**
   * Typing in a text. `key` names the text (e.g. "sections.1.blocks.0.text"); `before` and `after`
   * are its text before and after this change. Changes to the same text join one undo step,
   * and a new step starts when:
   * - you type into a different text, or pause for more than a second
   * - a new word starts (a letter typed right after a space)
   * - you switch from typing to deleting, or back
   * - the change isn't a single character typed or deleted: a paste, a cut, a formatting
   *   shortcut, deleting a selection. That change is a step of its own.
   * Without before/after (settings fields), only the text and the pause count.
   */
  const type = (key: string, update: (s: CaseStudy) => CaseStudy, before?: string, after?: string) => {
    const now = Date.now()
    const edit = before !== undefined && after !== undefined ? changedPart(before, after) : null
    const deleting = !!edit && edit.insert === "" && edit.to > edit.from
    const oneCharacter = !edit || (edit.insert.length === 1 && edit.to === edit.from) || (deleting && edit.to - edit.from === 1)
    const startsWord = !!edit && /\S/.test(edit.insert) && edit.from > 0 && /\s/.test(before![edit.from - 1])
    const group = typing.current
    const newStepNow = !group || group.key !== key || now - group.at > 1000 || group.deleting !== deleting || !oneCharacter || startsWord
    setVersion(update(current.current), newStepNow)
    // Typing a character (even over a selection) carries on into the next keystrokes; a paste, a
    // cut or a shortcut ends here, so whatever comes next is a new step
    typing.current = oneCharacter || edit?.insert.length === 1 ? { key, at: now, deleting } : null
  }

  /** True if two versions would show the same: undo skips steps that changed nothing. */
  const sameVersion = (a: CaseStudy, b: CaseStudy) => a === b || JSON.stringify(a) === JSON.stringify(b)

  const undo = useCallback(() => {
    typing.current = null
    let previous = past.current.pop()
    while (previous && sameVersion(previous, current.current)) previous = past.current.pop()
    if (previous) {
      future.current.push(current.current)
      current.current = previous
      setStudy(previous)
    }
    setHistoryCount((n) => n + 1)
  }, [])

  const redo = useCallback(() => {
    typing.current = null
    let next = future.current.pop()
    while (next && sameVersion(next, current.current)) next = future.current.pop()
    if (next) {
      past.current.push(current.current)
      current.current = next
      setStudy(next)
    }
    setHistoryCount((n) => n + 1)
  }, [])

  const setSections = (update: (sections: Section[]) => Section[]) => change((s) => ({ ...s, sections: update(s.sections) }))
  const setBlocks = (section: number, update: (blocks: Block[]) => Block[]) => setSections((all) => all.map((s, i) => (i === section ? { ...s, blocks: update(s.blocks) } : s)))
  const moveBlock = (from: { section: number; index: number }, to: { section: number; index: number }) =>
    setSections((all) => {
      if (from.section === to.section) return all.map((s, i) => (i === from.section ? { ...s, blocks: reorder(s.blocks, from.index, to.index) } : s))
      const block = all[from.section].blocks[from.index]
      return all.map((s, i) => {
        if (i === from.section) return { ...s, blocks: s.blocks.filter((_, j) => j !== from.index) }
        if (i === to.section) return { ...s, blocks: [...s.blocks.slice(0, to.index), block, ...s.blocks.slice(to.index)] }
        return s
      })
    })

  /**
   * Starts a new section at a spot. Like typing "## " in the middle of a Markdown file: the
   * blocks below the spot move into the new section, so nothing on the page jumps around.
   * At the very top of a section there's nothing above to keep, so it goes in front instead,
   * and `section` past the last one adds it at the end. Its title opens ready to type over.
   */
  const addSection = (section: number, at: number, from: Section[] = study.sections) => {
    const all = from
    let id = "new-section"
    for (let n = 2; all.some((s) => s.id === id); n++) id = `new-section-${n}`
    const fresh = (blocks: Block[]): Section => ({ id, title: "New section", blocks: blocks.length ? blocks : [emptyBlock("paragraph")] })
    let next: Section[]
    let index: number
    if (section >= all.length) {
      next = [...all, fresh([])]
      index = all.length
    } else if (at <= 0) {
      next = [...all.slice(0, section), fresh([]), ...all.slice(section)]
      index = section
    } else {
      const current = all[section]
      next = [...all.slice(0, section), { ...current, blocks: current.blocks.slice(0, at) }, fresh(current.blocks.slice(at)), ...all.slice(section + 1)]
      index = section + 1
    }
    setSections(() => next)
    setAutoEdit(`sections.${index}.title`)
    setAutoCursor(null) // a new title opens with its text selected
  }

  /** Adds what the add menu picked, at a spot in a section. */
  const addAt = (section: number, at: number, choice: AddChoice) => {
    if (choice.kind === "section") return addSection(section, at)
    const block = emptyBlock(choice.type)
    const added = block.type === "list" && choice.ordered ? { ...block, ordered: true } : block
    setBlocks(section, (all) => [...all.slice(0, at), added, ...all.slice(at)])
    openForTyping(section, at, added)
  }

  /** A new text-like block opens ready to type (and to type "/" in); images and videos don't. */
  const openForTyping = (section: number, index: number, block: Block) => {
    const field = block.type === "list" ? "items" : block.type === "code" ? "code" : ["paragraph", "subheading", "quote", "note"].includes(block.type) ? "text" : null
    if (field) {
      setAutoEdit(`sections.${section}.blocks.${index}.${field}`)
      setAutoCursor(null) // a new block opens with its (empty) text selected
    }
  }

  /**
   * A blank line typed (or pasted) into a paragraph: the paragraph becomes one paragraph per part,
   * in one change (so one Undo joins them again), and the part the cursor is in opens with the
   * cursor at the same spot. The first part keeps the paragraph's own block (and its icon, if any).
   */
  const splitParagraph = (section: number, index: number, parts: string[], cursorPart: number, cursorAt: number) => {
    const following = parts.slice(1).map((text) => ({ ...emptyBlock("paragraph"), text }) as Block)
    setBlocks(section, (all) => all.flatMap((b, i) => (i === index ? [{ ...b, text: parts[0] } as Block, ...following] : [b])))
    setAutoEdit(`sections.${section}.blocks.${index + cursorPart}.text`)
    setAutoCursor(cursorAt)
  }

  /** True for a paragraph block's text: the one place typing "/" opens the add menu (in code, a "/" is just a slash). */
  const isParagraphText = (path: Path) =>
    path.length === 5 && path[0] === "sections" && path[2] === "blocks" && path[4] === "text" &&
    study.sections[path[1] as number]?.blocks[path[3] as number]?.type === "paragraph"

  /**
   * What "/" picked while typing in a paragraph. `before` is the paragraph's text without the
   * "/word" that opened the menu. An empty paragraph turns into the new block; one with text
   * keeps it, and the new block goes right below. All in one change, so one Undo takes it back.
   */
  const slashAdd = (section: number, index: number, choice: AddChoice, before: string) => {
    const blocks = study.sections[section].blocks
    const keep = before.trim() !== ""
    const kept = keep
      ? blocks.map((b, i) => (i === index && b.type === "paragraph" ? { ...b, text: before.trimEnd() } : b))
      : blocks.filter((_, i) => i !== index)
    const at = keep ? index + 1 : index
    const sections = study.sections.map((s, i) => (i === section ? { ...s, blocks: kept } : s))
    if (choice.kind === "section") return addSection(section, at, sections)
    const block = emptyBlock(choice.type)
    const added = block.type === "list" && choice.ordered ? { ...block, ordered: true } : block
    setSections(() => sections.map((s, i) => (i === section ? { ...s, blocks: [...kept.slice(0, at), added, ...kept.slice(at)] } : s)))
    openForTyping(section, at, added)
  }

  /**
   * Files dropped from Finder between blocks: uploads them one by one (in the order dropped),
   * then adds an image or video block for each at the spot. Other kinds of file are skipped.
   */
  const addFiles = async (files: File[], section: number, at: number) => {
    const usable = files.filter((f) => /^(image\/(png|jpeg|webp|gif|avif)|video\/(mp4|quicktime|webm))$/.test(f.type))
    if (!usable.length) return setProblem("Only PNG, JPEG, WebP, GIF, AVIF images and MP4, MOV, WebM videos can be added")
    setProblem("")
    const blocks: Block[] = []
    for (const [n, file] of usable.entries()) {
      setUploading(`Uploading ${file.name}${usable.length > 1 ? ` (${n + 1} of ${usable.length})` : ""}…`)
      const { src, error } = await uploadFile(study.id, file)
      if (error || !src) {
        setProblem(`${file.name}: ${error ?? "upload failed"}`)
        continue
      }
      const words = file.name.replace(/\.[^.]+$/, "").replace(/[-_]+/g, " ") // "team-photo.jpg" → "team photo", a starting description
      blocks.push(
        isVideoFile(src)
          ? { id: newId(), type: "video", video: { src, label: words } }
          : { id: newId(), type: "image", image: { src, alt: words, ...(await measure(src)) } },
      )
    }
    setUploading("")
    if (blocks.length) setBlocks(section, (all) => [...all.slice(0, at), ...blocks, ...all.slice(at)])
  }

  // ── Autosave the draft a moment after each change ──
  const firstRun = useRef(true)
  useEffect(() => {
    if (firstRun.current) {
      firstRun.current = false
      return
    }
    setSaveState("saving")
    const timer = setTimeout(async () => {
      const result = await api({ action: "save", study })
      setSaveState(result.error ? "error" : "saved")
      setProblem(result.error ?? "")
    }, 700)
    return () => clearTimeout(timer)
  }, [study])

  // ⌘S saves now. ⌘Z or Ctrl+Z undoes; ⌘⇧Z, Ctrl+⇧Z, Ctrl+Y or ⌘Y redoes. Everywhere, text boxes
  // included: they use the editor's history, not their own, so undo is one list in one order.
  // Ctrl works as well as ⌘ even on a Mac, for anyone used to Ctrl+Z/Ctrl+Y (in a Mac text box
  // Ctrl+Z does nothing and Ctrl+Y pastes back what Ctrl+K cut, which is rarely what's meant).
  // A box marked data-own-undo (the picture search) isn't part of the case study and keeps its own.
  useEffect(() => {
    const ownUndo = (target: EventTarget | null) => target instanceof HTMLElement && !!target.closest("[data-own-undo]")
    const onKey = (e: KeyboardEvent) => {
      if (!(e.metaKey || e.ctrlKey) || e.altKey) return
      const key = e.key.toLowerCase()
      if (key === "s") {
        e.preventDefault()
        api({ action: "save", study }).then((r) => setSaveState(r.error ? "error" : "saved"))
        return
      }
      if (ownUndo(e.target)) return
      if (key === "z" && !e.shiftKey) {
        e.preventDefault()
        undo()
      } else if ((key === "z" && e.shiftKey) || (key === "y" && !e.shiftKey)) {
        e.preventDefault() // ⌘Y would otherwise open the browser's History page
        redo()
      }
    }
    // Undo and Redo from the Edit menu, or a text box's right-click menu, arrive as an input event
    // asking for the box's own undo. Send them to the editor's history too.
    // 📖 Learn: beforeinput events, inputType "historyUndo"
    const onBeforeInput = (e: InputEvent) => {
      if ((e.inputType !== "historyUndo" && e.inputType !== "historyRedo") || ownUndo(e.target)) return
      e.preventDefault()
      if (e.inputType === "historyUndo") undo()
      else redo()
    }
    window.addEventListener("keydown", onKey)
    window.addEventListener("beforeinput", onBeforeInput)
    return () => {
      window.removeEventListener("keydown", onKey)
      window.removeEventListener("beforeinput", onBeforeInput)
    }
  }, [study, undo, redo])

  // ── Drag handlers ──
  /** Moves the drop line to a spot (or hides it), redrawing only when the spot really changes. */
  const setSpot = (next: DropSpot | null) => {
    const same = next === null ? dropRef.current === null : sameSpot(dropRef.current, next)
    if (same) return
    dropRef.current = next
    setDrop(next)
  }

  // Files dragged in from Finder. Without this, letting go anywhere that isn't a drop spot
  // makes the browser open the file itself, leaving the editor. These listeners sit on the
  // window, and the ones passed `true` run in the capture phase: before anything on the
  // page, so they see every file drag first. They show a "can't drop here" cursor
  // (dropEffect "none") and reset `fileClaimed`; a real drop spot below switches the cursor
  // to "copy" and sets `fileClaimed`. The bubble-phase listener runs last, so if no spot
  // claimed this drag, the pointer isn't over one: hide the line.
  // 📖 Learn: event capture vs bubbling, DataTransfer.dropEffect
  useEffect(() => {
    const onOverFirst = (e: DragEvent) => {
      if (!hasFiles(e.dataTransfer)) return
      e.preventDefault()
      e.dataTransfer!.dropEffect = "none"
      fileClaimed.current = false
    }
    const onOverLast = (e: DragEvent) => {
      if (hasFiles(e.dataTransfer) && !fileClaimed.current) setSpot(null)
    }
    const onDropFirst = (e: DragEvent) => {
      if (!hasFiles(e.dataTransfer)) return
      e.preventDefault()
      setTimeout(() => setSpot(null), 0) // after the drop spot itself has used the spot
    }
    const onLeave = (e: DragEvent) => {
      const outside = e.clientX <= 0 || e.clientY <= 0 || e.clientX >= window.innerWidth || e.clientY >= window.innerHeight
      if (hasFiles(e.dataTransfer) && outside) setSpot(null) // dragged back out of the window
    }
    window.addEventListener("dragover", onOverFirst, true)
    window.addEventListener("dragover", onOverLast)
    window.addEventListener("drop", onDropFirst, true)
    window.addEventListener("dragleave", onLeave, true)
    return () => {
      window.removeEventListener("dragover", onOverFirst, true)
      window.removeEventListener("dragover", onOverLast)
      window.removeEventListener("drop", onDropFirst, true)
      window.removeEventListener("dragleave", onLeave, true)
    }
  }, [])

  const dragProps = (item: DragItem) => ({
    draggable: true,
    onDragStart: (e: React.DragEvent) => {
      e.stopPropagation()
      e.dataTransfer.effectAllowed = "move"
      dragRef.current = item
      setDrag(item)
    },
    onDragEnd: () => {
      dragRef.current = dropRef.current = null
      setDrag(null)
      setDrop(null)
    },
  })
  const dropProps = (spot: (after: boolean) => DropSpot, accepts: DragItem["kind"]) => ({
    onDragOver: (e: React.DragEvent) => {
      // Files from Finder land between blocks, just like a moved block does
      const files = accepts === "block" && hasFiles(e.dataTransfer)
      if (!files && dragRef.current?.kind !== accepts) return
      e.preventDefault() // "a drop is allowed here"
      if (files) {
        // No stopPropagation for files: the window's last check above needs to see this
        e.dataTransfer.dropEffect = "copy"
        fileClaimed.current = true
        // Over a picture, the picture takes the file and replaces itself: no line
        if ((e.target as HTMLElement).closest("[data-media-drop]")) return setSpot(null)
      } else {
        e.stopPropagation()
      }
      const box = (e.currentTarget as HTMLElement).getBoundingClientRect()
      setSpot(spot(e.clientY > box.top + box.height / 2))
    },
    onDrop: (e: React.DragEvent) => {
      e.preventDefault()
      e.stopPropagation()
      const item = dragRef.current
      const at = dropRef.current
      if (hasFiles(e.dataTransfer)) {
        if (at?.kind === "block") addFiles([...e.dataTransfer.files], at.section, at.index)
        setSpot(null)
        return
      }
      if (item?.kind === "section" && at?.kind === "section") setSections((all) => reorder(all, item.index, at.index))
      if (item?.kind === "block" && at?.kind === "block") moveBlock(item, at)
      dragRef.current = dropRef.current = null
      setDrag(null)
      setDrop(null)
    },
  })

  /** Removes the small icon from a paragraph, or sets a new one. */
  const setIcon = (blockPath: Path, icon: Img | undefined) =>
    change((s) => {
      const { icon: _old, ...rest } = getAt(s, blockPath) as Block & { icon?: Img }
      return setAt(s, blockPath, icon ? { ...rest, icon } : rest)
    })

  // ── The hooks the page calls to make each piece editable ──
  const hooks: EditHooks = {
    text: ({ path, value, display, placeholder, multiline, formatted }) => {
      const last = path[path.length - 1]
      const isList = last === "items"
      return (
        <EditableText
          value={value}
          display={display}
          placeholder={placeholder}
          multiline={multiline}
          block={isList || last === "code"}
          mono={last === "code"}
          formatted={formatted && last !== "code"}
          onNewStep={newStep}
          onChange={(v) => type(path.join("."), (s) => setAt(s, path, isList ? v.split("\n") : v), value, v)}
          onDone={() => adjust((s) => anchorFromTitle(s, path))}
          autoStart={path.join(".") === autoEdit}
          autoStartAt={path.join(".") === autoEdit ? (autoCursor ?? undefined) : undefined}
          onAutoStarted={() => {
            setAutoEdit(null)
            setAutoCursor(null)
          }}
          onSlash={isParagraphText(path) ? (choice, before) => slashAdd(path[1] as number, path[3] as number, choice, before) : undefined}
          onSplit={isParagraphText(path) ? (parts, cursorPart, cursorAt) => splitParagraph(path[1] as number, path[3] as number, parts, cursorPart, cursorAt) : undefined}
        />
      )
    },
    media: ({ path, kind, display }) => (
      <MediaSpot
        kind={kind}
        display={display}
        studyId={study.id}
        value={getAt(study, path) as MediaValue | undefined}
        onChange={(next, typingIn) => {
          // Typing the description or label is grouped like any typing; picking a file is a step
          if (typingIn !== undefined) type(`${path.join(".")}.${typingIn}`, (s) => setAt(s, path, next))
          else if (kind === "image") change((s) => setAt(s, path, next ?? { src: "", alt: "", width: 0, height: 0 }))
          else if (kind === "video") change((s) => setAt(s, path, next ?? { src: "", label: "" }))
          else if (kind === "icon") setIcon(path.slice(0, -1), next as Img | undefined)
          else change((s) => ({ ...s, hero: next as CaseStudy["hero"] }))
        }}
      />
    ),
    block: ({ section, index, display }) => {
      const block = study.sections[section].blocks[index]
      const count = study.sections[section].blocks.length
      return (
        <div className="relative" {...dropProps((after) => ({ kind: "block", section, index: after ? index + 1 : index }), "block")}>
          {/* The hover line with a "+" in the gap above this block (hidden while dragging) */}
          {!drag && <InsertGap onAdd={(choice) => addAt(section, index, choice)} />}
          {/* The drop line shows for a moved block and for files from Finder alike */}
          <DropLine show={sameSpot(drop, { kind: "block", section, index })} />
          <div className="group/block relative" style={{ opacity: drag?.kind === "block" && drag.section === section && drag.index === index ? 0.35 : 1 }}>
            {/* Left margin: "add below" and the drag handle */}
            {/* right-full + pr-4: the box reaches right up to the block's edge (the padding is
                the visible gap), so the pointer never leaves the block on its way across */}
            <div className={`absolute right-full top-0 flex items-center pr-4 ${showOnBlockHover}`}>
              <AddMenu look="icon" title="Add a block or section below" onAdd={(choice) => addAt(section, index + 1, choice)} />
              <span className="inline-flex cursor-grab p-1" title="Drag to move" style={{ color: "var(--text-4)" }} {...dragProps({ kind: "block", section, index })}><GripVertical className="h-4 w-4" /></span>
            </div>
            {/* Right margin: move, duplicate, options, delete */}
            {/* Same idea on the right: starts at the block's edge, pl-3 is the visible gap */}
            <div className={`absolute right-0 top-0 z-10 flex translate-x-full flex-col pl-3 ${showOnBlockHover}`}>
              <button className={iconButton} disabled={index === 0} onClick={() => moveBlock({ section, index }, { section, index: index - 1 })} aria-label="Move up"><ArrowUp className="h-3.5 w-3.5" /></button>
              <button className={iconButton} disabled={index === count - 1} onClick={() => moveBlock({ section, index }, { section, index: index + 2 })} aria-label="Move down"><ArrowDown className="h-3.5 w-3.5" /></button>
              <button className={iconButton} onClick={() => setBlocks(section, (all) => [...all.slice(0, index + 1), { ...structuredClone(block), id: newId() }, ...all.slice(index + 1)])} aria-label="Duplicate"><Copy className="h-3.5 w-3.5" /></button>
              <BlockOptions block={block} onChange={(next) => setBlocks(section, (all) => all.map((b, j) => (j === index ? next : b)))} />
              <button className={iconButton} onClick={() => setBlocks(section, (all) => all.filter((_, j) => j !== index))} aria-label="Delete"><Trash2 className="h-3.5 w-3.5" /></button>
            </div>
            {display}
          </div>
        </div>
      )
    },
    section: ({ index, display }) => {
      const section = study.sections[index]
      const top = index === 0 ? "top-0" : "top-8" // later headings have a top margin
      return (
        <div {...dropProps((after) => ({ kind: "section", index: after ? index + 1 : index }), "section")}>
          <DropLine show={sameSpot(drop, { kind: "section", index })} />
          <div className="group/section relative" style={{ opacity: drag?.kind === "section" && drag.index === index ? 0.35 : 1 }}>
            <div className={`absolute right-full ${top} pr-2 ${showOnSectionHover}`}>
              <span className="inline-flex cursor-grab p-1" title="Drag to move the whole section" style={{ color: "var(--text-3)" }} {...dragProps({ kind: "section", index })}><GripVertical className="h-5 w-5" /></span>
            </div>
            <div className={`absolute right-0 ${top} z-10 flex items-center gap-1 ${showOnSectionHover}`}>
              <span className="text-[11px]" style={{ color: "var(--text-4)" }} title="The section's anchor: /page#anchor links here (change it in Settings)">#{section.id}</span>
              <button className={iconButton} disabled={index === 0} onClick={() => setSections((all) => reorder(all, index, index - 1))} aria-label="Move section up"><ArrowUp className="h-3.5 w-3.5" /></button>
              <button className={iconButton} disabled={index === study.sections.length - 1} onClick={() => setSections((all) => reorder(all, index, index + 2))} aria-label="Move section down"><ArrowDown className="h-3.5 w-3.5" /></button>
              <button className={iconButton} onClick={() => setSections((all) => all.filter((_, i) => i !== index))} aria-label="Delete section"><Trash2 className="h-3.5 w-3.5" /></button>
            </div>
            {display}
          </div>
        </div>
      )
    },
    sectionEnd: (index) => {
      const end = study.sections[index].blocks.length
      return (
        <div className="mt-2 mb-6" {...dropProps(() => ({ kind: "block", section: index, index: end }), "block")}>
          <DropLine show={sameSpot(drop, { kind: "block", section: index, index: end })} />
          <AddMenu look="chip" title="Add a block or section at the end of this section" onAdd={(choice) => addAt(index, end, choice)} />
        </div>
      )
    },
    afterSections: () => (
      <div {...dropProps(() => ({ kind: "section", index: study.sections.length }), "section")}>
        <DropLine show={sameSpot(drop, { kind: "section", index: study.sections.length })} />
        <button className={`${chip} mt-4`} onClick={() => addSection(study.sections.length, 0)}>
          <Plus className="h-3.5 w-3.5" />Add a section
        </button>
      </div>
    ),
    // Under the left table of contents, where sections are listed: adds one at the end
    navEnd: () => (
      <button className={chip} onClick={() => addSection(study.sections.length, 0)} title="Adds a section at the end; it shows up in this list">
        <Plus className="h-3.5 w-3.5" />Add section
      </button>
    ),
    details: () => (
      <DetailsEditor
        details={study.details ?? []}
        onNewStep={newStep}
        onChange={(details) => change((s) => ({ ...s, details }))}
        onType={(key, details, before, after) => type(`details.${key}`, (s) => ({ ...s, details }), before, after)}
      />
    ),
  }

  // ── Save draft and Push to git ──
  // "Save draft" (the old Publish) writes the real file; "Push to git" sends it to GitHub.
  const unpushed = published !== null && published !== pushed
  const publish = async () => {
    const saved = await api({ action: "save", study }) // make sure the autosave is the very latest
    const result = saved.error ? saved : await api({ action: "publish", id: study.id })
    if (result.error) return setProblem(result.error)
    setPublished(toMarkdown(result.study as CaseStudy))
    setPanel(null)
    setProblem("")
  }
  const push = async () => {
    const result = await api({ action: "push", id: study.id, title: study.pageTitle ?? study.title })
    if (result.error) return setProblem(result.error)
    setPushed(published) // what was pushed is the saved file
    setPushLink(typeof result.url === "string" ? result.url : "")
    setPanel(null)
    setProblem("")
  }
  const discard = async () => {
    if (!confirm(published === null ? "Delete this case study? It was never saved." : "Throw away every change since the last save?")) return
    const result = await api({ action: "discard", id: study.id })
    if (result.error) return setProblem(result.error)
    if (published === null) router.push("/edit")
    else window.location.reload() // load the saved version back in
  }

  const status =
    uploading ? uploading
    : problem || saveState === "error" ? <span style={danger}>{problem || "Couldn't autosave"}</span>
    : saveState === "saving" ? "Autosaving…"
    : unpublished ? (published === null ? "Autosaved, never saved" : "Autosaved, not saved")
    : unpushed ? "Saved, not pushed"
    : pushLink ? <a href={pushLink} target="_blank" rel="noreferrer" className="underline">Pushed: live in about 2 minutes</a>
    : "Saved and pushed"

  return (
    <>
      <CaseStudyView study={study} edit={hooks} />

      {/* ── Floating bar ── */}
      {/* whitespace-nowrap: with Save draft and Push to git the bar got wide enough that labels wrapped */}
      <div data-agent-ignore className="fixed bottom-5 left-1/2 z-[70] flex -translate-x-1/2 items-center gap-2 whitespace-nowrap rounded-xl border px-3 py-2 text-sm shadow-xl" style={{ background: "var(--bg)", borderColor: "var(--border-2)" }}>
        <a href="/edit" className="hover:underline" style={{ color: "var(--text-3)" }}>All case studies</a>
        <span className="max-w-[24rem] truncate px-2 text-xs" style={{ color: "var(--text-3)" }} title={handBuilt ? `The live page is still the hand-built app/${study.id}/page.tsx` : undefined}>
          {status}{handBuilt ? " · live page still hand-built" : ""}
        </span>
        <button className={chip} onClick={undo} disabled={!past.current.length} title="Undo (⌘Z)">Undo</button>
        <button className={chip} onClick={redo} disabled={!future.current.length} title="Redo (⇧⌘Z or Ctrl+Y)">Redo</button>
        <button className={chip} onClick={() => setPanel(panel === "settings" ? null : "settings")}>Settings</button>
        <button className={chip} onClick={() => setPanel(panel === "markdown" ? null : "markdown")}>Markdown</button>
        {/* The draft as visitors will see it, in a new tab (waits for the autosave first) */}
        <button className={chip} onClick={async () => { await api({ action: "save", study }); window.open(`/edit/view/${study.id}`, "_blank") }}>View</button>
        {unpublished && <button className={chip} onClick={discard}>Discard</button>}
        <button className={chip} disabled={!unpublished} onClick={() => setPanel("publish")} title="Writes the case study's file on this Mac (not live yet)">Save draft…</button>
        <button
          className="rounded-md px-3 py-1 text-sm disabled:opacity-40"
          style={{ background: "var(--text)", color: "var(--bg)" }}
          disabled={!unpushed}
          onClick={() => setPanel("push")}
          title={unpublished ? "Pushes the last saved draft: save first to include your newest edits" : "Sends the saved file to GitHub, which puts it live"}
        >
          Push to git…
        </button>
      </div>

      {panel === "settings" && <SettingsSheet study={study} onClose={() => setPanel(null)} onChange={(next) => type("settings", () => next)} onNewStep={newStep} />}
      {panel === "markdown" && (
        <Sheet title={`content/case-studies/${study.id}.md`} onClose={() => setPanel(null)}>
          <pre className="whitespace-pre-wrap text-xs leading-relaxed" style={{ color: "var(--text-2)", fontFamily: "ui-monospace, monospace" }}>{markdown}</pre>
        </Sheet>
      )}
      {panel === "publish" && (
        <Sheet title="Save draft" onClose={() => setPanel(null)}>
          <ChangeReview
            before={published ?? ""}
            after={markdown}
            file={`content/case-studies/${study.id}.md`}
            isNew={published === null}
            note={`Saving writes the file on this Mac. Nothing goes live until you Push to git${handBuilt ? `, and the hand-built app/${study.id}/page.tsx shows instead until it's deleted` : ""}.`}
            action="Save draft"
            busyAction="Saving…"
            onConfirm={publish}
            problem={problem}
          />
        </Sheet>
      )}
      {panel === "push" && (
        <Sheet title="Push to git" onClose={() => setPanel(null)}>
          <ChangeReview
            before={pushed ?? ""}
            after={published ?? ""}
            file={`content/case-studies/${study.id}.md`}
            isNew={pushed === null}
            note={`Sends the saved file, and any images or videos uploaded for this case study, to GitHub's main branch. Vercel then puts it live, in about 2 minutes. Nothing else in this folder goes with it.${unpublished ? " Your newest edits aren't saved yet, so they stay behind: save first to include them." : ""}`}
            action="Push to git"
            busyAction="Pushing…"
            onConfirm={push}
            problem={problem}
          />
        </Sheet>
      )}
    </>
  )
}

// ── Block options (the "…" button beside a block) ────────────────────────────

function BlockOptions({ block, onChange }: { block: Block; onChange: (b: Block) => void }) {
  const [open, setOpen] = useState(false)
  let options: ReactNode = null
  if (block.type === "paragraph") {
    options = block.icon
      ? <button className="text-left underline" onClick={() => { const { icon: _icon, ...rest } = block; onChange(rest) }}>Remove the small icon</button>
      : <button className="text-left underline" onClick={() => onChange({ ...block, icon: { src: "", alt: "", width: 0, height: 0 } })}>Add a small icon beside it</button>
  } else if (block.type === "list") {
    // Unticking removes the flag entirely, so the saved file only says "ordered" when it is
    const setNumbered = (numbered: boolean) => {
      const { ordered: _ordered, ...bulleted } = block
      onChange(numbered ? { ...block, ordered: true } : bulleted)
    }
    options = (
      <label className="flex items-center gap-2">
        <input type="checkbox" checked={block.ordered === true} onChange={(e) => setNumbered(e.target.checked)} />
        Numbered (1, 2, 3) instead of bullets
      </label>
    )
  } else if (block.type === "code") {
    options = <label className="block">Language <input className={field} value={block.language} onChange={(e) => onChange({ ...block, language: e.target.value })} placeholder="ts, python, bash…" /></label>
  } else if (block.type === "custom") {
    options = (
      <label className="block">
        Custom block
        <select className={field} value={block.name} onChange={(e) => onChange({ ...block, name: e.target.value })}>
          <option value="">Pick one…</option>
          {Object.entries(CUSTOM_BLOCKS).map(([name, c]) => <option key={name} value={name}>{c.label}</option>)}
        </select>
        {!Object.keys(CUSTOM_BLOCKS).length && <span className="mt-1 block" style={{ color: "var(--text-4)" }}>None yet: add them in components/case-study-custom-blocks.tsx</span>}
      </label>
    )
  }
  if (!options) return null
  return (
    <span className="relative">
      <button className={iconButton} onClick={() => setOpen((o) => !o)} aria-label="Options"><MoreHorizontal className="h-3.5 w-3.5" /></button>
      {open && (
        <span className="absolute left-full top-0 z-30 ml-1 block w-64 space-y-2 rounded-lg border p-3 text-xs shadow-lg" style={{ background: "var(--bg)", borderColor: "var(--border-2)", color: "var(--text-2)" }} onMouseLeave={() => setOpen(false)}>
          {options}
        </span>
      )}
    </span>
  )
}

// ── Details: labels and lines, edited where they show ────────────────────────

function DetailsEditor({ details, onNewStep, onChange, onType }: {
  details: Detail[]
  onNewStep: () => void
  onChange: (d: Detail[]) => void // a step of its own: moving, deleting or adding a detail
  onType: (key: string, d: Detail[], before: string, after: string) => void // typing in a label or the lines
}) {
  const type = (i: number, field: "label" | "lines", next: Partial<Detail>, before: string, after: string) =>
    onType(`${i}.${field}`, details.map((d, j) => (j === i ? { ...d, ...next } : d)), before, after)
  return (
    <div className="mb-12 rounded-lg border border-dashed p-4" style={{ borderColor: "var(--border-2)" }}>
      <p className="mb-3 text-xs" style={{ color: "var(--text-3)" }}>
        Details, folded on the page. Everything before &ldquo;Overview&rdquo; sits in the left column. One line per row; [links](https://…) and the bold, italic, code and link shortcuts work.
      </p>
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        {details.map((d, i) => (
          <div key={i} className="group/detail relative">
            <input className="section-label mb-1 w-full bg-transparent focus:outline-none" value={d.label} onFocus={onNewStep} onChange={(e) => type(i, "label", { label: e.target.value }, d.label, e.target.value)} placeholder="Label" />
            <DetailLines lines={d.lines} onNewStep={onNewStep} onChange={(lines) => type(i, "lines", { lines }, d.lines.join("\n"), lines.join("\n"))} />
            <div className={`absolute right-0 top-0 flex ${showOnDetailHover}`}>
              <button className={iconButton} disabled={i === 0} onClick={() => onChange(reorder(details, i, i - 1))} aria-label="Move up"><ArrowUp className="h-3 w-3" /></button>
              <button className={iconButton} disabled={i === details.length - 1} onClick={() => onChange(reorder(details, i, i + 2))} aria-label="Move down"><ArrowDown className="h-3 w-3" /></button>
              <button className={iconButton} onClick={() => onChange(details.filter((_, j) => j !== i))} aria-label="Delete"><Trash2 className="h-3 w-3" /></button>
            </div>
          </div>
        ))}
      </div>
      <button className={`${chip} mt-3`} onClick={() => onChange([...details, { label: "", lines: [""] }])}><Plus className="h-3.5 w-3.5" />Add a detail</button>
    </div>
  )
}

/** One detail's lines, one per row, with the formatting shortcuts (they're drawn formatted on the page) */
function DetailLines({ lines, onNewStep, onChange }: { lines: string[]; onNewStep: () => void; onChange: (lines: string[]) => void }) {
  const formatting = formattingHandlers((text) => onChange(text.split("\n")))
  return (
    <textarea
      className={`${field} resize-none`}
      rows={Math.max(1, lines.length)}
      value={lines.join("\n")}
      onFocus={onNewStep}
      onChange={(e) => onChange(e.target.value.split("\n"))}
      onKeyDown={formatting.onKeyDown}
      onPaste={formatting.onPaste}
    />
  )
}

// ── Side sheets: settings, the Markdown file, publishing ─────────────────────

function Sheet({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  return (
    <aside data-agent-ignore className="fixed bottom-20 right-5 top-5 z-[75] flex w-[440px] flex-col rounded-xl border shadow-2xl" style={{ background: "var(--bg)", borderColor: "var(--border-2)" }}>
      <div className="flex items-center justify-between border-b px-4 py-3" style={{ borderColor: "var(--border-2)" }}>
        <span className="truncate text-sm">{title}</span>
        <button className={iconButton} onClick={onClose} aria-label="Close"><X className="h-4 w-4" /></button>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto p-4">{children}</div>
    </aside>
  )
}

function SettingsSheet({ study, onChange, onNewStep, onClose }: { study: CaseStudy; onChange: (s: CaseStudy) => void; onNewStep: () => void; onClose: () => void }) {
  const links = study.titleLinks ?? []
  const setLinks = (next: typeof links) => onChange({ ...study, titleLinks: next })
  const label = (text: string) => <span className="mb-1 block text-xs" style={{ color: "var(--text-3)" }}>{text}</span>
  return (
    <Sheet title="Page settings" onClose={onClose}>
      {/* Clicking into another field (focus moves inside, so it bubbles here) starts a new undo step */}
      <div className="space-y-5 text-sm" onFocus={onNewStep}>
        <label className="block">
          {label("Browser tab title (leave empty to use the page's heading)")}
          <input className={field} value={study.pageTitle ?? ""} placeholder={study.title} onChange={(e) => onChange({ ...study, pageTitle: e.target.value || undefined })} />
        </label>
        <label className="flex items-center gap-2">
          <input type="checkbox" checked={study.noindex === true} onChange={(e) => onChange({ ...study, noindex: e.target.checked || undefined })} />
          Hide from search engines (while it's unfinished)
        </label>
        <label className="block">
          {label("Description, for search results and link previews")}
          <textarea className={`${field} resize-none`} rows={3} value={study.description ?? ""} onChange={(e) => onChange({ ...study, description: e.target.value })} />
        </label>
        <div>
          {label("Icons beside the title (a github.com link gets the GitHub icon)")}
          <div className="space-y-1.5">
            {links.map((l, i) => (
              <div key={i} className="flex gap-1.5">
                <input className={field} placeholder="Label" value={l.label} onChange={(e) => setLinks(links.map((x, j) => (j === i ? { ...x, label: e.target.value } : x)))} />
                <input className={field} placeholder="https://…" value={l.href} onChange={(e) => setLinks(links.map((x, j) => (j === i ? { ...x, href: e.target.value } : x)))} />
                <button className={iconButton} onClick={() => setLinks(links.filter((_, j) => j !== i))} aria-label="Remove"><X className="h-4 w-4" /></button>
              </div>
            ))}
            <button className="text-xs underline" style={{ color: "var(--text-3)" }} onClick={() => setLinks([...links, { label: "", href: "" }])}>Add a link</button>
          </div>
        </div>
        <div className="grid grid-cols-[1fr_1fr] gap-2">
          <label className="block">
            {label("Logo beside the title (a file in /public)")}
            <input className={field} placeholder="/images/projects/…/logo.png" value={study.logo?.src ?? ""} onChange={(e) => onChange({ ...study, logo: e.target.value ? { src: e.target.value, alt: study.logo?.alt ?? "", width: 0, height: 0 } : undefined })} />
          </label>
          <label className="block">
            {label("Logo description")}
            <input className={field} value={study.logo?.alt ?? ""} disabled={!study.logo} onChange={(e) => study.logo && onChange({ ...study, logo: { ...study.logo, alt: e.target.value } })} />
          </label>
        </div>
        <label className="block">
          {label("Banner shape")}
          <select className={field} value={study.heroAspect ?? ""} onChange={(e) => onChange({ ...study, heroAspect: e.target.value || undefined })}>
            <option value="">Whole image, uncropped</option>
            <option value="16/9">Cropped to 16:9</option>
            <option value="4/3">Cropped to 4:3</option>
            {study.heroAspect && !["16/9", "4/3"].includes(study.heroAspect) && <option value={study.heroAspect}>Cropped to {study.heroAspect}</option>}
          </select>
        </label>
        <label className="block">
          {label("Custom block between the banner and the details")}
          <select className={field} value={study.belowBanner ?? ""} onChange={(e) => onChange({ ...study, belowBanner: e.target.value || undefined })}>
            <option value="">None</option>
            {Object.entries(CUSTOM_BLOCKS).map(([name, c]) => <option key={name} value={name}>{c.label}</option>)}
          </select>
        </label>
        <label className="block">
          {label("Hand-coded banner instead of an image or video (a custom block)")}
          <select className={field} value={study.heroCustom ?? ""} onChange={(e) => onChange({ ...study, heroCustom: e.target.value || undefined })}>
            <option value="">None: use the banner image or video</option>
            {Object.entries(CUSTOM_BLOCKS).map(([name, c]) => <option key={name} value={name}>{c.label}</option>)}
          </select>
        </label>
        <div>
          {label("Section anchors (the #part of a link to a section). Only change one if nothing links to it yet.")}
          <div className="space-y-1">
            {study.sections.map((s, i) => (
              <div key={i} className="flex items-center gap-2">
                <span className="w-32 truncate text-xs" style={{ color: "var(--text-3)" }}>{s.title}</span>
                <input className={field} value={s.id} onChange={(e) => onChange({ ...study, sections: study.sections.map((x, j) => (j === i ? { ...x, id: slugify(e.target.value) || x.id } : x)) })} />
              </div>
            ))}
          </div>
        </div>
      </div>
    </Sheet>
  )
}

/** What a step will change in the file, as a diff, with a button to go ahead. Used by both Save draft and Push to git. */
function ChangeReview({ before, after, file, isNew, note, action, busyAction, onConfirm, problem }: {
  before: string
  after: string
  file: string
  isNew: boolean
  note: string
  action: string
  busyAction: string
  onConfirm: () => Promise<void>
  problem: string
}) {
  const lines = useMemo(() => diffLines(before, after), [before, after])
  const added = lines.filter((l) => l.kind === "+").length
  const removed = lines.filter((l) => l.kind === "-").length
  const [busy, setBusy] = useState(false)
  // Show changed lines with two unchanged ones around each, like `git diff`
  const near = new Set<number>()
  lines.forEach((l, i) => {
    if (l.kind !== " ") for (let k = i - 2; k <= i + 2; k++) near.add(k)
  })
  return (
    <div className="space-y-4 text-sm">
      <p style={{ color: "var(--text-2)" }}>
        {isNew ? `Creates ${file}.` : `Changes ${file}: ${added} line${added === 1 ? "" : "s"} added, ${removed} removed.`} {note}
      </p>
      <pre className="overflow-x-auto rounded-lg border p-2 text-[11px] leading-relaxed" style={{ borderColor: "var(--border-2)", fontFamily: "ui-monospace, monospace" }}>
        {lines.map((l, i) =>
          near.has(i) ? (
            <div key={i} data-diff={l.kind === "+" ? "added" : l.kind === "-" ? "removed" : "same"} style={{ color: l.kind === " " ? "var(--text-3)" : l.kind === "+" ? "var(--text)" : "var(--text-4)", background: l.kind === "+" ? "var(--surface-hover)" : undefined, textDecoration: l.kind === "-" ? "line-through" : undefined }}>
              {l.kind} {l.line || " "}
            </div>
          ) : near.has(i - 1) ? <div key={i} style={{ color: "var(--text-4)" }}>  …</div> : null,
        )}
      </pre>
      {problem && <p style={danger}>{problem}</p>}
      <button className="rounded-md px-3 py-1.5 text-sm" style={{ background: "var(--text)", color: "var(--bg)" }} disabled={busy} onClick={async () => { setBusy(true); await onConfirm(); setBusy(false) }}>
        {busy ? busyAction : action}
      </button>
    </div>
  )
}

// ── New case study (on the editor's start page) ──────────────────────────────

export function NewCaseStudyForm() {
  const router = useRouter()
  const [title, setTitle] = useState("")
  const [id, setId] = useState("")
  const [idTouched, setIdTouched] = useState(false) // stop following the title once the address is typed by hand
  const [problem, setProblem] = useState("")
  const create = async (e: React.FormEvent) => {
    e.preventDefault()
    setProblem("")
    const result = await api({ action: "create", id, title })
    if (result.error) return setProblem(result.error)
    router.push(`/edit/${id}`)
  }
  return (
    <form onSubmit={create} className="rounded-xl border p-4" style={{ borderColor: "var(--border-2)" }}>
      <p className="section-label mb-3">New case study</p>
      <div className="grid grid-cols-[1.4fr_1fr_auto] items-end gap-2">
        <label className="block">
          <span className="mb-1 block text-xs" style={{ color: "var(--text-3)" }}>Title</span>
          <input className={field} value={title} onChange={(e) => { setTitle(e.target.value); if (!idTouched) setId(slugify(e.target.value)) }} />
        </label>
        <label className="block">
          <span className="mb-1 block text-xs" style={{ color: "var(--text-3)" }}>Address {id ? `/${id}` : ""}</span>
          <input className={field} value={id} onChange={(e) => { setIdTouched(true); setId(slugify(e.target.value)) }} />
        </label>
        <button className="rounded-md px-3 py-1.5 text-sm disabled:opacity-40" style={{ background: "var(--text)", color: "var(--bg)" }} disabled={!title || !id}>Create draft</button>
      </div>
      {problem && <p className="mt-2 text-xs" style={danger}>{problem}</p>}
    </form>
  )
}
