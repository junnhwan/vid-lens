import { segOf } from "../data/catalog"
import { lineAt } from "./selectors"
import type { AnswerBlock, Block, CompareRow, Inline, Turn } from "./types"

let counter = 0

export function uid(prefix = "b"): string {
  counter = (counter + 1) % 1e6
  return `${prefix}-${Date.now().toString(36)}-${counter.toString(36)}${Math.random().toString(36).slice(2, 5)}`
}

/** A clip around time `at` (or the start of the segment): the current line plus the next one. */
export function clipFrom(segId: string, at?: number): Block | null {
  const seg = segOf(segId)
  if (!seg) return null
  const cur = lineAt(seg, at ?? seg.start)
  const i = cur ? seg.lines.indexOf(cur) : -1
  const lines = i >= 0 ? seg.lines.slice(i, i + 2) : []
  const start = lines[0]?.t ?? seg.start
  const after = i >= 0 ? seg.lines[i + 2] : undefined
  const end = Math.min(seg.end, after ? after.t : Math.max(start + 20, seg.end))
  return {
    id: uid(),
    kind: "clip",
    seg: seg.id,
    start,
    end,
    quote: lines.map((l) => l.text).join("") || seg.gist,
  }
}

/** A single transcript line as a clip. */
export function clipLine(segId: string, lineT: number): Block | null {
  const seg = segOf(segId)
  if (!seg) return null
  const i = seg.lines.findIndex((l) => l.t === lineT)
  if (i < 0) return clipFrom(segId, lineT)
  const next = seg.lines[i + 1]
  return {
    id: uid(),
    kind: "clip",
    seg: seg.id,
    start: lineT,
    end: next ? next.t : seg.end,
    quote: seg.lines[i].text,
  }
}

function flatten(blocks: AnswerBlock[]): Inline[] {
  const out: Inline[] = []
  for (const b of blocks) {
    if (b.kind === "p") {
      if (out.length) out.push({ t: "text", v: "\n" })
      out.push(...b.inl)
    } else if (b.kind === "list") {
      for (const item of b.items) {
        if (out.length) out.push({ t: "text", v: "\n" })
        out.push({ t: "text", v: "· " }, ...item)
      }
    }
  }
  return out
}

/** Turns an answer into note blocks: prose becomes one AI block, tables stay tables. */
export function blocksFromTurn(turn: Turn): Block[] {
  const out: Block[] = []
  const prose = flatten(turn.answer.blocks.filter((b) => b.kind === "p" || b.kind === "list"))
  const table = turn.answer.blocks.find((b) => b.kind === "compare")
  if (table && table.kind === "compare") {
    out.push({ id: uid(), kind: "compare", conceptId: table.conceptId, cols: table.cols, rows: table.rows })
  }
  if (prose.length) out.push({ id: uid(), kind: "ai", inl: prose, question: turn.question })
  return out
}

export function compareBlock(conceptId: string, cols: string[], rows: CompareRow[]): Block {
  return { id: uid(), kind: "compare", conceptId, cols, rows }
}

export function aiBlock(inl: Inline[], question?: string): Block {
  return { id: uid(), kind: "ai", inl, question }
}

export function textBlock(inl: Inline[] = []): Block {
  return { id: uid(), kind: "text", inl }
}
