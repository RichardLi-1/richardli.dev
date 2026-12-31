// Inline formatting in case study text: the pattern the page reads it with, and the editor's
// formatting shortcuts (⌘B bold, ⌘I italic, ⌘E code, ⌘K link, and pasting an address over
// selected text), which add or take away the Markdown markers around the selected text.
// No React or browser code here, so it can be tested on its own (lib/markdown-format.test.ts).
// The page draws the text with components/case-study-inline.tsx; the editor wires the
// shortcuts to its text boxes in components/case-study-editor.tsx.

/**
 * ***bold italic***, **bold**, *italic*, `code`, [label](address), or a backslash-escaped
 * character (\*). Longest marker first, so "***" is never read as bold plus a stray "*", and
 * "**" never as two italics. Groups, in order: bold italic, bold, italic, code, link label,
 * link address, escaped character.
 * 📖 Learn: regex alternation, capture groups, String.prototype.matchAll
 */
export const INLINE = /\*\*\*([^*\s][^*]*?)\*\*\*|\*\*(.+?)\*\*|\*([^*\s][^*]*?)\*|`([^`]+)`|\[([^\]]+)\]\(([^)\s]+)\)|\\([\\`*[\]()_#>!-])/g

export type Format = "bold" | "italic" | "code"
type RunKind = "boldItalic" | "bold" | "italic" | "code" | "link"

/**
 * One formatted piece of the text. Positions count characters from the start of the whole
 * text: `start`/`end` include the markers, `innerStart`/`innerEnd` are just the text inside
 * them (for a link, its label). A link also keeps where its address is.
 */
interface Run {
  kind: RunKind
  start: number
  end: number
  innerStart: number
  innerEnd: number
  hrefStart?: number
  hrefEnd?: number
}

/** The new text, and what to select in it afterwards. */
export interface FormatResult {
  text: string
  start: number
  end: number
}

/** The markers each kind of run is written with */
const KIND_MARKS: Record<Exclude<RunKind, "link">, string> = { boldItalic: "***", bold: "**", italic: "*", code: "`" }
/** The marker each shortcut adds or takes away */
const FORMAT_MARKS: Record<Format, string> = { bold: "**", italic: "*", code: "`" }

/** True if a run of this kind shows this format: bold italic counts as both bold and italic. */
function hasFormat(kind: RunKind, format: Format): boolean {
  if (format === "bold") return kind === "bold" || kind === "boldItalic"
  if (format === "italic") return kind === "italic" || kind === "boldItalic"
  return kind === "code"
}

/**
 * Every formatted run in the text, read the same way the page reads it, including runs inside
 * other runs (bold inside a link's label, code inside bold): those are read again inside, as
 * the page does. `offset` is where `text` starts inside the whole text.
 */
export function findRuns(text: string, offset = 0): Run[] {
  const runs: Run[] = []
  for (const m of text.matchAll(INLINE)) {
    const start = offset + (m.index ?? 0)
    const end = start + m[0].length
    const [, boldItalic, bold, italic, code, label] = m
    let run: Run | null = null
    if (boldItalic !== undefined) run = { kind: "boldItalic", start, end, innerStart: start + 3, innerEnd: end - 3 }
    else if (bold !== undefined) run = { kind: "bold", start, end, innerStart: start + 2, innerEnd: end - 2 }
    else if (italic !== undefined) run = { kind: "italic", start, end, innerStart: start + 1, innerEnd: end - 1 }
    else if (code !== undefined) run = { kind: "code", start, end, innerStart: start + 1, innerEnd: end - 1 }
    else if (label !== undefined) {
      // "[" + label + "](" + address + ")"
      const innerStart = start + 1
      const innerEnd = innerStart + label.length
      run = { kind: "link", start, end, innerStart, innerEnd, hrefStart: innerEnd + 2, hrefEnd: end - 1 }
    }
    if (!run) continue // an escaped character
    runs.push(run)
    // Code is drawn exactly as written, so there's nothing formatted inside it
    if (run.kind !== "code") runs.push(...findRuns(text.slice(run.innerStart - offset, run.innerEnd - offset), run.innerStart))
  }
  return runs
}

/** The smallest of these runs: the one formatted most closely around the selection. */
function innermost(runs: Run[]): Run | undefined {
  return runs.reduce<Run | undefined>((best, r) => (!best || r.end - r.start < best.end - best.start ? r : best), undefined)
}

/** Moves the selection's edges in past any spaces: "**word **" isn't valid Markdown, "**word** " is. */
function trimSelection(text: string, start: number, end: number): [number, number] {
  let s = start
  let e = end
  while (s < e && /\s/.test(text[s])) s++
  while (e > s && /\s/.test(text[e - 1])) e--
  return [s, e]
}

/** How many "*" there are in a row just before `at`, and just after it. */
function starsAround(text: string, at: number): [number, number] {
  let before = 0
  while (text[at - 1 - before] === "*") before++
  let after = 0
  while (text[at + after] === "*") after++
  return [before, after]
}

/** Wraps `piece` in `mark`, leaving any spaces at its edges outside the markers. */
function wrapKeepingSpaces(piece: string, mark: string): string {
  if (!piece.trim() || !mark) return piece
  const leading = piece.match(/^\s*/)![0]
  const trailing = piece.match(/\s*$/)![0]
  return leading + mark + piece.trim() + mark + trailing
}

/**
 * Takes `format` away from the selected part of `run`. The text before and after the selection
 * keeps the run's full formatting; the selected part keeps whatever else the run had (taking
 * bold away from ***bold italic*** leaves it *italic*). With nothing selected, the whole run.
 */
function unwrap(text: string, run: Run, start: number, end: number, format: Format): FormatResult {
  const outer = KIND_MARKS[run.kind as Exclude<RunKind, "link">]
  const rest = outer.slice(FORMAT_MARKS[format].length) // "***" without bold's "**" is italic's "*"
  const [a, b] = start === end ? [run.innerStart, run.innerEnd] : [start, end]
  const left = wrapKeepingSpaces(text.slice(run.innerStart, a), outer)
  const middle = text.slice(a, b)
  const right = wrapKeepingSpaces(text.slice(b, run.innerEnd), outer)
  const replaced = left + rest + middle + rest + right
  const middleStart = run.start + left.length + rest.length
  return {
    text: text.slice(0, run.start) + replaced + text.slice(run.end),
    start: middleStart,
    end: middleStart + middle.length,
  }
}

/** The run of this format the selection sits inside (or is exactly, markers included), if any. */
function formatRunAt(runs: Run[], start: number, end: number, format: Format): Run | undefined {
  return innermost(runs.filter((r) => hasFormat(r.kind, format) && r.innerStart <= start && end <= r.innerEnd))
}

/** Bold, italic or code on a selection within one line. See toggleFormat. */
function toggleInLine(text: string, start: number, end: number, format: Format): FormatResult | null {
  const mark = FORMAT_MARKS[format]
  let [s, e] = [start, end]
  if (s < e) {
    ;[s, e] = trimSelection(text, s, e)
    if (s === e) return null // only spaces were selected
  }
  const runs = findRuns(text)

  // The selection is a whole run of this format, markers included ("**word**"): work on the
  // text inside it, so the next step finds the run and takes the format away
  const whole = runs.find((r) => r.start === s && r.end === e && hasFormat(r.kind, format))
  if (whole) [s, e] = [whole.innerStart, whole.innerEnd]

  // Inside code, markers would show as plain "*" characters
  const inCode = runs.some((r) => r.kind === "code" && r.innerStart <= s && e <= r.innerEnd)
  if (inCode && format !== "code") return null

  // Bold or italic on selected text, however it overlaps what's already formatted
  if (format !== "code" && s < e) return restyle(text, s, e, format)

  // Already formatted this way: take it away
  const run = formatRunAt(runs, s, e, format)
  if (run) return unwrap(text, run, s, e, format)

  // Nothing selected, between empty markers (from pressing the same shortcut a moment ago,
  // "**|**"): take the markers away again
  if (s === e) {
    if (format === "code") {
      if (text[s - 1] === "`" && text[s] === "`" && text[s - 2] !== "`" && text[s + 1] !== "`") {
        return { text: text.slice(0, s - 1) + text.slice(s + 1), start: s - 1, end: s - 1 }
      }
    } else {
      const [before, after] = starsAround(text, s)
      // 1 star on each side is italic, 2 bold, 3 bold italic
      const kind: RunKind | null = before === after ? ({ 1: "italic", 2: "bold", 3: "boldItalic" } as const)[before as 1 | 2 | 3] ?? null : null
      if (kind && hasFormat(kind, format)) {
        const n = mark.length
        return { text: text.slice(0, s - n) + text.slice(s + n), start: s - n, end: s - n }
      }
    }
  }

  // Code can't hold a "`" (the page ends the code at the first one)
  if (format === "code" && text.slice(s, e).includes("`")) return null

  // The cursor inside bold text, adding italic (or inside italic, adding bold): split the run at
  // the cursor and put ***|*** between the halves, ready to type bold italic. Just adding "*"
  // markers would put them right against "**", which the page can't tell apart: it reads
  // **a *b*** as bold "a *b" followed by a stray "*".
  const host = innermost(runs.filter((r) => r.innerStart <= s && e <= r.innerEnd))
  if (format !== "code" && host && (host.kind === "bold" || host.kind === "italic")) {
    const outer = KIND_MARKS[host.kind]
    const left = wrapKeepingSpaces(text.slice(host.innerStart, s), outer)
    const middle = text.slice(s, e)
    const right = wrapKeepingSpaces(text.slice(e, host.innerEnd), outer)
    const middleStart = host.start + left.length + 3
    return {
      text: text.slice(0, host.start) + left + "***" + middle + "***" + right + text.slice(host.end),
      start: middleStart,
      end: middleStart + middle.length,
    }
  }

  // Add the markers, and keep the text inside them selected, so pressing the same shortcut
  // again takes them away and another one (⌘I after ⌘B) formats the same words
  const out = text.slice(0, s) + mark + text.slice(s, e) + mark + text.slice(e)
  return selectInside(out, s + mark.length, e + mark.length)
}

/**
 * Moves the selection in past any markers it still covers. Selecting "**word**" and pressing ⌘I
 * gives "***word***": the selection should then be "word", not "**word**", or the next
 * shortcut would see a selection that starts outside the run and add more stars. Only past
 * stars: a selected `code` keeps its backticks, so ⌘B can still take bold away around it.
 */
function selectInside(text: string, start: number, end: number): FormatResult {
  let [s, e] = [start, end]
  for (const run of findRuns(text)) {
    const stars = run.kind === "bold" || run.kind === "italic" || run.kind === "boldItalic"
    // The selection covers the words inside plus some or all of the markers on each side
    const coversMarkers = run.start <= s && s <= run.innerStart && run.innerEnd <= e && e <= run.end
    if (stars && coversMarkers) [s, e] = [run.innerStart, run.innerEnd]
  }
  return { text, start: s, end: e }
}

// ── Bold and italic on selected text ──
// Selected text can overlap what's already formatted in any way: inside a bold run, around one,
// half in and half out ("**What goes in?** What is the input?", italicised whole). Rather than a
// rule for each case, the stretch around the selection is read into characters that each know
// whether they're bold and italic, the selected ones are changed, and the stretch is written back
// with one pair of markers per stretch of the same style.

/** One character, or a piece kept whole (code, a link, an escaped character), with its style. */
interface Token {
  text: string
  start: number // where it is in the whole text
  end: number
  bold: boolean
  italic: boolean
  space: boolean
}

/**
 * text[from, to) as tokens, read with the page's pattern. Bold and italic runs are opened up and
 * their characters marked bold or italic. Code, links and escaped characters stay whole: they can
 * be made bold or italic as a whole, but nothing inside them is changed.
 */
function tokenize(text: string, from: number, to: number, bold = false, italic = false): Token[] {
  const tokens: Token[] = []
  const part = text.slice(from, to)
  const plain = (a: number, b: number) => {
    for (let i = a; i < b; i++) tokens.push({ text: part[i], start: from + i, end: from + i + 1, bold, italic, space: /\s/.test(part[i]) })
  }
  let last = 0
  for (const m of part.matchAll(INLINE)) {
    const at = m.index ?? 0
    plain(last, at)
    const start = from + at
    const end = start + m[0].length
    const [, boldItalic, boldText, italicText] = m
    if (boldItalic !== undefined) tokens.push(...tokenize(text, start + 3, end - 3, true, true))
    else if (boldText !== undefined) tokens.push(...tokenize(text, start + 2, end - 2, true, italic))
    else if (italicText !== undefined) tokens.push(...tokenize(text, start + 1, end - 1, bold, true))
    else tokens.push({ text: m[0], start, end, bold, italic, space: false })
    last = at + m[0].length
  }
  plain(last, part.length)
  return tokens
}

/**
 * The stretch of text to rewrite: the selection, widened to take in every formatted run it
 * touches, so no run is cut in half. It stays within the selection's line, or within a link's
 * text if the selection is inside one (the link itself isn't rewritten).
 */
function stretchAround(text: string, s: number, e: number): [number, number] {
  const runs = findRuns(text)
  const label = innermost(runs.filter((r) => r.kind === "link" && r.innerStart <= s && e <= r.innerEnd))
  const lineEnd = text.indexOf("\n", e)
  const [from, to] = label ? [label.innerStart, label.innerEnd] : [text.lastIndexOf("\n", s - 1) + 1, lineEnd === -1 ? text.length : lineEnd]
  // The runs directly in that line (or link text), not the ones inside other runs
  const inside = runs.filter((r) => from <= r.start && r.end <= to)
  const top = inside.filter((r) => !inside.some((o) => o !== r && o.start <= r.start && r.end <= o.end))
  let [a, b] = [s, e]
  for (const r of top) {
    if (r.start < e && s < r.end) {
      a = Math.min(a, r.start)
      b = Math.max(b, r.end)
    }
  }
  return [a, b]
}

/** The marker for a style: *** for bold italic, ** for bold, * for italic, nothing for plain. */
const marksFor = (t: Token) => (t.bold && t.italic ? "***" : t.bold ? "**" : t.italic ? "*" : "")

/**
 * Writes tokens back as Markdown, one pair of markers per stretch of the same style. A space
 * between two words of the same style is part of their stretch; a space at its edge is left
 * outside the markers. `at` is where each token's text starts in the result.
 */
function writeTokens(tokens: Token[]): { out: string; at: number[] } {
  const marks = tokens.map((t, i) => {
    if (!t.space) return marksFor(t)
    let before = i - 1
    while (before >= 0 && tokens[before].space) before--
    let after = i + 1
    while (after < tokens.length && tokens[after].space) after++
    const prev = tokens[before]
    const next = tokens[after]
    return prev && next && marksFor(prev) === marksFor(next) ? marksFor(prev) : ""
  })
  let out = ""
  let open = "" // the markers of the stretch being written
  const at: number[] = []
  tokens.forEach((t, i) => {
    if (marks[i] !== open) {
      out += open + marks[i] // close the last stretch, open the next (the same marker does both)
      open = marks[i]
    }
    at.push(out.length)
    out += t.text
  })
  return { out: out + open, at }
}

/** Every word in the selection already has this format. */
function hasFormatThroughout(text: string, s: number, e: number, format: "bold" | "italic"): boolean {
  const [a, b] = stretchAround(text, s, e)
  const words = tokenize(text, a, b).filter((t) => t.start < e && s < t.end && !t.space)
  return words.length > 0 && words.every((t) => t[format])
}

/**
 * Bold or italic on selected text: taken away if every selected word has it, added otherwise.
 * The selection stays on the same words.
 */
function restyle(text: string, s: number, e: number, format: "bold" | "italic"): FormatResult {
  const [a, b] = stretchAround(text, s, e)
  const tokens = tokenize(text, a, b)
  const selected = (t: Token) => t.start < e && s < t.end
  const words = tokens.filter((t) => selected(t) && !t.space)
  const takeAway = words.every((t) => t[format])
  for (const t of tokens) if (selected(t)) t[format] = !takeAway
  const { out, at } = writeTokens(tokens)
  const first = tokens.indexOf(words[0])
  const last = tokens.indexOf(words[words.length - 1])
  return { text: text.slice(0, a) + out + text.slice(b), start: a + at[first], end: a + at[last] + tokens[last].text.length }
}

/**
 * ⌘B, ⌘I and ⌘E: adds bold, italic or code around the selection, or takes it away if the
 * selection already has it.
 * - Nothing selected: adds an empty pair of markers with the cursor between them, ready to
 *   type; pressing the shortcut again right away takes them away. With the cursor inside
 *   formatted text, takes the format away from that whole run.
 * - Part of a formatted run selected: only that part loses the format.
 * - Spaces at the edges of the selection stay outside the markers.
 * - Across several lines (a list): line by line, since the page never reads a run across a
 *   line break. If every line already has the format it's taken away from all of them,
 *   otherwise it's added to the lines that don't have it.
 * Returns null when there's nothing it can do (only spaces selected, bold inside code, a "`"
 * inside new code).
 */
export function toggleFormat(text: string, start: number, end: number, format: Format): FormatResult | null {
  if (!text.slice(start, end).includes("\n")) return toggleInLine(text, start, end, format)

  // Each line's selected part, without the lines that are empty or only spaces
  const lines: [number, number][] = []
  let lineStart = start
  for (const piece of text.slice(start, end).split("\n")) {
    const [s, e] = trimSelection(text, lineStart, lineStart + piece.length)
    if (s < e) lines.push([s, e])
    lineStart += piece.length + 1 // + 1 for the "\n"
  }
  if (!lines.length) return null
  const runs = findRuns(text)
  const formatted = ([s, e]: [number, number]) =>
    format === "code"
      ? !!formatRunAt(runs, s, e, format) || runs.some((r) => r.start === s && r.end === e && hasFormat(r.kind, format))
      : hasFormatThroughout(text, s, e, format)
  const takeAway = lines.every(formatted)

  // From the last line to the first, so each change leaves the earlier positions where they were
  let out = text
  for (const [s, e] of [...lines].reverse()) {
    if (takeAway || !formatted([s, e])) out = toggleInLine(out, s, e, format)?.text ?? out
  }
  if (out === text) return null
  // Keep the same lines selected: they start in the same place and end later or earlier
  return { text: out, start, end: end + (out.length - text.length) }
}

/** An address a link can point to: https://…, http://…, mailto:… or a page on this site (/…). */
export function looksLikeAddress(value: string): boolean {
  return /^(https?:\/\/|mailto:|\/)\S+$/.test(value)
}

/**
 * ⌘K: makes the selection a link, or takes a link away.
 * - Text selected: [text](url), with "url" selected so the address can be pasted straight over it.
 * - An address selected: [text](address), with "text" selected to type over.
 * - Nothing selected: [text](url), with "text" selected.
 * - Inside a link (its label or its address): the link goes and its text stays, selected.
 * Returns null across several lines, or inside code.
 */
export function toggleLink(text: string, start: number, end: number): FormatResult | null {
  if (text.slice(start, end).includes("\n")) return null
  let [s, e] = [start, end]
  if (s < e) {
    ;[s, e] = trimSelection(text, s, e)
    if (s === e) return null
  }
  const runs = findRuns(text)
  // Inside the link means between its "[" and ")": a cursor just before or after it is outside
  const link = innermost(runs.filter((r) => r.kind === "link" && (s === e ? r.start < s && s < r.end : r.start <= s && e <= r.end)))
  if (link) {
    const label = text.slice(link.innerStart, link.innerEnd)
    return { text: text.slice(0, link.start) + label + text.slice(link.end), start: link.start, end: link.start + label.length }
  }
  if (runs.some((r) => r.kind === "code" && r.innerStart <= s && e <= r.innerEnd)) return null

  const selected = text.slice(s, e)
  if (looksLikeAddress(selected)) {
    const inserted = `[text](${selected})`
    return { text: text.slice(0, s) + inserted + text.slice(e), start: s + 1, end: s + 5 }
  }
  const label = selected || "text"
  const inserted = `[${label}](url)`
  const urlStart = s + label.length + 3 // past "[" + label + "]("
  return selected
    ? { text: text.slice(0, s) + inserted + text.slice(e), start: urlStart, end: urlStart + 3 }
    : { text: text.slice(0, s) + inserted + text.slice(e), start: s + 1, end: s + 1 + label.length }
}

/**
 * Pasting an address while text is selected makes that text a link to it, as in GitHub, Notion
 * and Slack. Returns null to let the paste happen normally: when nothing (or several lines) is
 * selected, when the paste isn't a single address, when the selection is an address itself
 * (then the paste is replacing it), or when it's inside a link or code.
 */
export function pasteLink(text: string, start: number, end: number, pasted: string): FormatResult | null {
  const address = pasted.trim()
  if (start === end || !looksLikeAddress(address) || text.slice(start, end).includes("\n")) return null
  const [s, e] = trimSelection(text, start, end)
  if (s === e) return null
  const selected = text.slice(s, e)
  if (looksLikeAddress(selected)) return null
  const runs = findRuns(text)
  if (runs.some((r) => (r.kind === "link" && r.start <= s && e <= r.end) || (r.kind === "code" && r.innerStart <= s && e <= r.innerEnd))) return null
  const inserted = `[${selected}](${address})`
  const after = s + inserted.length // the cursor goes after the new link, as after any paste
  return { text: text.slice(0, s) + inserted + text.slice(e), start: after, end: after }
}

/**
 * The part of the text that changed between `before` and `after`: everything else is the same
 * at the start and the end. The editor replaces only this part, as one step the text box's
 * own undo (⌘Z) can take back.
 */
export function changedPart(before: string, after: string): { from: number; to: number; insert: string } {
  let from = 0
  while (from < before.length && from < after.length && before[from] === after[from]) from++
  let fromEnd = 0
  while (
    fromEnd < before.length - from &&
    fromEnd < after.length - from &&
    before[before.length - 1 - fromEnd] === after[after.length - 1 - fromEnd]
  )
    fromEnd++
  return { from, to: before.length - fromEnd, insert: after.slice(from, after.length - fromEnd) }
}

/**
 * For each character the page shows of this text (bold, italic and code markers hidden, a link
 * shown as just its label, "\*" shown as "*"), where that character is in the text as written.
 * One more entry at the end, for a cursor after the last character. The editor uses it to open
 * a text box with the cursor, or the selection, exactly where you clicked or dragged on the
 * shown text. Example: "a **b**" shows "a b", and the shown "b" (index 2) is written at index 4.
 */
export function shownToSource(text: string): number[] {
  const map: number[] = []
  // Reads text[from, to) the way the page does, adding each shown character's written position
  const walk = (from: number, to: number) => {
    const part = text.slice(from, to)
    let last = 0
    for (const m of part.matchAll(INLINE)) {
      const at = m.index ?? 0
      for (let i = last; i < at; i++) map.push(from + i) // plain text before this run
      const start = from + at
      const end = start + m[0].length
      const [, boldItalic, bold, italic, code, label, , escaped] = m
      if (boldItalic !== undefined) walk(start + 3, end - 3)
      else if (bold !== undefined) walk(start + 2, end - 2)
      else if (italic !== undefined) walk(start + 1, end - 1)
      else if (code !== undefined) for (let i = start + 1; i < end - 1; i++) map.push(i) // code is shown exactly as written
      else if (label !== undefined) walk(start + 1, start + 1 + label.length) // the address isn't shown
      else if (escaped !== undefined) map.push(start + 1) // "\*" shows the "*"
      last = at + m[0].length
    }
    for (let i = last; i < part.length; i++) map.push(from + i)
  }
  walk(0, text.length)
  map.push(text.length)
  return map
}

/**
 * Where a position in the shown text is in the text as written. `side` matters next to hidden
 * markers: "start" (where a selection starts) is at the next shown character, past any markers
 * before it; "end" (where a selection ends, or a cursor) stays with the character before it, so
 * a cursor just after a bold word sits inside the bold, before its closing "**", as if you'd just
 * typed that word. Positions past the end of the shown text count as the end.
 */
export function shownPositionToSource(text: string, shown: number, side: "start" | "end"): number {
  const map = shownToSource(text)
  const i = Math.max(0, Math.min(shown, map.length - 1)) // map.length - 1 characters are shown
  if (side === "start") return map[i]
  return i === 0 ? map[0] : map[i - 1] + 1
}

/** A selection of the shown text (end just past its last character) in the text as written. A cursor (start === end) uses "end" for both. */
export function shownSelectionToSource(text: string, start: number, end: number): [number, number] {
  if (start >= end) {
    const at = shownPositionToSource(text, start, "end")
    return [at, at]
  }
  return [shownPositionToSource(text, start, "start"), shownPositionToSource(text, end, "end")]
}
