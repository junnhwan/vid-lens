import { segOf, VIDEOS, videoOf } from "../data/catalog"
import { CONCEPT_BY_ID, CONCEPTS, conceptOrder } from "../data/concepts"
import {
  MAIN_OVERVIEW,
  MAIN_OVERVIEW_BASE,
  MAIN_OVERVIEW_GAP,
  MAIN_RECS,
  MAIN_ROUTE,
} from "../data/curated"
import { parseMarkup } from "./markup"
import type {
  Concept,
  Inline,
  Notebook,
  RecDef,
  RecGroup,
  RouteStop,
  Segment,
  SourceEntry,
  Video,
} from "./types"

export function entryOf(nb: Notebook, videoId: string): SourceEntry | undefined {
  return nb.sources.find((s) => s.videoId === videoId)
}

export function isReady(nb: Notebook, videoId: string): boolean {
  return entryOf(nb, videoId)?.status === "ready"
}

export function readyIds(nb: Notebook): string[] {
  return nb.sources.filter((s) => s.status === "ready").map((s) => s.videoId)
}

export function readyVideos(nb: Notebook): Video[] {
  return readyIds(nb)
    .map((id) => videoOf(id))
    .filter((v): v is Video => Boolean(v))
}

export function pendingEntries(nb: Notebook): SourceEntry[] {
  return nb.sources.filter((s) => s.status !== "ready" && s.status !== "failed")
}

/** Selected sources that can actually be used right now. */
export function scopeOf(nb: Notebook): string[] {
  const ready = new Set(readyIds(nb))
  return nb.selected.filter((id) => ready.has(id))
}

export interface CoverageItem {
  video: Video
  segs: Segment[]
  depth: number
}

export function coverage(nb: Notebook, conceptId: string, ids: string[] = readyIds(nb)): CoverageItem[] {
  const allowed = new Set(ids)
  const out: CoverageItem[] = []
  for (const id of readyIds(nb)) {
    if (!allowed.has(id)) continue
    const video = videoOf(id)
    if (!video) continue
    const segs = video.segments.filter((s) => s.relevance !== "aside" && s.concepts.includes(conceptId))
    if (segs.length) out.push({ video, segs, depth: Math.max(...segs.map((s) => s.depth)) })
  }
  return out
}

export type Level = "gap" | "thin" | "ok"

export function levelOf(cov: CoverageItem[]): Level {
  if (cov.length === 0) return "gap"
  if (cov.length >= 2 && cov.some((c) => c.depth === 3)) return "ok"
  return "thin"
}

export const LEVEL_LABEL: Record<Level, string> = { gap: "空缺", thin: "薄弱", ok: "充分" }

export function bestSegment(segs: Segment[]): Segment {
  return [...segs].sort((a, b) => {
    if (b.depth !== a.depth) return b.depth - a.depth
    if (a.relevance !== b.relevance) return a.relevance === "core" ? -1 : 1
    return b.end - b.start - (a.end - a.start)
  })[0]
}

/** Concepts the ready videos actually cover. */
export function coveredConcepts(nb: Notebook): Concept[] {
  const ids = new Set<string>()
  for (const v of readyVideos(nb)) {
    for (const s of v.segments) {
      if (s.relevance === "aside") continue
      s.concepts.forEach((c) => ids.add(c))
    }
  }
  return CONCEPTS.filter((c) => ids.has(c.id))
}

/** Covered concepts plus the goal's uncovered ones, so gaps stay visible. */
export function conceptsOf(nb: Notebook): Concept[] {
  const ids = new Set([...nb.goalConcepts, ...coveredConcepts(nb).map((c) => c.id)])
  return CONCEPTS.filter((c) => ids.has(c.id))
}

export function inferGoalConcepts(text: string): string[] {
  const q = text.toLowerCase()
  return CONCEPTS.filter((c) => c.aliases.some((a) => q.includes(a.toLowerCase()))).map((c) => c.id)
}

export interface Stop extends RouteStop {
  /** Default segment id; overrides are stored under this key. */
  key: string
  segment: Segment
  video: Video
  auto: boolean
}

export function routeOf(nb: Notebook): Stop[] {
  const stops: { stop: RouteStop; auto: boolean }[] = []
  if (nb.curated) {
    for (const s of MAIN_ROUTE) {
      const seg = segOf(s.seg)
      if (seg && isReady(nb, seg.videoId)) stops.push({ stop: s, auto: false })
    }
  }
  const wanted = nb.curated ? nb.goalConcepts : conceptsOf(nb).map((c) => c.id)
  for (const cid of wanted) {
    if (stops.some((s) => s.stop.conceptId === cid)) continue
    const cov = coverage(nb, cid)
    if (!cov.length) continue
    const seg = bestSegment(cov.flatMap((c) => c.segs.filter((s) => s.relevance === "core")).concat(cov.flatMap((c) => c.segs)))
    const stop: RouteStop = { label: CONCEPT_BY_ID[cid].name, conceptId: cid, seg: seg.id }
    const order = conceptOrder(cid)
    const at = stops.findIndex((s) => conceptOrder(s.stop.conceptId) > order)
    if (at === -1) stops.push({ stop, auto: true })
    else stops.splice(at, 0, { stop, auto: true })
  }
  return stops.map(({ stop, auto }) => {
    const override = nb.routeOverrides[stop.seg]
    const overrideSeg = override ? segOf(override) : undefined
    const seg = overrideSeg && isReady(nb, overrideSeg.videoId) ? overrideSeg : segOf(stop.seg)!
    return { ...stop, key: stop.seg, seg: seg.id, segment: seg, video: videoOf(seg.videoId)!, auto }
  })
}

export function altsFor(nb: Notebook, stop: Stop): Segment[] {
  return coverage(nb, stop.conceptId)
    .flatMap((c) => c.segs)
    .filter((s) => s.id !== stop.seg && s.depth >= 2)
}

export interface OverviewData {
  paragraphs: { inl: Inline[]; from?: string }[]
  gap?: Inline[]
  basedOn: string[]
  pending: Video[]
  generated: boolean
}

export function overviewOf(nb: Notebook): OverviewData {
  const ready = readyIds(nb)
  const curatedOk = nb.curated && MAIN_OVERVIEW_BASE.every((id) => ready.includes(id))
  if (curatedOk) {
    const paragraphs: OverviewData["paragraphs"] = MAIN_OVERVIEW.map((p) => ({ inl: parseMarkup(p) }))
    for (const id of nb.merged) {
      const v = videoOf(id)
      if (v && ready.includes(id) && v.contribution) paragraphs.push({ inl: parseMarkup(v.contribution), from: id })
    }
    const modernGaps = ["rope", "kv", "gqa"].filter((c) => coverage(nb, c).length === 0)
    let gap: Inline[] | undefined
    if (modernGaps.length === 3) gap = parseMarkup(MAIN_OVERVIEW_GAP)
    else if (modernGaps.length > 0)
      gap = parseMarkup(`资料里还没有视频讲到 **${modernGaps.map((c) => CONCEPT_BY_ID[c].name).join("、")}**。`)
    const based = [...MAIN_OVERVIEW_BASE, ...nb.merged.filter((id) => ready.includes(id))]
    const pending = ready
      .filter((id) => !based.includes(id))
      .map((id) => videoOf(id))
      .filter((v): v is Video => Boolean(v))
    return { paragraphs, gap, basedOn: based, pending, generated: false }
  }
  return generatedOverview(nb)
}

function generatedOverview(nb: Notebook): OverviewData {
  const videos = readyVideos(nb)
  if (!videos.length) return { paragraphs: [], basedOn: [], pending: [], generated: true }
  const concepts = conceptsOf(nb).filter((c) => coverage(nb, c.id).length > 0)
  const shared = concepts
    .map((c) => ({ c, n: coverage(nb, c.id).length }))
    .filter((x) => x.n >= 2)
    .sort((a, b) => b.n - a.n)
    .slice(0, 3)
  const paragraphs: OverviewData["paragraphs"] = []
  let first = `这 ${videos.length} 条视频共讲到 ${concepts.length} 个知识点。`
  if (shared.length)
    first += `其中 ${shared.map((x) => `**${x.c.name}**`).join("、")} 被多条视频同时讲到，适合对照着看。`
  paragraphs.push({ inl: parseMarkup(first) })
  for (const v of videos.slice(0, 6)) {
    const core = v.segments.filter((s) => s.relevance === "core")
    const seg = core.length ? bestSegment(core) : v.segments[0]
    paragraphs.push({ inl: parseMarkup(`**${v.short}** 偏${v.angle}：${v.gist} [[${seg.id}]]`) })
  }
  const gaps = nb.goalConcepts.filter((c) => coverage(nb, c).length === 0)
  const gap = gaps.length
    ? parseMarkup(`你的目标里，**${gaps.map((c) => CONCEPT_BY_ID[c].name).join("、")}** 还没有视频讲到。`)
    : undefined
  return { paragraphs, gap, basedOn: videos.map((v) => v.id), pending: [], generated: true }
}

export interface RecView {
  def: RecDef
  video: Video
  entry?: SourceEntry
  dismissed: boolean
  questionMatch?: string
}

function metaText(v: Video): { field: string; text: string }[] {
  return [
    { field: "标题", text: v.title.replace(/-/g, " ") },
    { field: "公开章节", text: v.chapters.map((c) => c.title).join(" | ") },
    { field: "公开简介", text: v.description },
  ]
}

/** Concepts that can be inferred from public metadata alone. */
export function metaConcepts(v: Video): { ids: string[]; basis: string[] } {
  const ids = new Set<string>()
  const basis = new Set<string>()
  for (const { field, text } of metaText(v)) {
    const low = text.toLowerCase()
    for (const c of CONCEPTS) {
      if (c.aliases.some((a) => a.length > 2 && low.includes(a.toLowerCase()))) {
        ids.add(c.id)
        basis.add(field)
      }
    }
  }
  return { ids: [...ids], basis: [...basis] }
}

function genericRecs(nb: Notebook): RecDef[] {
  const inNb = new Set(nb.sources.map((s) => s.videoId))
  const gaps = new Set(nb.goalConcepts.filter((c) => coverage(nb, c).length === 0))
  const thin = new Set(
    conceptsOf(nb)
      .map((c) => c.id)
      .filter((c) => levelOf(coverage(nb, c)) === "thin"),
  )
  const channels = new Set(
    nb.sources.map((s) => videoOf(s.videoId)?.channel).filter((c): c is string => Boolean(c)),
  )
  const recs: { def: RecDef; score: number }[] = []
  for (const v of VIDEOS) {
    if (inNb.has(v.id)) continue
    const { ids, basis } = metaConcepts(v)
    const fills = ids.filter((c) => gaps.has(c))
    const deepens = ids.filter((c) => thin.has(c))
    const sameSeries = channels.has(v.channel)
    const score = fills.length * 2 + deepens.length + (sameSeries ? 0.5 : 0)
    if (score <= 0.5 && !(sameSeries && ids.length)) continue
    let group: RecGroup = "加深"
    let reason: string
    const names = (list: string[]) => list.map((c) => `「${CONCEPT_BY_ID[c].name}」`).join("")
    if (fills.length) {
      group = "补空缺"
      reason = `公开信息（${basis.join("、")}）提到${names(fills)}，这是你的目标里资料还没覆盖的部分。`
    } else if (deepens.length) {
      reason = `${names(deepens)}在你的资料里讲得还不多，这条视频的${basis.join("、")}与之相关。`
    } else {
      group = "接着看"
      reason = `与你已加入的 ${v.channel} 视频同属一个频道，${basis.join("、")}显示它与本主题相关。`
    }
    recs.push({
      def: {
        id: `gen-${v.id}`,
        videoId: v.id,
        group,
        match: fills.length ? "高" : "中",
        reason,
        basis: sameSeries ? [...basis, "同一频道"] : basis,
        expects: ids,
      },
      score,
    })
  }
  return recs.sort((a, b) => b.score - a.score).map((r) => r.def)
}

export function recsOf(nb: Notebook): RecView[] {
  const defs = nb.curated ? MAIN_RECS : genericRecs(nb)
  const questions = nb.notes.flatMap((n) => n.blocks).flatMap((b) => (b.kind === "question" ? [b.text] : []))
  return defs
    .map((def) => {
      const video = videoOf(def.videoId)!
      const hint = def.questionHint
      return {
        def,
        video,
        entry: entryOf(nb, def.videoId),
        dismissed: nb.dismissed.includes(def.id),
        questionMatch: hint ? questions.find((q) => q.includes(hint)) : undefined,
      }
    })
    .filter((r) => Boolean(r.video))
}

/** After a recommended video is ready, compare what was expected with what was found. */
export function fulfillment(nb: Notebook, rec: RecView) {
  if (!rec.entry || rec.entry.status !== "ready") return null
  const found = rec.def.expects.map((cid) => {
    const segs = rec.video.segments.filter((s) => s.relevance !== "aside" && s.concepts.includes(cid))
    return { conceptId: cid, seg: segs.length ? bestSegment(segs) : undefined }
  })
  const extra = [
    ...new Set(
      rec.video.segments
        .filter((s) => s.relevance === "core")
        .flatMap((s) => s.concepts)
        .filter((c) => !rec.def.expects.includes(c)),
    ),
  ]
  return { found, extra, nb: nb.id }
}

export function totalDuration(videos: Video[]): number {
  return videos.reduce((a, v) => a + v.duration, 0)
}

export function segmentsAt(video: Video, t: number): Segment | undefined {
  return video.segments.find((s) => t >= s.start && t < s.end) ?? video.segments[video.segments.length - 1]
}

export function lineAt(seg: Segment | undefined, t: number) {
  if (!seg || !seg.lines.length) return undefined
  let cur = seg.lines[0]
  for (const l of seg.lines) if (l.t <= t) cur = l
  return cur
}
