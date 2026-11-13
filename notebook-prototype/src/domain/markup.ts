import { segOf } from "../data/catalog"
import { tsec } from "../data/build"
import type { Inline } from "./types"

const TOKEN = /\[\[([\w-]+)(?:@([\d:]+))?\]\]|\*\*(.+?)\*\*/g

/** Parses `[[segId@m:ss]]` citations and `**bold**` into inline nodes. */
export function parseMarkup(src: string): Inline[] {
  const out: Inline[] = []
  let last = 0
  for (const m of src.matchAll(TOKEN)) {
    const idx = m.index ?? 0
    if (idx > last) out.push({ t: "text", v: src.slice(last, idx) })
    if (m[1]) {
      const seg = segOf(m[1])
      if (!seg) throw new Error(`unknown segment in markup: ${m[1]}`)
      out.push({ t: "cite", seg: seg.id, at: m[2] ? tsec(m[2]) : seg.start })
    } else if (m[3]) {
      out.push({ t: "b", v: m[3] })
    }
    last = idx + m[0].length
  }
  if (last < src.length) out.push({ t: "text", v: src.slice(last) })
  return out
}

export function inlineText(inl: Inline[]): string {
  return inl
    .map((n) => (n.t === "cite" ? "" : n.v))
    .join("")
    .replace(/\s+/g, " ")
    .trim()
}

export function citesOf(inl: Inline[]): { seg: string; at: number }[] {
  return inl.flatMap((n) => (n.t === "cite" ? [{ seg: n.seg, at: n.at }] : []))
}

export function sameInlines(a: Inline[], b: Inline[]): boolean {
  if (a.length !== b.length) return false
  return a.every((n, i) => {
    const m = b[i]
    if (n.t !== m.t) return false
    if (n.t === "cite" && m.t === "cite") return n.seg === m.seg && n.at === m.at
    return (n as { v: string }).v === (m as { v: string }).v
  })
}

export function normalizeInlines(inl: Inline[]): Inline[] {
  const out: Inline[] = []
  for (const n of inl) {
    const prev = out[out.length - 1]
    if (n.t === "text" && prev && prev.t === "text") {
      out[out.length - 1] = { t: "text", v: prev.v + n.v }
    } else if (n.t !== "text" || n.v.length > 0) {
      out.push(n)
    }
  }
  return out
}
