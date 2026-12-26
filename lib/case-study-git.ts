// "Push to git" in the case study editor (only under `npm run edit`): sends one case study's
// saved file, and the images and videos uploaded for it, to GitHub's main branch. Vercel then
// deploys it, so it's live a couple of minutes later.
//
// Only those files go out, whatever else is going on in this folder: other uncommitted
// changes, or a different branch checked out. To manage that, the commit isn't made on the
// current branch. It's built on top of GitHub's main using a temporary index (git's list of
// "what the next commit contains"):
//   1. fetch GitHub's main
//   2. start a temporary index from it, and add just this case study's files from disk
//   3. turn that index into a commit whose parent is GitHub's main
//   4. push that commit as the new main
// So the commit is GitHub's main plus this one case study, and the push is always a simple
// fast-forward. If someone else pushed in between, GitHub refuses and nothing changes.
// 📖 Learn: git plumbing (read-tree, write-tree, commit-tree), GIT_INDEX_FILE
import { execFile } from "node:child_process"
import { existsSync, rmSync } from "node:fs"
import os from "node:os"
import path from "node:path"
import { promisify } from "node:util"

const run = promisify(execFile)

// Which remote to push to. Only tests change it (to a throwaway local repository).
const REMOTE = process.env.CASE_STUDY_PUSH_REMOTE || "origin"
const REPO_URL = "https://github.com/RichardLi-1/richardli.dev"

export type PushResult = { commit: string; url: string } | { nothing: true } | { error: string }

/** Runs git in this folder. execFile passes the arguments as a list, so nothing is read by a shell. */
async function gitRaw(args: string[], env: Record<string, string> = {}): Promise<string> {
  const { stdout } = await run("git", args, { cwd: process.cwd(), env: { ...process.env, ...env }, maxBuffer: 10 * 1024 * 1024 })
  return stdout
}
/** The same, with the trailing newline git prints after a hash trimmed off. */
const git = async (args: string[], env: Record<string, string> = {}) => (await gitRaw(args, env)).trim()

export async function pushCaseStudy(id: string, title: string): Promise<PushResult> {
  // The case study's saved file, plus its upload folders if it has any
  const files = [
    `content/case-studies/${id}.md`,
    `public/images/projects/${id}`,
    `public/videos/projects/${id}`,
  ].filter((p) => existsSync(path.join(process.cwd(), p)))
  if (!files.some((f) => f.endsWith(".md"))) return { error: "Save the draft first: there's no saved file to push yet." }

  const index = path.join(os.tmpdir(), `case-study-push-${process.pid}-${Date.now()}`)
  const withIndex = { GIT_INDEX_FILE: index }
  try {
    await git(["fetch", "--quiet", REMOTE, "main"]) // FETCH_HEAD = GitHub's main right now
    const base = await git(["rev-parse", "FETCH_HEAD"])
    await git(["read-tree", base], withIndex)
    await git(["add", "--", ...files], withIndex)
    const tree = await git(["write-tree"], withIndex)
    if (tree === (await git(["rev-parse", `${base}^{tree}`]))) return { nothing: true }

    const message = `Case study: update ${title || id} (from the editor)`
    const commit = await git(["commit-tree", tree, "-p", base, "-m", message])
    await git(["push", "--quiet", REMOTE, `${commit}:refs/heads/main`])
    await git(["fetch", "--quiet", REMOTE, "main"]) // so this folder's copy of GitHub's main includes it
    return { commit, url: `${REPO_URL}/commit/${commit}` }
  } catch (err) {
    const text = String((err as { stderr?: string }).stderr || err)
    if (/non-fast-forward|rejected|fetch first/i.test(text)) {
      return { error: "GitHub's main changed while pushing. Nothing was sent: try Push again." }
    }
    return { error: `Push failed: ${text.split("\n").filter(Boolean).slice(-2).join(" ").slice(0, 300)}` }
  } finally {
    rmSync(index, { force: true }) // the temporary index is only needed while building the commit
  }
}

/** The case study's file as it is on GitHub's main (as of the last fetch), or null if it isn't there yet. */
export async function pushedMarkdown(id: string): Promise<string | null> {
  try {
    return await gitRaw(["show", `${REMOTE}/main:content/case-studies/${id}.md`]) // untrimmed: compared with the file
  } catch {
    return null
  }
}
