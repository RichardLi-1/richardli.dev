"use client"
// The case study editor (only under `npm run edit`; the pages are app/edit/*.local.tsx).
//
//   ┌ top bar: back · title · unsaved/saved · Markdown · Save ┐
//   ├ left: the page's fields, then its sections and blocks ──┤ right: live preview ┤
//
// The whole case study lives in one piece of React state (`study`). Every edit makes a
// new copy with the change (never changing the old one in place), which is what lets
// React notice the change and redraw. The preview frame gets each new copy a moment later.
// 📖 Learn: immutable updates in React state
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { ArrowDown, ArrowUp, ChevronDown, ChevronRight, Copy, GripVertical, ImagePlus, Plus, Trash2, Upload, X } from "lucide-react"
import { CUSTOM_BLOCKS } from "@/components/case-study-custom-blocks"
import { BLOCK_TYPES, emptyBlock, newId, slugify, type Block, type BlockType, type CaseStudy, type Img, type Section } from "@/lib/case-study"
import { toMarkdown } from "@/lib/case-study-markdown"

// ── Small shared pieces ──────────────────────────────────────────────────────

const field = "w-full rounded-md border px-2.5 py-1.5 text-sm bg-[var(--bg)] text-[var(--text)] border-[var(--border-2)] focus:outline-none focus:border-[var(--text-4)]"
const iconButton = "inline-flex items-center justify-center rounded p-1 text-[var(--text-3)] hover:text-[var(--text)] hover:bg-[var(--surface-hover)] disabled:opacity-30 disabled:pointer-events-none"

function Label({ children, hint }: { children: ReactNode; hint?: string }) {
  return (
    <span className="mb-1 flex items-baseline justify-between gap-2 text-xs" style={{ color: "var(--text-3)" }}>
      <span>{children}</span>
      {hint && <span style={{ color: "var(--text-4)" }}>{hint}</span>}
    </span>
  )
}

function TextInput({ label, hint, value, onChange, placeholder }: { label?: string; hint?: string; value: string; onChange: (v: string) => void; placeholder?: string }) {
  return (
    <label className="block">
      {label && <Label hint={hint}>{label}</Label>}
      <input className={field} value={value} placeholder={placeholder} onChange={(e) => onChange(e.target.value)} />
    </label>
  )
}

/** A text box that grows with what's typed, so long paragraphs never hide behind a scrollbar. */
function TextArea({ label, hint, value, onChange, placeholder, rows = 3 }: { label?: string; hint?: string; value: string; onChange: (v: string) => void; placeholder?: string; rows?: number }) {
  const ref = useRef<HTMLTextAreaElement>(null)
  useEffect(() => {
    const el = ref.current
    if (!el) return
    el.style.height = "auto"
    el.style.height = `${el.scrollHeight + 2}px`
  }, [value])
  return (
    <label className="block">
      {label && <Label hint={hint}>{label}</Label>}
      <textarea ref={ref} rows={rows} className={`${field} resize-none leading-relaxed`} value={value} placeholder={placeholder} onChange={(e) => onChange(e.target.value)} />
    </label>
  )
}

const FORMAT_HINT = "**bold** · `code` · [link](https://…)"

/** Measures an image in the browser, so a new one has its size straight away. */
function measure(src: string): Promise<{ width: number; height: number }> {
  return new Promise((resolve) => {
    const img = new Image()
    img.onload = () => resolve({ width: img.naturalWidth, height: img.naturalHeight })
    img.onerror = () => resolve({ width: 0, height: 0 })
    img.src = src
  })
}

// ── Images: pick one from the site, or upload ────────────────────────────────

let imageListCache: Promise<string[]> | null = null // fetched once per visit, shared by every picker
const loadImageList = () =>
  (imageListCache ??= fetch("/api/edit?images").then((r) => r.json()).then((d) => d.images as string[]).catch(() => []))

function ImagePicker({ onPick, onClose }: { onPick: (src: string) => void; onClose: () => void }) {
  const [images, setImages] = useState<string[] | null>(null)
  const [query, setQuery] = useState("")
  useEffect(() => {
    loadImageList().then(setImages)
  }, [])
  const shown = (images ?? []).filter((src) => src.toLowerCase().includes(query.toLowerCase())).slice(0, 120)
  return (
    <div className="fixed inset-0 z-[80] flex items-center justify-center p-8" style={{ background: "rgb(0 0 0 / 0.5)" }} onClick={onClose}>
      <div className="flex max-h-full w-full max-w-4xl flex-col rounded-xl border p-4" style={{ background: "var(--bg)", borderColor: "var(--border-2)" }} onClick={(e) => e.stopPropagation()}>
        <div className="mb-3 flex items-center gap-2">
          <input autoFocus className={field} placeholder="Search by file name, e.g. bpat" value={query} onChange={(e) => setQuery(e.target.value)} />
          <button className={iconButton} onClick={onClose} aria-label="Close"><X className="h-4 w-4" /></button>
        </div>
        <div className="grid grid-cols-4 gap-3 overflow-auto">
          {images === null && <p className="text-sm" style={{ color: "var(--text-3)" }}>Loading…</p>}
          {shown.map((src) => (
            <button key={src} className="group rounded-lg border p-1 text-left" style={{ borderColor: "var(--border-2)" }} onClick={() => onPick(src)}>
              <img src={src} alt="" loading="lazy" className="aspect-video w-full rounded object-contain" style={{ background: "var(--surface)" }} />
              <span className="mt-1 block truncate text-[11px]" style={{ color: "var(--text-3)" }}>{src.replace("/images/", "")}</span>
            </button>
          ))}
        </div>
      </div>
    </div>
  )
}

function ImageField({ label, image, onChange, studyId, small }: { label: string; image: Img; onChange: (img: Img) => void; studyId: string; small?: boolean }) {
  const [picking, setPicking] = useState(false)
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState("")
  const fileRef = useRef<HTMLInputElement>(null)

  const use = async (src: string, alt = image.alt) => {
    setPicking(false)
    onChange({ ...image, src, alt, ...(await measure(src)) })
  }
  const upload = async (file: File) => {
    setBusy(true)
    setProblem("")
    const form = new FormData()
    form.append("id", studyId)
    form.append("file", file)
    const response = await fetch("/api/edit", { method: "POST", body: form }).catch(() => null)
    const data = await response?.json().catch(() => null)
    setBusy(false)
    if (!response?.ok || !data?.src) return setProblem(data?.error ?? "Upload failed")
    imageListCache = null // so the picker shows it next time
    // An uploaded image gets a readable description from its file name until you write a better one
    use(data.src, image.alt || file.name.replace(/\.[^.]+$/, "").replace(/[-_]+/g, " "))
  }

  return (
    <div>
      <Label>{label}</Label>
      <div className="flex gap-3">
        <div className={`${small ? "h-12 w-12" : "h-20 w-32"} shrink-0 overflow-hidden rounded-md border`} style={{ borderColor: "var(--border-2)", background: "var(--surface)" }}>
          {image.src && <img src={image.src} alt="" className="h-full w-full object-contain" />}
        </div>
        <div className="min-w-0 flex-1 space-y-1.5">
          <div className="flex gap-1.5">
            <button className={`${field} !w-auto inline-flex items-center gap-1.5`} onClick={() => setPicking(true)}><ImagePlus className="h-3.5 w-3.5" />Choose</button>
            <button className={`${field} !w-auto inline-flex items-center gap-1.5`} onClick={() => fileRef.current?.click()} disabled={busy}><Upload className="h-3.5 w-3.5" />{busy ? "Uploading…" : "Upload"}</button>
            {image.src && <button className={iconButton} onClick={() => onChange({ src: "", alt: "", width: 0, height: 0 })} aria-label="Remove image"><X className="h-4 w-4" /></button>}
          </div>
          <input className={field} placeholder="Describe the image for screen readers" value={image.alt} onChange={(e) => onChange({ ...image, alt: e.target.value })} />
          {image.src && <p className="truncate text-[11px]" style={{ color: "var(--text-4)" }}>{image.src}{image.width ? ` · ${image.width}×${image.height}` : ""}</p>}
          {problem && <p className="text-xs" style={{ color: "hsl(var(--destructive))" }}>{problem}</p>}
        </div>
      </div>
      <input ref={fileRef} type="file" accept="image/png,image/jpeg,image/webp,image/gif,image/avif" hidden onChange={(e) => { const f = e.target.files?.[0]; if (f) upload(f); e.target.value = "" }} />
      {picking && <ImagePicker onPick={use} onClose={() => setPicking(false)} />}
    </div>
  )
}

// ── One block's fields ───────────────────────────────────────────────────────

function BlockFields({ block, onChange, studyId }: { block: Block; onChange: (b: Block) => void; studyId: string }) {
  switch (block.type) {
    case "paragraph":
      return (
        <div className="space-y-2">
          <TextArea hint={FORMAT_HINT} value={block.text} onChange={(text) => onChange({ ...block, text })} placeholder="Write a paragraph" />
          {block.icon ? (
            <ImageField label="Icon beside the text" small image={block.icon} studyId={studyId} onChange={(icon) => onChange(icon.src ? { ...block, icon } : { id: block.id, type: "paragraph", text: block.text })} />
          ) : (
            <button className="text-xs underline" style={{ color: "var(--text-4)" }} onClick={() => onChange({ ...block, icon: { src: "", alt: "", width: 0, height: 0 } })}>Add a small icon beside it</button>
          )}
        </div>
      )
    case "subheading":
      return <TextInput value={block.text} onChange={(text) => onChange({ ...block, text })} placeholder="Subheading" />
    case "image":
      return (
        <div className="space-y-2">
          <ImageField label="Image" image={block.image} studyId={studyId} onChange={(image) => onChange({ ...block, image })} />
          <TextInput label="Caption" hint="optional" value={block.caption ?? ""} onChange={(caption) => onChange({ ...block, caption })} />
        </div>
      )
    case "list":
      return <TextArea hint={`one item per line · ${FORMAT_HINT}`} value={block.items.join("\n")} onChange={(v) => onChange({ ...block, items: v.split("\n") })} />
    case "quote":
      return (
        <div className="space-y-2">
          <TextArea value={block.text} onChange={(text) => onChange({ ...block, text })} placeholder="The quote" />
          <TextInput label="Who said it" hint="optional" value={block.by ?? ""} onChange={(by) => onChange({ ...block, by })} />
        </div>
      )
    case "note":
      return <TextArea hint={FORMAT_HINT} value={block.text} onChange={(text) => onChange({ ...block, text })} placeholder="A quieter line, e.g. More details coming soon." rows={1} />
    case "custom": {
      const names = Object.keys(CUSTOM_BLOCKS)
      return (
        <div className="space-y-1">
          <input className={field} list={`custom-${block.id}`} value={block.name} placeholder={names.length ? "Pick a custom block" : "Name from case-study-custom-blocks.tsx"} onChange={(e) => onChange({ ...block, name: e.target.value })} />
          <datalist id={`custom-${block.id}`}>{names.map((n) => <option key={n} value={n}>{CUSTOM_BLOCKS[n].label}</option>)}</datalist>
          {!names.length && <p className="text-xs" style={{ color: "var(--text-4)" }}>No custom blocks yet: add them in components/case-study-custom-blocks.tsx</p>}
        </div>
      )
    }
  }
}

// ── Dragging blocks and sections ─────────────────────────────────────────────
// Native HTML drag and drop, no library: the dragged item says where it came from, and
// each block or section card says whether the drop lands before or after it (top or
// bottom half). 📖 Learn: the HTML Drag and Drop API (draggable, dragover, drop)

type DragItem = { kind: "block"; section: number; index: number } | { kind: "section"; index: number }
type DropSpot = { kind: "block"; section: number; index: number } | { kind: "section"; index: number }

const sameSpot = (a: DropSpot | null, b: DropSpot) => !!a && a.kind === b.kind && a.index === b.index && (a.kind === "section" || (b.kind === "block" && a.section === b.section))

function DropLine({ show }: { show: boolean }) {
  return <div className="h-0.5 rounded-full transition-opacity" style={{ background: "var(--text)", opacity: show ? 0.6 : 0, margin: "2px 0" }} />
}

// ── The editor ───────────────────────────────────────────────────────────────

export function CaseStudyEditor({ initial, handBuilt }: { initial: CaseStudy; handBuilt: boolean }) {
  const [study, setStudy] = useState<CaseStudy>(initial)
  const [savedMarkdown, setSavedMarkdown] = useState(() => toMarkdown(initial))
  const [status, setStatus] = useState<{ kind: "ok" | "error"; text: string } | null>(null)
  const [saving, setSaving] = useState(false)
  const [showMarkdown, setShowMarkdown] = useState(false)
  const [phone, setPhone] = useState(false)
  const [collapsed, setCollapsed] = useState<Set<string>>(new Set())
  // What's being dragged and where it would land. Kept in refs for the drag logic, because a
  // ref changes at once, while state only changes on the next redraw and a quick drag can be
  // over by then; the state copies only draw the drop line and fade the dragged card.
  // 📖 Learn: useRef vs useState
  const [drag, setDrag] = useState<DragItem | null>(null)
  const [drop, setDrop] = useState<DropSpot | null>(null)
  const dragRef = useRef<DragItem | null>(null)
  const dropRef = useRef<DropSpot | null>(null)
  const frameRef = useRef<HTMLIFrameElement>(null)

  // Unsaved = what the file would say now differs from what it said at the last save
  const markdown = useMemo(() => toMarkdown(study), [study])
  const dirty = markdown !== savedMarkdown

  // ── Changing things ──
  const patch = (change: Partial<CaseStudy>) => setStudy((s) => ({ ...s, ...change }))
  const patchDetails = (change: Partial<NonNullable<CaseStudy["details"]>>) => setStudy((s) => ({ ...s, details: { ...s.details, ...change } }))
  const setSections = (update: (sections: Section[]) => Section[]) => setStudy((s) => ({ ...s, sections: update(s.sections) }))
  const setSection = (index: number, change: Partial<Section>) => setSections((all) => all.map((s, i) => (i === index ? { ...s, ...change } : s)))
  const setBlocks = (section: number, update: (blocks: Block[]) => Block[]) => setSections((all) => all.map((s, i) => (i === section ? { ...s, blocks: update(s.blocks) } : s)))

  /** Moves one item of a list to a new place in the same list. */
  const reorder = <T,>(list: T[], from: number, to: number) => {
    const copy = [...list]
    const [item] = copy.splice(from, 1)
    copy.splice(to > from ? to - 1 : to, 0, item)
    return copy
  }

  const moveSection = (from: number, to: number) => setSections((all) => reorder(all, from, to))

  /** Moves a block, possibly into another section. `to.index` is a position before the move. */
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

  const addSection = () =>
    setSections((all) => {
      // A fresh anchor that isn't taken yet: "new-section", "new-section-2"…
      let id = "new-section"
      for (let n = 2; all.some((s) => s.id === id); n++) id = `new-section-${n}`
      return [...all, { id, title: "New section", blocks: [emptyBlock("paragraph")] }]
    })

  /** A section's title change also moves its anchor, unless the anchor was set by hand. */
  const renameSection = (index: number, title: string) =>
    setSections((all) =>
      all.map((s, i) => {
        if (i !== index) return s
        const followsTitle = s.id === slugify(s.title) || s.id.startsWith("new-section")
        const wanted = slugify(title) || s.id
        const taken = all.some((o, j) => j !== i && o.id === wanted)
        return { ...s, title, id: followsTitle && !taken ? wanted : s.id }
      }),
    )

  // ── Saving ──
  const save = useCallback(async () => {
    setSaving(true)
    setStatus(null)
    const response = await fetch("/api/edit", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "save", study }),
    }).catch(() => null)
    const data = await response?.json().catch(() => null)
    setSaving(false)
    if (!response?.ok) return setStatus({ kind: "error", text: data?.error ?? "Couldn't reach the editor's server. Is `npm run edit` still running?" })
    setSavedMarkdown(toMarkdown(data.study))
    setStatus({ kind: "ok", text: `Saved ${new Date().toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })}` })
  }, [study])

  // ⌘S / Ctrl+S saves, as in any editor
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key === "s") {
        e.preventDefault()
        save()
      }
    }
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  }, [save])

  // Ask before leaving with unsaved changes. 📖 Learn: the beforeunload event
  useEffect(() => {
    if (!dirty) return
    const warn = (e: BeforeUnloadEvent) => e.preventDefault()
    window.addEventListener("beforeunload", warn)
    return () => window.removeEventListener("beforeunload", warn)
  }, [dirty])

  // ── Live preview: send the draft to the frame a moment after each change ──
  const sendToPreview = useCallback(() => {
    frameRef.current?.contentWindow?.postMessage({ type: "case-study-draft", study }, window.location.origin)
  }, [study])
  useEffect(() => {
    const timer = setTimeout(sendToPreview, 120) // waits for a pause in typing
    return () => clearTimeout(timer)
  }, [sendToPreview])
  useEffect(() => {
    const onMessage = (e: MessageEvent) => {
      if (e.origin === window.location.origin && e.data?.type === "case-study-preview-ready") sendToPreview()
    }
    window.addEventListener("message", onMessage)
    return () => window.removeEventListener("message", onMessage)
  }, [sendToPreview])

  /** Scrolls the preview to a section, so you can see what you're editing. */
  const showInPreview = (sectionId: string) =>
    frameRef.current?.contentDocument?.getElementById(sectionId)?.scrollIntoView({ behavior: "smooth", block: "start" })

  // ── Drag handlers ──
  const dragProps = (item: DragItem) => ({
    draggable: true,
    onDragStart: (e: React.DragEvent) => {
      e.stopPropagation() // a block inside a section shouldn't also start dragging the section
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
  /** Where a drop on this card would land: before it in its top half, after it in its bottom half. */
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
      const spotNow = dropRef.current
      if (item?.kind === "section" && spotNow?.kind === "section") moveSection(item.index, spotNow.index)
      if (item?.kind === "block" && spotNow?.kind === "block") moveBlock(item, spotNow)
      dragRef.current = dropRef.current = null
      setDrag(null)
      setDrop(null)
    },
  })

  const d = study.details ?? {}
  const links = d.links ?? []

  return (
    <div className="fixed inset-0 z-[60] flex flex-col" style={{ background: "var(--bg)", color: "var(--text)", fontFamily: "var(--font-ui)" }}>
      {/* ── Top bar ── */}
      <header className="flex h-12 shrink-0 items-center gap-3 border-b px-4" style={{ borderColor: "var(--border-2)" }}>
        <Link href="/edit" className="text-sm hover:underline" style={{ color: "var(--text-3)" }}>Case studies</Link>
        <span style={{ color: "var(--text-4)" }}>/</span>
        <span className="truncate text-sm">{study.title || study.id}</span>
        <span className="ml-auto text-xs" style={{ color: status?.kind === "error" ? "hsl(var(--destructive))" : "var(--text-3)" }}>
          {status?.kind === "error" ? status.text : dirty ? "Unsaved changes" : status?.text ?? "Saved"}
        </span>
        <button className={`${field} !w-auto`} onClick={() => setShowMarkdown((v) => !v)}>{showMarkdown ? "Preview" : "Markdown"}</button>
        <button className={`${field} !w-auto`} onClick={() => setPhone((v) => !v)}>{phone ? "Desktop" : "Phone"}</button>
        <button className="rounded-md px-3 py-1.5 text-sm disabled:opacity-40" style={{ background: "var(--text)", color: "var(--bg)" }} onClick={save} disabled={saving || !dirty}>
          {saving ? "Saving…" : "Save ⌘S"}
        </button>
      </header>

      <div className="flex min-h-0 flex-1">
        {/* ── Left: everything you can change ── */}
        <aside className="w-[480px] shrink-0 overflow-y-auto border-r p-4" style={{ borderColor: "var(--border-2)" }}>
          {handBuilt && (
            <p className="mb-4 rounded-md border p-3 text-xs leading-relaxed" style={{ borderColor: "var(--border-2)", color: "var(--text-3)" }}>
              The live /{study.id} is still the hand-built <code>app/{study.id}/page.tsx</code>. This file takes over once that page is deleted.
            </p>
          )}

          <details open className="mb-6">
            <summary className="section-label mb-3 cursor-pointer">Page</summary>
            <div className="space-y-3">
              <TextInput label="Title" value={study.title} onChange={(title) => patch({ title })} />
              <TextArea label="Description" hint="for search results and link previews" value={study.description ?? ""} onChange={(description) => patch({ description })} rows={2} />
              <div className="grid grid-cols-[1fr_1.4fr] gap-2">
                <TextInput label="Link label" value={study.link?.label ?? ""} onChange={(label) => patch({ link: { href: study.link?.href ?? "", label } })} />
                <TextInput label="Link beside the title" hint="optional" value={study.link?.href ?? ""} onChange={(href) => patch({ link: { label: study.link?.label ?? "", href } })} placeholder="https://…" />
              </div>
              <ImageField label="Banner image" studyId={study.id} image={study.hero ?? { src: "", alt: "", width: 0, height: 0 }} onChange={(hero) => patch({ hero: hero.src ? hero : undefined })} />
              <TextArea label="The Mission" hint="the big line under the details" value={study.mission ?? ""} onChange={(mission) => patch({ mission })} rows={2} />
            </div>
          </details>

          <details className="mb-6">
            <summary className="section-label mb-3 cursor-pointer">Details</summary>
            <div className="space-y-3">
              <TextInput label="Role" value={d.role ?? ""} onChange={(role) => patchDetails({ role })} />
              <TextArea label="Stats" hint="one per line" value={(d.stats ?? []).join("\n")} onChange={(v) => patchDetails({ stats: v.split("\n") })} />
              <div>
                <Label>Links</Label>
                <div className="space-y-1.5">
                  {links.map((link, i) => (
                    <div key={i} className="flex gap-1.5">
                      <input className={field} placeholder="Label" value={link.label} onChange={(e) => patchDetails({ links: links.map((l, j) => (j === i ? { ...l, label: e.target.value } : l)) })} />
                      <input className={field} placeholder="https://…" value={link.href} onChange={(e) => patchDetails({ links: links.map((l, j) => (j === i ? { ...l, href: e.target.value } : l)) })} />
                      <button className={iconButton} onClick={() => patchDetails({ links: links.filter((_, j) => j !== i) })} aria-label="Remove link"><X className="h-4 w-4" /></button>
                    </div>
                  ))}
                  <button className="text-xs underline" style={{ color: "var(--text-4)" }} onClick={() => patchDetails({ links: [...links, { label: "", href: "" }] })}>Add a link</button>
                </div>
              </div>
              <TextArea label="Overview" value={d.overview ?? ""} onChange={(overview) => patchDetails({ overview })} />
              <TextInput label="Technologies" value={d.technologies ?? ""} onChange={(technologies) => patchDetails({ technologies })} />
            </div>
          </details>

          <p className="section-label mb-2">Sections</p>
          {study.sections.map((section, si) => {
            const open = !collapsed.has(section.id)
            const toggle = () => setCollapsed((c) => { const n = new Set(c); if (open) n.add(section.id); else n.delete(section.id); return n })
            return (
              <div key={si}>
                <DropLine show={drag?.kind === "section" && sameSpot(drop, { kind: "section", index: si })} />
                <div
                  className="mb-1 rounded-lg border"
                  style={{ borderColor: "var(--border-2)", opacity: drag?.kind === "section" && drag.index === si ? 0.4 : 1 }}
                  {...dropProps((after) => ({ kind: "section", index: after ? si + 1 : si }), "section")}
                >
                  {/* Drag the grip to move the whole section. Only the grip: a draggable bar around
                      the title box would make the title hard to select text in. */}
                  <div className="flex items-center gap-1 px-2 py-1.5">
                    <span className="inline-flex cursor-grab" title="Drag to move" {...dragProps({ kind: "section", index: si })}>
                      <GripVertical className="h-4 w-4 shrink-0" style={{ color: "var(--text-4)" }} />
                    </span>
                    <button className={iconButton} onClick={toggle} aria-label={open ? "Collapse" : "Expand"}>{open ? <ChevronDown className="h-4 w-4" /> : <ChevronRight className="h-4 w-4" />}</button>
                    <input className="min-w-0 flex-1 bg-transparent text-sm font-semibold focus:outline-none" value={section.title} onChange={(e) => renameSection(si, e.target.value)} onFocus={() => showInPreview(section.id)} />
                    <span className="text-[11px]" style={{ color: "var(--text-4)" }}>#{section.id}</span>
                    <button className={iconButton} disabled={si === 0} onClick={() => moveSection(si, si - 1)} aria-label="Move section up"><ArrowUp className="h-3.5 w-3.5" /></button>
                    <button className={iconButton} disabled={si === study.sections.length - 1} onClick={() => moveSection(si, si + 2)} aria-label="Move section down"><ArrowDown className="h-3.5 w-3.5" /></button>
                    <button className={iconButton} onClick={() => confirm(`Delete the section "${section.title}" and everything in it?`) && setSections((all) => all.filter((_, i) => i !== si))} aria-label="Delete section"><Trash2 className="h-3.5 w-3.5" /></button>
                  </div>

                  {open && (
                    <div className="space-y-1 px-2 pb-2">
                      {section.blocks.map((block, bi) => (
                        <div key={block.id}>
                          <DropLine show={drag?.kind === "block" && sameSpot(drop, { kind: "block", section: si, index: bi })} />
                          <div
                            className="rounded-md border p-2"
                            style={{ borderColor: "var(--border-2)", background: "var(--surface)", opacity: drag?.kind === "block" && drag.section === si && drag.index === bi ? 0.4 : 1 }}
                            {...dropProps((after) => ({ kind: "block", section: si, index: after ? bi + 1 : bi }), "block")}
                          >
                            <div className="mb-1.5 flex items-center gap-1" {...dragProps({ kind: "block", section: si, index: bi })}>
                              <GripVertical className="h-3.5 w-3.5 cursor-grab" style={{ color: "var(--text-4)" }} />
                              <span className="text-[11px] uppercase tracking-wider" style={{ color: "var(--text-3)" }}>{BLOCK_TYPES.find((t) => t.type === block.type)?.label}</span>
                              <span className="ml-auto" />
                              <button className={iconButton} disabled={bi === 0} onClick={() => moveBlock({ section: si, index: bi }, { section: si, index: bi - 1 })} aria-label="Move up"><ArrowUp className="h-3.5 w-3.5" /></button>
                              <button className={iconButton} disabled={bi === section.blocks.length - 1} onClick={() => moveBlock({ section: si, index: bi }, { section: si, index: bi + 2 })} aria-label="Move down"><ArrowDown className="h-3.5 w-3.5" /></button>
                              <button className={iconButton} onClick={() => setBlocks(si, (all) => [...all.slice(0, bi + 1), { ...structuredClone(block), id: newId() }, ...all.slice(bi + 1)])} aria-label="Duplicate"><Copy className="h-3.5 w-3.5" /></button>
                              <button className={iconButton} onClick={() => setBlocks(si, (all) => all.filter((_, j) => j !== bi))} aria-label="Delete"><Trash2 className="h-3.5 w-3.5" /></button>
                            </div>
                            <BlockFields block={block} studyId={study.id} onChange={(next) => setBlocks(si, (all) => all.map((b, j) => (j === bi ? next : b)))} />
                          </div>
                        </div>
                      ))}
                      {/* A drop zone after the last block, so a block can land at the very end (or in an empty section) */}
                      <div {...dropProps(() => ({ kind: "block", section: si, index: section.blocks.length }), "block")}>
                        <DropLine show={drag?.kind === "block" && sameSpot(drop, { kind: "block", section: si, index: section.blocks.length })} />
                        <div className="flex flex-wrap gap-1 pt-1">
                          {BLOCK_TYPES.map(({ type, label }) => (
                            <button key={type} className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[11px] hover:bg-[var(--surface-hover)]" style={{ color: "var(--text-3)" }} onClick={() => setBlocks(si, (all) => [...all, emptyBlock(type as BlockType)])}>
                              <Plus className="h-3 w-3" />{label}
                            </button>
                          ))}
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            )
          })}
          <div {...dropProps(() => ({ kind: "section", index: study.sections.length }), "section")}>
            <DropLine show={drag?.kind === "section" && sameSpot(drop, { kind: "section", index: study.sections.length })} />
          </div>
          <button className="mt-2 inline-flex items-center gap-1.5 text-sm" style={{ color: "var(--text-3)" }} onClick={addSection}><Plus className="h-4 w-4" />Add a section</button>
          <p className="mt-8 text-[11px]" style={{ color: "var(--text-4)" }}>Saves to content/case-studies/{study.id}.md</p>
        </aside>

        {/* ── Right: the real page, or the Markdown file it will save ── */}
        <section className="relative min-w-0 flex-1 overflow-hidden" style={{ background: "var(--surface)" }}>
          {showMarkdown && (
            <pre className="absolute inset-0 z-10 overflow-auto whitespace-pre-wrap p-6 text-xs leading-relaxed" style={{ background: "var(--bg)", color: "var(--text-2)", fontFamily: "ui-monospace, monospace" }}>{markdown}</pre>
          )}
          <iframe
            ref={frameRef}
            src="/edit/preview"
            title="Preview"
            className="mx-auto block h-full border-0 transition-[width]"
            style={{ width: phone ? 390 : "100%", background: "var(--bg)" }}
          />
        </section>
      </div>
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
    const response = await fetch("/api/edit", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "create", id, title }) }).catch(() => null)
    const data = await response?.json().catch(() => null)
    if (!response?.ok) return setProblem(data?.error ?? "Couldn't create it")
    router.push(`/edit/${id}`)
  }
  return (
    <form onSubmit={create} className="rounded-xl border p-4" style={{ borderColor: "var(--border-2)" }}>
      <p className="section-label mb-3">New case study</p>
      <div className="grid grid-cols-[1.4fr_1fr_auto] items-end gap-2">
        <TextInput label="Title" value={title} onChange={(t) => { setTitle(t); if (!idTouched) setId(slugify(t)) }} />
        <TextInput label="Address" hint={id ? `/${id}` : ""} value={id} onChange={(v) => { setIdTouched(true); setId(slugify(v)) }} />
        <button className="rounded-md px-3 py-1.5 text-sm disabled:opacity-40" style={{ background: "var(--text)", color: "var(--bg)" }} disabled={!title || !id}>Create</button>
      </div>
      {problem && <p className="mt-2 text-xs" style={{ color: "hsl(var(--destructive))" }}>{problem}</p>}
    </form>
  )
}
