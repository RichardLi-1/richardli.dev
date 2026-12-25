"use client"
// The case study editor (only under `npm run edit`; the pages are app/edit/*.local.tsx).
//
// You edit the page itself: it's drawn by the same layout visitors see
// (components/case-study-view.tsx), which calls the hooks below to make each piece
// editable. Click text to edit it; hover a block for its controls; the floating bar at the
// bottom has save status, undo, settings, the Markdown view, and Publish.
//
// Drafts and publishing: every change autosaves to a draft (content/case-studies/.drafts/,
// ignored by git). Only Publish writes the real file, which is what git and the site see.
//
// The whole case study lives in one piece of React state. Every edit makes a new copy with
// the change (never changing the old one in place), which is what lets React notice and
// redraw, and what makes undo a matter of keeping the old copies.
// 📖 Learn: immutable updates in React state
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react"
import { useRouter } from "next/navigation"
import { ArrowDown, ArrowUp, Copy, GripVertical, ImagePlus, MoreHorizontal, Plus, Trash2, Upload, X } from "lucide-react"
import { CaseStudyView, type EditHooks, type Path } from "@/components/case-study-view"
import { CUSTOM_BLOCKS } from "@/components/case-study-custom-blocks"
import { BLOCK_TYPES, emptyBlock, isVideoFile, newId, slugify, type Block, type BlockType, type CaseStudy, type Detail, type Img, type Section, type Video } from "@/lib/case-study"
import { toMarkdown } from "@/lib/case-study-markdown"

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

// ── Editable text ────────────────────────────────────────────────────────────

/**
 * Shows the text as it looks on the page; click it to edit the text underneath (with its
 * **bold**, `code` and [links](…) written out), and click away to see it drawn again.
 */
function EditableText({ value, display, placeholder, multiline, block, mono, onStart, onChange }: {
  value: string
  display: ReactNode
  placeholder: string
  multiline?: boolean
  block?: boolean // the display is a block (a list, code) rather than a run of text
  mono?: boolean
  onStart: () => void
  onChange: (value: string) => void
}) {
  const [editing, setEditing] = useState(false)
  const ref = useRef<HTMLTextAreaElement>(null)
  // Grow with the text, so nothing hides behind a scrollbar
  useEffect(() => {
    const el = ref.current
    if (!el) return
    el.style.height = "auto"
    el.style.height = `${el.scrollHeight}px`
  }, [editing, value])

  const start = () => {
    onStart()
    setEditing(true)
  }

  if (editing) {
    return (
      <textarea
        ref={ref}
        autoFocus
        rows={1}
        value={value}
        placeholder={placeholder}
        onChange={(e) => onChange(multiline ? e.target.value : e.target.value.replace(/\n/g, " "))}
        onBlur={() => setEditing(false)}
        onKeyDown={(e) => {
          if (e.key === "Escape" || (!multiline && e.key === "Enter")) {
            e.preventDefault()
            e.currentTarget.blur()
          }
        }}
        className={`${block ? "block" : "inline-block align-top"} w-full resize-none rounded-md px-1 -mx-1 outline outline-1 outline-[var(--text-4)] ${mono ? "font-mono text-sm" : ""}`}
        style={{ font: mono ? undefined : "inherit", color: "inherit", letterSpacing: "inherit", lineHeight: "inherit", background: "var(--surface)" }}
      />
    )
  }
  const Tag = block ? "div" : "span"
  return (
    <Tag
      role="button"
      tabIndex={0}
      title="Click to edit"
      // Capture phase: a link inside the text should open the editor, not leave the page
      onClickCapture={(e) => {
        e.preventDefault()
        e.stopPropagation()
        start()
      }}
      onKeyDown={(e) => {
        if (e.key === "Enter") {
          e.preventDefault()
          start()
        }
      }}
      className="cursor-text rounded-sm outline-dashed outline-1 outline-offset-2 outline-transparent hover:outline-[var(--text-4)] focus-visible:outline-[var(--text-3)]"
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
          <input autoFocus className={field} placeholder="Search by file name, e.g. bpat" value={query} onChange={(e) => setQuery(e.target.value)} />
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
  onChange: (next: MediaValue | undefined) => void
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

  return (
    <div className="group/media relative">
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
            <input className={field} value={video ? video.label : image!.alt} onChange={(e) => onChange(video ? { ...video, label: e.target.value } : { ...image!, alt: e.target.value })} />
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

function AddBlockMenu({ onAdd, label }: { onAdd: (type: BlockType) => void; label?: string }) {
  const [open, setOpen] = useState(false)
  return (
    <span className="relative inline-block">
      <button className={label ? chip : iconButton} onClick={() => setOpen((o) => !o)} aria-label="Add a block" title="Add a block below">
        <Plus className="h-3.5 w-3.5" />{label}
      </button>
      {open && (
        <span className="absolute left-0 top-full z-30 mt-1 grid w-44 rounded-lg border p-1 shadow-lg" style={{ background: "var(--bg)", borderColor: "var(--border-2)" }} onMouseLeave={() => setOpen(false)}>
          {BLOCK_TYPES.map(({ type, label: name }) => (
            <button key={type} className="rounded px-2 py-1 text-left text-sm hover:bg-[var(--surface-hover)]" style={{ color: "var(--text-2)" }} onClick={() => { setOpen(false); onAdd(type) }}>{name}</button>
          ))}
        </span>
      )}
    </span>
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

function DropLine({ show }: { show: boolean }) {
  return <div className="h-0.5 rounded-full" style={{ background: "var(--text)", opacity: show ? 0.6 : 0 }} />
}

// ── The editor ───────────────────────────────────────────────────────────────

export function CaseStudyEditor({ initial, publishedMarkdown: publishedAtStart, handBuilt }: { initial: CaseStudy; publishedMarkdown: string | null; handBuilt: boolean }) {
  const router = useRouter()
  const [study, setStudy] = useState<CaseStudy>(initial)
  const [published, setPublished] = useState(publishedAtStart) // the published file's text, or null if never published
  const [saveState, setSaveState] = useState<"idle" | "saving" | "saved" | "error">("idle")
  const [problem, setProblem] = useState("")
  const [panel, setPanel] = useState<"settings" | "markdown" | "publish" | null>(null)
  const [drag, setDrag] = useState<DragItem | null>(null)
  const [drop, setDrop] = useState<DropSpot | null>(null)
  const dragRef = useRef<DragItem | null>(null)
  const dropRef = useRef<DropSpot | null>(null)
  const history = useRef<CaseStudy[]>([]) // earlier versions, for undo
  const [undoCount, setUndoCount] = useState(0) // only so the Undo button redraws

  const markdown = useMemo(() => toMarkdown(study), [study])
  const unpublished = markdown !== published

  // ── Changing things ──
  /** Keeps the current version for undo (the last 100). Called before a change, or when a text edit starts. */
  const remember = useCallback(() => {
    setStudy((current) => {
      history.current = [...history.current.slice(-99), current]
      return current
    })
    setUndoCount((n) => n + 1)
  }, [])
  const change = (update: (s: CaseStudy) => CaseStudy, undoable = true) => {
    if (undoable) remember()
    setStudy(update)
  }
  const undo = useCallback(() => {
    const previous = history.current.pop()
    if (previous) setStudy(previous)
    setUndoCount((n) => n + 1)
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
  const addBlock = (section: number, at: number, type: BlockType) => setBlocks(section, (all) => [...all.slice(0, at), emptyBlock(type), ...all.slice(at)])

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

  // ⌘S saves now; ⌘Z undoes (outside a text box, where the box's own undo applies)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const inField = e.target instanceof HTMLElement && /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName)
      if ((e.metaKey || e.ctrlKey) && e.key === "s") {
        e.preventDefault()
        api({ action: "save", study }).then((r) => setSaveState(r.error ? "error" : "saved"))
      } else if ((e.metaKey || e.ctrlKey) && e.key === "z" && !e.shiftKey && !inField) {
        e.preventDefault()
        undo()
      }
    }
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  }, [study, undo])

  // ── Drag handlers ──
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
      if (dragRef.current?.kind !== accepts) return
      e.preventDefault() // "a drop is allowed here"
      e.stopPropagation()
      const box = (e.currentTarget as HTMLElement).getBoundingClientRect()
      const next = spot(e.clientY > box.top + box.height / 2)
      if (!sameSpot(dropRef.current, next)) {
        dropRef.current = next
        setDrop(next)
      }
    },
    onDrop: (e: React.DragEvent) => {
      e.preventDefault()
      e.stopPropagation()
      const item = dragRef.current
      const at = dropRef.current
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
    text: ({ path, value, display, placeholder, multiline }) => {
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
          onStart={remember}
          onChange={(v) => change((s) => setAt(s, path, isList ? v.split("\n") : v), false)}
        />
      )
    },
    media: ({ path, kind, display }) => (
      <MediaSpot
        kind={kind}
        display={display}
        studyId={study.id}
        value={getAt(study, path) as MediaValue | undefined}
        onChange={(next) => {
          if (kind === "image") change((s) => setAt(s, path, next ?? { src: "", alt: "", width: 0, height: 0 }))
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
        <div {...dropProps((after) => ({ kind: "block", section, index: after ? index + 1 : index }), "block")}>
          <DropLine show={drag?.kind === "block" && sameSpot(drop, { kind: "block", section, index })} />
          <div className="group/block relative" style={{ opacity: drag?.kind === "block" && drag.section === section && drag.index === index ? 0.35 : 1 }}>
            {/* Left margin: "add below" and the drag handle */}
            {/* right-full + pr-4: the box reaches right up to the block's edge (the padding is
                the visible gap), so the pointer never leaves the block on its way across */}
            <div className={`absolute right-full top-0 flex items-center pr-4 ${showOnBlockHover}`}>
              <AddBlockMenu onAdd={(type) => addBlock(section, index + 1, type)} />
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
          <DropLine show={drag?.kind === "section" && sameSpot(drop, { kind: "section", index })} />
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
          <DropLine show={drag?.kind === "block" && sameSpot(drop, { kind: "block", section: index, index: end })} />
          <AddBlockMenu label="Add" onAdd={(type) => addBlock(index, end, type)} />
        </div>
      )
    },
    afterSections: () => (
      <div {...dropProps(() => ({ kind: "section", index: study.sections.length }), "section")}>
        <DropLine show={drag?.kind === "section" && sameSpot(drop, { kind: "section", index: study.sections.length })} />
        <button
          className={`${chip} mt-4`}
          onClick={() =>
            setSections((all) => {
              let id = "new-section"
              for (let n = 2; all.some((s) => s.id === id); n++) id = `new-section-${n}`
              return [...all, { id, title: "New section", blocks: [emptyBlock("paragraph")] }]
            })
          }
        >
          <Plus className="h-3.5 w-3.5" />Add a section
        </button>
      </div>
    ),
    details: () => <DetailsEditor details={study.details ?? []} onStart={remember} onChange={(details, undoable) => change((s) => ({ ...s, details }), undoable)} />,
  }

  // ── Publishing ──
  const publish = async () => {
    const saved = await api({ action: "save", study }) // make sure the draft is the very latest
    const result = saved.error ? saved : await api({ action: "publish", id: study.id })
    if (result.error) return setProblem(result.error)
    setPublished(toMarkdown(result.study as CaseStudy))
    setPanel(null)
    setProblem("")
  }
  const discard = async () => {
    if (!confirm(published === null ? "Delete this unpublished case study?" : "Throw away every unpublished change?")) return
    const result = await api({ action: "discard", id: study.id })
    if (result.error) return setProblem(result.error)
    if (published === null) router.push("/edit")
    else window.location.reload() // load the published version back in
  }

  const status =
    problem || saveState === "error" ? <span style={danger}>{problem || "Couldn't save"}</span>
    : saveState === "saving" ? "Saving draft…"
    : !unpublished ? "Published"
    : published === null ? "Draft, never published"
    : "Draft saved, not published"

  return (
    <>
      <CaseStudyView study={study} edit={hooks} />

      {/* ── Floating bar ── */}
      <div data-agent-ignore className="fixed bottom-5 left-1/2 z-[70] flex -translate-x-1/2 items-center gap-2 rounded-xl border px-3 py-2 text-sm shadow-xl" style={{ background: "var(--bg)", borderColor: "var(--border-2)" }}>
        <a href="/edit" className="hover:underline" style={{ color: "var(--text-3)" }}>All case studies</a>
        <span className="max-w-[24rem] truncate px-2 text-xs" style={{ color: "var(--text-3)" }} title={handBuilt ? `The live page is still the hand-built app/${study.id}/page.tsx` : undefined}>
          {status}{handBuilt ? " · live page still hand-built" : ""}
        </span>
        <button className={chip} onClick={undo} disabled={!history.current.length} title="Undo (⌘Z)" data-undo={undoCount}>Undo</button>
        <button className={chip} onClick={() => setPanel(panel === "settings" ? null : "settings")}>Settings</button>
        <button className={chip} onClick={() => setPanel(panel === "markdown" ? null : "markdown")}>Markdown</button>
        {/* The draft as visitors will see it, in a new tab (waits for the autosave first) */}
        <button className={chip} onClick={async () => { await api({ action: "save", study }); window.open(`/edit/view/${study.id}`, "_blank") }}>View</button>
        {unpublished && <button className={chip} onClick={discard}>Discard</button>}
        <button className="rounded-md px-3 py-1 text-sm disabled:opacity-40" style={{ background: "var(--text)", color: "var(--bg)" }} disabled={!unpublished} onClick={() => setPanel("publish")}>Publish…</button>
      </div>

      {panel === "settings" && <SettingsSheet study={study} onClose={() => setPanel(null)} onChange={(next) => change(() => next, false)} onStart={remember} />}
      {panel === "markdown" && (
        <Sheet title={`content/case-studies/${study.id}.md`} onClose={() => setPanel(null)}>
          <pre className="whitespace-pre-wrap text-xs leading-relaxed" style={{ color: "var(--text-2)", fontFamily: "ui-monospace, monospace" }}>{markdown}</pre>
        </Sheet>
      )}
      {panel === "publish" && (
        <Sheet title="Publish" onClose={() => setPanel(null)}>
          <PublishReview before={published ?? ""} after={markdown} isNew={published === null} handBuilt={handBuilt} id={study.id} onPublish={publish} problem={problem} />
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

function DetailsEditor({ details, onStart, onChange }: { details: Detail[]; onStart: () => void; onChange: (d: Detail[], undoable: boolean) => void }) {
  const set = (i: number, next: Partial<Detail>) => onChange(details.map((d, j) => (j === i ? { ...d, ...next } : d)), false)
  return (
    <div className="mb-12 rounded-lg border border-dashed p-4" style={{ borderColor: "var(--border-2)" }}>
      <p className="mb-3 text-xs" style={{ color: "var(--text-3)" }}>
        Details, folded on the page. Everything before &ldquo;Overview&rdquo; sits in the left column. One line per row; [links](https://…) work.
      </p>
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        {details.map((d, i) => (
          <div key={i} className="group/detail relative">
            <input className="section-label mb-1 w-full bg-transparent focus:outline-none" value={d.label} onFocus={onStart} onChange={(e) => set(i, { label: e.target.value })} placeholder="Label" />
            <textarea className={`${field} resize-none`} rows={Math.max(1, d.lines.length)} value={d.lines.join("\n")} onFocus={onStart} onChange={(e) => set(i, { lines: e.target.value.split("\n") })} />
            <div className={`absolute right-0 top-0 flex ${showOnDetailHover}`}>
              <button className={iconButton} disabled={i === 0} onClick={() => onChange(reorder(details, i, i - 1), true)} aria-label="Move up"><ArrowUp className="h-3 w-3" /></button>
              <button className={iconButton} disabled={i === details.length - 1} onClick={() => onChange(reorder(details, i, i + 2), true)} aria-label="Move down"><ArrowDown className="h-3 w-3" /></button>
              <button className={iconButton} onClick={() => onChange(details.filter((_, j) => j !== i), true)} aria-label="Delete"><Trash2 className="h-3 w-3" /></button>
            </div>
          </div>
        ))}
      </div>
      <button className={`${chip} mt-3`} onClick={() => onChange([...details, { label: "", lines: [""] }], true)}><Plus className="h-3.5 w-3.5" />Add a detail</button>
    </div>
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

function SettingsSheet({ study, onChange, onStart, onClose }: { study: CaseStudy; onChange: (s: CaseStudy) => void; onStart: () => void; onClose: () => void }) {
  const links = study.titleLinks ?? []
  const setLinks = (next: typeof links) => onChange({ ...study, titleLinks: next })
  const label = (text: string) => <span className="mb-1 block text-xs" style={{ color: "var(--text-3)" }}>{text}</span>
  return (
    <Sheet title="Page settings" onClose={onClose}>
      <div className="space-y-5 text-sm" onFocus={onStart}>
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

function PublishReview({ before, after, isNew, handBuilt, id, onPublish, problem }: { before: string; after: string; isNew: boolean; handBuilt: boolean; id: string; onPublish: () => Promise<void>; problem: string }) {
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
        {isNew ? `Creates content/case-studies/${id}.md.` : `Updates content/case-studies/${id}.md: ${added} line${added === 1 ? "" : "s"} added, ${removed} removed.`}{" "}
        Publishing writes the file git sees. To put it on the live site, commit and push it like any other change
        {handBuilt ? `, and delete the hand-built app/${id}/page.tsx, which shows instead until then` : ""}.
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
      <button className="rounded-md px-3 py-1.5 text-sm" style={{ background: "var(--text)", color: "var(--bg)" }} disabled={busy} onClick={async () => { setBusy(true); await onPublish(); setBusy(false) }}>
        {busy ? "Publishing…" : "Publish"}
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
