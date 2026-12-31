import { describe, expect, it } from "vitest"
import { changedPart, findRuns, pasteLink, shownSelectionToSource, shownToSource, toggleFormat, toggleLink, type Format, type FormatResult } from "./markdown-format"

// In these tests «…» marks the selected text and | marks the cursor (nothing selected), in the
// text before a shortcut and in the expected result. « » and | don't occur in the examples.

/** "a «b» c" → the text "a b c" with "b" selected; "a | c" → "a  c" with the cursor there. */
function read(marked: string): [string, number, number] {
  const cursor = marked.indexOf("|")
  if (cursor !== -1) return [marked.replace("|", ""), cursor, cursor]
  const start = marked.indexOf("«")
  const end = marked.indexOf("»") - 1
  return [marked.replace("«", "").replace("»", ""), start, end]
}

/** The result written the same way, or null when the shortcut does nothing. */
function write(result: FormatResult | null): string | null {
  if (!result) return null
  const { text, start, end } = result
  if (start === end) return text.slice(0, start) + "|" + text.slice(start)
  return text.slice(0, start) + "«" + text.slice(start, end) + "»" + text.slice(end)
}

const format = (marked: string, f: Format) => write(toggleFormat(...read(marked), f))
const link = (marked: string) => write(toggleLink(...read(marked)))
const paste = (marked: string, pasted: string) => write(pasteLink(...read(marked), pasted))

describe("⌘B, ⌘I, ⌘E", () => {
  it("wraps the selection and keeps it selected", () => {
    expect(format("make it «bold»", "bold")).toBe("make it **«bold»**")
    expect(format("make it «lean»", "italic")).toBe("make it *«lean»*")
    expect(format("run «npm test» now", "code")).toBe("run `«npm test»` now")
  })

  it("takes the format away when pressed again", () => {
    expect(format("make it **«bold»**", "bold")).toBe("make it «bold»")
    expect(format("make it *«lean»*", "italic")).toBe("make it «lean»")
    expect(format("run `«npm test»` now", "code")).toBe("run «npm test» now")
  })

  it("takes it away when the markers are selected too", () => {
    expect(format("make it «**bold**»", "bold")).toBe("make it «bold»")
  })

  it("leaves spaces at the edges of the selection outside the markers", () => {
    expect(format("make it« bold »now", "bold")).toBe("make it **«bold»** now")
    expect(format("a«   »b", "bold")).toBe(null)
  })

  it("with nothing selected, adds empty markers to type between, and takes them away again", () => {
    expect(format("start |", "bold")).toBe("start **|**")
    expect(format("start **|**", "bold")).toBe("start |")
    expect(format("start *|*", "italic")).toBe("start |")
    expect(format("start `|`", "code")).toBe("start |")
    // Bold's empty markers aren't italic's: ⌘I there starts bold italic instead
    expect(format("start **|**", "italic")).toBe("start ***|***")
  })

  it("with the cursor inside formatted text, takes the format away from all of it", () => {
    expect(format("a **bo|ld** word", "bold")).toBe("a «bold» word")
    expect(format("a `co|de` word", "code")).toBe("a «code» word")
  })

  it("takes it away from only the selected part of a run", () => {
    expect(format("**a «b» c**", "bold")).toBe("**a** «b» **c**")
    expect(format("**big «cat»**", "bold")).toBe("**big** «cat»")
    expect(format("*a «b» c*", "italic")).toBe("*a* «b» *c*")
  })

  it("combines bold and italic as ***bold italic***", () => {
    expect(format("**«word»**", "italic")).toBe("***«word»***")
    expect(format("*«word»*", "bold")).toBe("***«word»***")
    expect(format("***«word»***", "bold")).toBe("*«word»*")
    expect(format("***«word»***", "italic")).toBe("**«word»**")
    expect(format("«**word**»", "italic")).toBe("***«word»***")
  })

  it("adding italic to part of bold text splits the bold, so no stars touch", () => {
    expect(format("**a «b»**", "italic")).toBe("**a** ***«b»***")
    expect(format("*a «b» c*", "bold")).toBe("*a* ***«b»*** *c*")
  })

  it("formats inside a link's text", () => {
    expect(format("see [«docs»](/x)", "bold")).toBe("see [**«docs»**](/x)")
  })

  it("puts code inside bold, but not bold inside code", () => {
    expect(format("«`x`»", "bold")).toBe("**«`x`»**")
    expect(format("`a «b» c`", "bold")).toBe(null)
    expect(format("«a`b»", "code")).toBe(null)
  })

  it("formats each selected line of a list", () => {
    expect(format("«one\ntwo»", "bold")).toBe("«**one**\n**two**»")
    expect(format("«**one**\n**two**»", "bold")).toBe("«one\ntwo»")
    // Some lines already bold: the rest are made bold too, not unbolded
    expect(format("«**one**\ntwo»", "bold")).toBe("«**one**\n**two**»")
    // Empty lines are left alone
    expect(format("«one\n\ntwo»", "italic")).toBe("«*one*\n\n*two*»")
  })
})

describe("⌘K", () => {
  it("makes the selected text a link, with the address ready to paste over", () => {
    expect(link("see «the docs» here")).toBe("see [the docs](«url») here")
  })

  it("makes a selected address a link, with its text ready to type over", () => {
    expect(link("see «https://example.com»")).toBe("see [«text»](https://example.com)")
    expect(link("see «/amd»")).toBe("see [«text»](/amd)")
  })

  it("with nothing selected, adds a link to fill in", () => {
    expect(link("see |")).toBe("see [«text»](url)")
  })

  it("inside a link, takes the link away and keeps its text", () => {
    expect(link("see [the d|ocs](https://x.com) here")).toBe("see «the docs» here")
    expect(link("see [the docs](https://x.c|om) here")).toBe("see «the docs» here")
    expect(link("see [**bold** docs](/x)|")).toBe("see [**bold** docs](/x)[«text»](url)")
  })

  it("does nothing across lines or inside code", () => {
    expect(link("«a\nb»")).toBe(null)
    expect(link("`a «b» c`")).toBe(null)
  })
})

describe("pasting an address over selected text", () => {
  it("makes the selected text a link to it", () => {
    expect(paste("see «the docs» here", "https://example.com")).toBe("see [the docs](https://example.com)| here")
    expect(paste("see «the docs»", "  https://example.com\n")).toBe("see [the docs](https://example.com)|")
  })

  it("pastes normally otherwise", () => {
    expect(paste("see |", "https://example.com")).toBe(null) // nothing selected
    expect(paste("see «the docs»", "not an address")).toBe(null)
    expect(paste("see «https://old.com»", "https://new.com")).toBe(null) // replacing an address
    expect(paste("[a](«https://old.com»)", "https://new.com")).toBe(null) // inside a link
    expect(paste("`«code»`", "https://new.com")).toBe(null)
  })
})

describe("findRuns", () => {
  it("reads ***bold italic*** as one run, not bold plus a stray star", () => {
    expect(findRuns("***word***").map((r) => r.kind)).toEqual(["boldItalic"])
  })

  it("finds runs inside other runs", () => {
    expect(findRuns("**a [b](/c) `d`**").map((r) => r.kind)).toEqual(["bold", "link", "code"])
  })
})

describe("changedPart", () => {
  it("is just the part that differs", () => {
    // Markers on both sides of a word: everything from the first to the last is one change
    expect(changedPart("make it bold", "make it **bold**")).toEqual({ from: 8, to: 12, insert: "**bold**" })
    expect(changedPart("make it **bold**", "make it bold")).toEqual({ from: 8, to: 16, insert: "bold" })
    expect(changedPart("start ****", "start ")).toEqual({ from: 6, to: 10, insert: "" })
    expect(changedPart("same", "same")).toEqual({ from: 4, to: 4, insert: "" })
  })
})

describe("bold and italic over text that's partly formatted already", () => {
  it("italicises a list item that starts with a bold lead-in, and back", () => {
    expect(format("«**What goes in?** What is the input?»", "italic")).toBe("***«What goes in?*** *What is the input?»*")
    // The selection stays on the words (it starts just inside the "**")
    expect(format("«***What goes in?*** *What is the input?*»", "italic")).toBe("**«What goes in?** What is the input?»")
  })

  it("makes the whole selection bold when part of it is", () => {
    expect(format("«**a** b»", "bold")).toBe("**«a b»**")
    expect(format("x **a «b** c» y", "bold")).toBe("x **a «b c»** y")
  })

  it("keeps code and links whole", () => {
    expect(format("«run `x` now»", "bold")).toBe("**«run `x` now»**")
    expect(format("«see [docs](/d) here»", "italic")).toBe("*«see [docs](/d) here»*")
  })

  it("leaves the rest of the line as it was written", () => {
    expect(format("**a** and «b» and **c**", "bold")).toBe("**a** and **«b»** and **c**")
  })
})

describe("shownToSource", () => {
  it("skips the markers the page hides", () => {
    // "a **b** `c` [d](/e) \*" shows "a b c d *"
    const text = "a **b** `c` [d](/e) \\*"
    const map = shownToSource(text)
    const shown = map.slice(0, -1).map((i) => text[i]).join("")
    expect(shown).toBe("a b c d *")
    expect(map.at(-1)).toBe(text.length)
  })

  it("reads bold italic and formatting inside a link", () => {
    const text = "***x*** [**y**](/z)"
    const shown = shownToSource(text).slice(0, -1).map((i) => text[i]).join("")
    expect(shown).toBe("x y")
  })
})

describe("shownSelectionToSource", () => {
  const text = "The first type of evals I implemented were **conformance** evals."
  const shownText = "The first type of evals I implemented were conformance evals."
  const at = (word: string) => shownText.indexOf(word)

  it("a click before the bold lands at the same place in the written text", () => {
    const i = at("implemented") + 4
    expect(shownSelectionToSource(text, i, i)).toEqual([i, i])
  })

  it("a click inside the bold word lands inside it, past the hidden **", () => {
    const i = at("conformance") + 4
    const [s] = shownSelectionToSource(text, i, i)
    expect(text.slice(s, s + 7)).toBe("ormance")
  })

  it("a selected bold word selects just the word, not its markers", () => {
    const [s, e] = shownSelectionToSource(text, at("conformance"), at("conformance") + "conformance".length)
    expect(text.slice(s, e)).toBe("conformance")
  })

  it("a selection across the bold includes its markers in between", () => {
    const [s, e] = shownSelectionToSource(text, at("were"), at("evals."))
    expect(text.slice(s, e)).toBe("were **conformance** ")
  })

  it("a cursor just after the bold word stays inside it", () => {
    const i = at("conformance") + "conformance".length
    const [s] = shownSelectionToSource(text, i, i)
    expect(text.slice(s, s + 2)).toBe("**")
    expect(text.slice(s - 4, s)).toBe("ance")
  })

  it("clamps positions past the end", () => {
    expect(shownSelectionToSource("ab", 5, 9)).toEqual([2, 2])
  })
})
