// The case study editor's requests: save a draft, publish or discard it, create a case study,
// upload an image or video, list the site's images and videos, and read both versions of a file.
// Local only: this file is a route only under `npm run edit` (see pageExtensions in
// next.config.mjs), and every request is checked again below, as a second lock.
import { existsSync, mkdirSync, readdirSync, statSync, writeFileSync } from "node:fs"
import path from "node:path"
import { NextResponse, type NextRequest } from "next/server"
// sharp: the image library Next.js itself uses to resize images, so it's already installed
import sharp from "sharp"
import { ID_PATTERN, newCaseStudy, slugify } from "@/lib/case-study"
import { discardDraft, hasHandBuiltPage, listForEditor, publishDraft, readMarkdown, writeCaseStudy } from "@/lib/case-study-files"
import { pushCaseStudy, pushedMarkdown } from "@/lib/case-study-git"

const PUBLIC = path.join(process.cwd(), "public")
const LOCAL_HOSTS = new Set(["localhost", "127.0.0.1", "[::1]"])
// Photos only. SVG files can contain scripts, which would run if someone opened the file
// directly on the site, so an SVG has to be added to public/ by hand instead.
const IMAGE_TYPES: Record<string, string> = { "image/png": "png", "image/jpeg": "jpg", "image/webp": "webp", "image/gif": "gif", "image/avif": "avif" }
const VIDEO_TYPES: Record<string, string> = { "video/mp4": "mp4", "video/quicktime": "mov", "video/webm": "webm" }
const MAX_IMAGE_BYTES = 15 * 1024 * 1024

// JPEG and PNG uploads are saved as WebP, at most 2400px wide. A phone photo is often 3 to 5 MB
// (one 2.9 MB photo even made "Push to git" fail); as WebP it's usually under 0.3 MB and looks
// the same on the page, which shows images at most about 1200px wide (2400 for sharp screens).
// - rotate() with no angle applies the photo's orientation tag (phones store "this way up"
//   separately), so the saved file isn't sideways.
// - PNGs are often screenshots with text, so they use near-lossless mode, which keeps edges crisp.
// - GIFs (they can be animated), WebP and AVIF are already web formats and are kept as they are.
// 📖 Learn: WebP, lossy vs near-lossless compression, EXIF orientation
const CONVERT_TO_WEBP = new Set(["image/jpeg", "image/png"])
const MAX_IMAGE_WIDTH = 2400

async function toWebp(bytes: Buffer, type: string): Promise<Buffer> {
  const image = sharp(bytes).rotate().resize({ width: MAX_IMAGE_WIDTH, withoutEnlargement: true })
  return type === "image/png" ? image.webp({ nearLossless: true, quality: 80 }).toBuffer() : image.webp({ quality: 82 }).toBuffer()
}
const MAX_VIDEO_BYTES = 100 * 1024 * 1024 // big files slow the site down for everyone: compress first
const MEDIA_FILE = /\.(png|jpe?g|webp|gif|avif|svg|mp4|mov|webm)$/i

/**
 * Null if the request may go ahead, else the response refusing it.
 *  • only in the editor's dev server (never in a build, never under plain `npm run dev`)
 *  • only addressed to this computer (`npm run edit` also listens on 127.0.0.1 only)
 *  • changes only from the editor's own page: a website open in another tab can send
 *    requests to localhost too, and the browser's Origin header tells the two apart
 * 📖 Learn: CSRF (cross-site request forgery), the Origin and Sec-Fetch-Site headers
 */
function refuse(request: NextRequest, changesThings: boolean): NextResponse | null {
  if (process.env.NODE_ENV !== "development" || process.env.CASE_STUDY_EDITOR !== "1") {
    return new NextResponse("Not found", { status: 404 })
  }
  const url = new URL(request.url)
  if (!LOCAL_HOSTS.has(url.hostname)) return new NextResponse("Local only", { status: 403 })
  if (changesThings) {
    const origin = request.headers.get("origin")
    const site = request.headers.get("sec-fetch-site")
    if (origin !== url.origin || (site !== null && site !== "same-origin")) {
      return new NextResponse("Only the editor itself can make changes", { status: 403 })
    }
  }
  return null
}

const error = (message: string, status = 400) => NextResponse.json({ error: message }, { status })

/**
 * GET ?media: every image and video in public/images and public/videos, newest first, for the picker.
 * GET ?markdown=<id>: the published and draft Markdown, for the "what will change" review.
 */
export async function GET(request: NextRequest) {
  const refused = refuse(request, false)
  if (refused) return refused
  const params = new URL(request.url).searchParams
  const id = params.get("markdown")
  if (id !== null) {
    if (!ID_PATTERN.test(id)) return error("Unknown case study")
    // pushed: the file as it is on GitHub's main, so the editor knows whether there's anything to push
    return NextResponse.json({ published: readMarkdown(id), draft: readMarkdown(id, true), pushed: await pushedMarkdown(id) })
  }
  const files: { src: string; modified: number }[] = []
  const walk = (dir: string) => {
    if (!existsSync(dir)) return
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      if (files.length >= 4000) return
      const full = path.join(dir, entry.name)
      if (entry.isDirectory()) walk(full)
      else if (MEDIA_FILE.test(entry.name)) {
        files.push({ src: "/" + path.relative(PUBLIC, full).split(path.sep).join("/"), modified: statSync(full).mtimeMs })
      }
    }
  }
  walk(path.join(PUBLIC, "images"))
  walk(path.join(PUBLIC, "videos"))
  files.sort((a, b) => b.modified - a.modified)
  return NextResponse.json({ media: files.map((f) => f.src) })
}

/** A free file name in `dir`: "photo.jpg", else "photo-2.jpg", "photo-3.jpg"… */
function freeName(dir: string, base: string, ext: string): string {
  let name = `${base}.${ext}`
  for (let n = 2; existsSync(path.join(dir, name)); n++) name = `${base}-${n}.${ext}`
  return name
}

export async function POST(request: NextRequest) {
  const refused = refuse(request, true)
  if (refused) return refused

  // Uploads come as a form with the file in it; everything else as JSON
  if (request.headers.get("content-type")?.startsWith("multipart/form-data")) {
    const form = await request.formData()
    const id = String(form.get("id") ?? "")
    const file = form.get("file")
    if (!ID_PATTERN.test(id)) return error("Unknown case study")
    if (!(file instanceof File)) return error("No file")
    const isVideo = file.type in VIDEO_TYPES
    const ext = IMAGE_TYPES[file.type] ?? VIDEO_TYPES[file.type]
    if (!ext) return error("Use a PNG, JPEG, WebP, GIF or AVIF image, or an MP4, MOV or WebM video (SVGs have to be added by hand)")
    if (file.size > (isVideo ? MAX_VIDEO_BYTES : MAX_IMAGE_BYTES)) return error(isVideo ? "That video is over 100 MB: compress it first" : "That image is over 15 MB")
    const folder = isVideo ? ["videos", "projects", id] : ["images", "projects", id]
    const dir = path.join(PUBLIC, ...folder)
    mkdirSync(dir, { recursive: true })
    let bytes: Buffer = Buffer.from(await file.arrayBuffer())
    let savedExt = ext
    if (CONVERT_TO_WEBP.has(file.type)) {
      try {
        bytes = await toWebp(bytes, file.type)
        savedExt = "webp"
      } catch {
        return error("Couldn't read that image: is the file damaged?")
      }
    }
    const name = freeName(dir, slugify(file.name.replace(/\.[^.]+$/, "")) || (isVideo ? "video" : "image"), savedExt)
    writeFileSync(path.join(dir, name), bytes)
    return NextResponse.json({ src: `/${folder.join("/")}/${name}` })
  }

  const body = await request.json().catch(() => null)
  /** Runs one action, turning any problem (a failed check, a missing file) into a readable error. */
  const attempt = (action: () => unknown) => {
    try {
      return NextResponse.json(action() ?? { ok: true })
    } catch (err) {
      return error(err instanceof Error ? err.message : "Something went wrong")
    }
  }
  // Saving only ever writes the draft. The published file changes only through "publish".
  if (body?.action === "save") return attempt(() => ({ study: writeCaseStudy(body.study, true) }))
  // "Push to git": the saved file (and its uploads) to GitHub's main, which Vercel deploys.
  // See lib/case-study-git.ts for how only this case study's files go out.
  if (body?.action === "push") {
    const id = String(body.id ?? "")
    if (!ID_PATTERN.test(id)) return error("Unknown case study")
    const result = await pushCaseStudy(id, String(body.title ?? ""))
    return "error" in result ? error(result.error, 409) : NextResponse.json(result)
  }
  if (body?.action === "publish" || body?.action === "discard") {
    const id = String(body.id ?? "")
    if (!ID_PATTERN.test(id)) return error("Unknown case study")
    return body.action === "publish" ? attempt(() => ({ study: publishDraft(id) })) : attempt(() => discardDraft(id))
  }
  if (body?.action === "create") {
    const id = String(body.id ?? "")
    const title = String(body.title ?? "").trim()
    if (!ID_PATTERN.test(id)) return error("The address should be lowercase letters, numbers and dashes")
    if (!title) return error("Give it a title")
    if (listForEditor().some((s) => s.id === id)) return error(`There's already a case study called "${id}"`)
    // A folder already in app/ (a page, /api, /edit…) owns that address
    if (existsSync(path.join(process.cwd(), "app", id)) || hasHandBuiltPage(id)) {
      return error(`/${id} is already a page on the site`)
    }
    // A new case study starts as a draft: nothing enters git until it's published
    return NextResponse.json({ study: writeCaseStudy(newCaseStudy(id, title), true) })
  }
  return error("Unknown request")
}
