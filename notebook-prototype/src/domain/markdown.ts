import { segOf, videoOf } from "../data/catalog"
import { CONCEPT_BY_ID } from "../data/concepts"
import { fmt, fmtRange } from "./time"
import type { Block, Inline, Note } from "./types"
import { watchUrl } from "./youtube"

function citeLink(seg: string, at: number): string {
  const s = segOf(seg)
  const v = s ? videoOf(s.videoId) : undefined
  if (!s || !v) return ""
  return `[${v.short} ${fmt(at)}](${watchUrl(v.youtubeId, at)})`
}

export function inlineMd(inl: Inline[]): string {
  return inl
    .map((n) => {
      if (n.t === "text") return n.v
      if (n.t === "b") return `**${n.v}**`
      return citeLink(n.seg, n.at)
    })
    .join("")
    .trim()
}

function blockMd(b: Block): string {
  switch (b.kind) {
    case "h":
      return `## ${b.text}`
    case "text":
      return inlineMd(b.inl)
    case "ai":
      return `${inlineMd(b.inl)}\n\n<sub>AI 整理${b.edited ? "（已改写）" : ""}${b.question ? `，来自提问「${b.question}」` : ""}</sub>`
    case "clip": {
      const s = segOf(b.seg)
      const v = s ? videoOf(s.videoId) : undefined
      const src = v ? `[${v.short} ${fmtRange(b.start, b.end)}](${watchUrl(v.youtubeId, b.start)})` : ""
      const quote = `> 「${b.quote}」\n> —— ${src}`
      return b.comment ? `${quote}\n\n${b.comment}` : quote
    }
    case "question":
      return `- [${b.resolved ? "x" : " "}] 疑问：${b.text}`
    case "compare": {
      const head = ["", ...b.cols.map((id) => videoOf(id)?.short ?? id)]
      const lines = [`**讲法对照：${CONCEPT_BY_ID[b.conceptId]?.name ?? b.conceptId}**`, "", `| ${head.join(" | ")} |`, `|${head.map(() => " --- ").join("|")}|`]
      for (const r of b.rows) {
        lines.push(`| ${r.label} | ${b.cols.map((id) => inlineMd(r.cells[id] ?? []).replace(/\|/g, "\\|")).join(" | ")} |`)
      }
      return lines.join("\n")
    }
  }
}

export function sourcesOf(note: Note): string[] {
  const ids = new Set<string>()
  for (const b of note.blocks) {
    const segs: string[] = []
    if (b.kind === "clip") segs.push(b.seg)
    if (b.kind === "text" || b.kind === "ai") b.inl.forEach((n) => n.t === "cite" && segs.push(n.seg))
    if (b.kind === "compare") b.rows.forEach((r) => Object.values(r.cells).forEach((c) => c.forEach((n) => n.t === "cite" && segs.push(n.seg))))
    for (const s of segs) {
      const seg = segOf(s)
      if (seg) ids.add(seg.videoId)
    }
  }
  return [...ids]
}

export function noteToMarkdown(note: Note): string {
  const body = note.blocks.map(blockMd).join("\n\n")
  const sources = sourcesOf(note)
    .map((id) => videoOf(id))
    .filter((v) => Boolean(v))
    .map((v) => `- ${v!.channel}：[${v!.title}](${watchUrl(v!.youtubeId)})`)
  return `# ${note.title}\n\n${body}\n\n---\n\n### 出处\n\n${sources.join("\n")}\n`
}
