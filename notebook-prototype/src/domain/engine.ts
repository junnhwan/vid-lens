import { CURATED_ANSWERS, CURATED_COMPARE, type AnswerPart, type CuratedAnswer } from "../data/answers"
import { segOf, videoOf } from "../data/catalog"
import { CONCEPT_BY_ID, CONCEPTS } from "../data/concepts"
import { citesOf, parseMarkup } from "./markup"
import { bestSegment, coverage, isReady, lineAt } from "./selectors"
import { fmt, fmtRange } from "./time"
import type { Answer, AnswerBlock, AskMode, CompareRow, Inline, Notebook, Segment } from "./types"

/**
 * Mock question answering. It only ever cites segments from ready videos that
 * are inside the asking scope; anything missing is reported, never invented.
 */

export interface AskInput {
  question: string
  scope: string[]
  mode: AskMode
  contextSeg?: string
  contextAt?: number
}

export function detectConcepts(q: string): string[] {
  const low = q.toLowerCase()
  const hits: { id: string; at: number }[] = []
  for (const c of CONCEPTS) {
    let best = -1
    for (const a of c.aliases) {
      const i = low.indexOf(a.toLowerCase())
      if (i >= 0 && (best < 0 || i < best)) best = i
    }
    if (best >= 0) hits.push({ id: c.id, at: best })
  }
  return hits.sort((a, b) => a.at - b.at).map((h) => h.id)
}

const COMPARE_HINT = /对比|比较|讲法|异同/

export function ask(nb: Notebook, input: AskInput): Answer {
  const scope = input.scope.filter((id) => isReady(nb, id))
  if (!scope.length) {
    return {
      steps: [],
      blocks: [note("先在左侧勾选至少一条已准备好的视频——我只根据所选视频回答。")],
      followups: [],
      conceptIds: [],
    }
  }
  if (input.contextSeg) return explain(nb, input.contextSeg, scope, input.contextAt)

  const concepts = detectConcepts(input.question)
  if (input.mode === "compare" || (COMPARE_HINT.test(input.question) && concepts.length)) {
    const cid = concepts.find((c) => coverage(nb, c, scope).length > 0) ?? concepts[0]
    if (cid) return compare(nb, cid, scope)
    return {
      steps: [`确定范围：所选 ${scope.length} 条视频`],
      blocks: [note("没认出要对比哪个知识点。可以在问题里写明，例如“对比几种讲法：位置编码”。")],
      followups: ["对比几种讲法：Query · Key · Value", "对比几种讲法：多头注意力"],
      conceptIds: [],
    }
  }

  const curated = CURATED_ANSWERS.find((a) => a.test.test(input.question) && !(a.not && a.not.test(input.question)))
  if (curated) {
    const ans = fromCurated(nb, curated, scope)
    if (ans) return ans
  }
  if (concepts.includes("qkv") && /分别|是什么|区别|不同/.test(input.question)) {
    return compare(nb, "qkv", scope)
  }
  return generic(nb, input.question, concepts, scope)
}

function note(text: string, action?: "discover" | "scope", videoId?: string): AnswerBlock {
  return { kind: "note", inl: parseMarkup(text), action, videoId }
}

function allowed(parts: AnswerPart[], scope: string[]): AnswerPart[] {
  return parts.filter((p) => !p.needs || p.needs.every((id) => scope.includes(id)))
}

function blockCites(blocks: AnswerBlock[]) {
  return blocks.flatMap((b) => {
    if (b.kind === "p" || b.kind === "note") return citesOf(b.inl)
    if (b.kind === "list") return b.items.flatMap(citesOf)
    return b.rows.flatMap((r) => Object.values(r.cells).flatMap(citesOf))
  })
}

function stepsFor(conceptIds: string[], scope: string[], blocks: AnswerBlock[]): string[] {
  const names = conceptIds.map((c) => `「${CONCEPT_BY_ID[c].name}」`).join("")
  const cites = blockCites(blocks)
  const segs = new Set(cites.map((c) => c.seg))
  const first = cites[0]
  const firstVideo = first ? videoOf(segOf(first.seg)!.videoId) : undefined
  return [
    `确定范围：所选 ${scope.length} 条视频`,
    `检索${names || "相关"}片段，找到 ${segs.size} 处`,
    firstVideo ? `核对 ${firstVideo.short} ${fmt(first.at)} 的字幕与画面` : "核对字幕与画面",
    "组织回答，逐句标注出处",
  ]
}

function fromCurated(nb: Notebook, ca: CuratedAnswer, scope: string[]): Answer | null {
  const blocks: AnswerBlock[] = allowed(ca.parts, scope).map((p) => ({ kind: "p", inl: parseMarkup(p.text) }))
  const cited = new Set(blockCites(blocks).map((c) => segOf(c.seg)!.videoId))
  if (cited.size === 0) return null

  for (const id of scope) {
    if (cited.has(id)) continue
    const v = videoOf(id)
    if (!v) continue
    const segs = v.segments.filter(
      (s) => s.relevance !== "aside" && s.depth >= 2 && s.concepts.some((c) => ca.concepts.includes(c)),
    )
    if (!segs.length) continue
    const s = bestSegment(segs)
    blocks.push({ kind: "p", inl: parseMarkup(`**${v.short}** 也讲到了这一点：${s.gist} [[${s.id}]]`) })
    cited.add(id)
  }
  for (const [vid, text] of Object.entries(ca.missing ?? {})) {
    if (isReady(nb, vid) && !scope.includes(vid)) blocks.push(note(text, "scope", vid))
  }
  if (ca.gap && !ca.gap.unlessReady.some((id) => isReady(nb, id))) blocks.push(note(ca.gap.text, "discover"))
  return { steps: stepsFor(ca.concepts, scope, blocks), blocks, followups: ca.followups, conceptIds: ca.concepts }
}

const DEPTH_LABEL = { 1: "提及", 2: "讲到", 3: "详细" } as const
const APPROACH_ORDER = ["直觉", "数值", "推导", "论文", "代码"]

export function compare(nb: Notebook, cid: string, scope: string[]): Answer {
  const concept = CONCEPT_BY_ID[cid]
  const cov = coverage(nb, cid, scope)
  if (!cov.length) return gapAnswer(nb, [cid], scope)

  const cols = cov.map((c) => c.video.id)
  const primary: Record<string, Segment> = Object.fromEntries(cov.map((c) => [c.video.id, bestSegment(c.segs)]))
  const each = (fn: (id: string) => Inline[]) => Object.fromEntries(cols.map((id) => [id, fn(id)]))
  const cite = (s: Segment): Inline => ({ t: "cite", seg: s.id, at: s.start })

  const rows: CompareRow[] = [
    {
      label: "切入方式",
      cells: each((id) => [
        { t: "b", v: primary[id].approach ?? "讲解" },
        { t: "text", v: ` · ${primary[id].title} ` },
        cite(primary[id]),
      ]),
    },
    { label: "核心讲法", cells: each((id) => [{ t: "text", v: primary[id].gist }]) },
    {
      label: "关键比喻",
      cells: each((id) => [{ t: "text", v: primary[id].analogy ? `“${primary[id].analogy}”` : "—" }]),
    },
  ]
  const curated = CURATED_COMPARE.find((c) => c.conceptId === cid)
  for (const row of curated?.rows ?? []) {
    if (!cols.some((id) => row.cells[id])) continue
    rows.push({
      label: row.label,
      cells: each((id) => (row.cells[id] ? parseMarkup(row.cells[id]) : [{ t: "text", v: "—" }])),
    })
  }
  const depthOf = Object.fromEntries(cov.map((c) => [c.video.id, c.depth]))
  rows.push({
    label: "讲解深度",
    cells: each((id) => [{ t: "text", v: DEPTH_LABEL[depthOf[id] as 1 | 2 | 3] }]),
  })
  rows.push({ label: "适合", cells: each((id) => [{ t: "text", v: videoOf(id)!.fitFor }]) })

  const blocks: AnswerBlock[] = []
  if (cov.length === 1) {
    blocks.push(note(`所选视频里只有 ${cov[0].video.short} 讲到**${concept.name}**，暂时没法对比。`))
  } else {
    blocks.push({
      kind: "p",
      inl: parseMarkup(`所选的 ${cov.length} 条视频都讲到了**${concept.name}**，切入点各不相同：`),
    })
  }
  blocks.push({ kind: "compare", conceptId: cid, cols, rows })

  const synth = allowed(curated?.synthesis ?? [], cols)
  if (synth.length) {
    synth.forEach((p) => blocks.push({ kind: "p", inl: parseMarkup(p.text) }))
  } else if (cov.length > 1) {
    const ordered = [...cols].sort(
      (a, b) =>
        APPROACH_ORDER.indexOf(primary[a].approach ?? "代码") - APPROACH_ORDER.indexOf(primary[b].approach ?? "代码"),
    )
    const chain = ordered
      .map((id) => `**${videoOf(id)!.short}** 的${primary[id].approach ?? ""}讲法 [[${primary[id].id}]]`)
      .join("，再看 ")
    blocks.push({ kind: "p", inl: parseMarkup(`建议的观看顺序：先看 ${chain}。`) })
  }

  const outside = coverage(nb, cid).filter((c) => !scope.includes(c.video.id))
  if (outside.length) {
    blocks.push(
      note(
        `笔记本里的 ${outside.map((c) => c.video.short).join("、")} 也讲到了，但不在这次的提问范围内。`,
        "scope",
        outside[0].video.id,
      ),
    )
  }
  const followups =
    CURATED_ANSWERS.find((a) => a.concepts[0] === cid)?.followups ??
    (cid === "qkv"
      ? ["为什么要除以 √dₖ？", "Value 为什么要单独一个矩阵？", "多头注意力比单头好在哪里？"]
      : [`为什么需要${concept.short}？`, `${concept.short}在代码里怎么写？`])
  return { steps: stepsFor([cid], scope, blocks), blocks, followups, conceptIds: [cid] }
}

function gapAnswer(nb: Notebook, cids: string[], scope: string[]): Answer {
  const blocks: AnswerBlock[] = []
  for (const cid of cids) {
    const c = CONCEPT_BY_ID[cid]
    const elsewhere = coverage(nb, cid).map((x) => x.video)
    if (elsewhere.length) {
      blocks.push(
        note(
          `所选视频没有讲到**${c.name}**；笔记本里的 ${elsewhere.map((v) => v.short).join("、")} 讲到了，可以加入提问范围。`,
          "scope",
          elsewhere[0].id,
        ),
      )
    } else {
      blocks.push(
        note(`你的资料里还没有视频讲**${c.name}**，我不会凭空补充。可以去「发现」找找相关的视频。`, "discover"),
      )
    }
  }
  return { steps: stepsFor(cids, scope, blocks), blocks, followups: [], conceptIds: cids }
}

const STOP_BIGRAMS = new Set([
  "什么", "为什", "怎么", "一下", "这个", "视频", "有没", "没有", "是不", "不是", "可以", "如何",
  "哪些", "哪个", "一个", "我们", "他们", "讲讲", "说说", "解释", "到底", "是否", "会不", "不会",
])
const STOP_WORDS = new Set(["the", "is", "what", "how", "why", "and", "of", "to", "in"])

function termsOf(q: string): string[] {
  const latin = (q.toLowerCase().match(/[a-z][a-z0-9_]+/g) ?? []).filter((w) => !STOP_WORDS.has(w))
  const han = q.replace(/[^\u4e00-\u9fa5]/g, "")
  const bigrams: string[] = []
  for (let i = 0; i < han.length - 1; i++) {
    const b = han.slice(i, i + 2)
    if (!STOP_BIGRAMS.has(b)) bigrams.push(b)
  }
  return [...new Set([...latin, ...bigrams])]
}

function generic(nb: Notebook, question: string, concepts: string[], scope: string[]): Answer {
  const blocks: AnswerBlock[] = []
  const used = concepts.slice(0, 3)
  const covered = used.map((cid) => ({ cid, cov: coverage(nb, cid, scope) }))

  const seen = new Set<string>()
  for (const { cid, cov } of covered) {
    if (!cov.length) continue
    const c = CONCEPT_BY_ID[cid]
    const items: Inline[][] = []
    const above: string[] = []
    for (const item of cov.slice(0, 5)) {
      const unseen = item.segs.filter((s) => !seen.has(s.id))
      if (!unseen.length) {
        above.push(item.video.short)
        continue
      }
      const s = bestSegment(unseen)
      seen.add(s.id)
      items.push(parseMarkup(`**${item.video.short}**（${s.approach ?? "讲解"}）${s.gist} [[${s.id}]]`))
    }
    if (!items.length) continue
    const tail = above.length ? `（${above.join("、")} 的相关片段见上）` : ""
    blocks.push({ kind: "p", inl: parseMarkup(`关于**${c.name}**，所选视频里有 ${cov.length} 条讲到${tail}：`) })
    blocks.push({ kind: "list", items })
  }
  const answeredSomething = blocks.length > 0
  if (answeredSomething && /会不会|是否|吗|有没有|能不能|怎么样/.test(question)) {
    blocks.unshift(note("视频里没有正面回答这个具体问题；下面是最相关的讲解，点开出处可以核对原话。"))
  }
  const gaps = covered.filter((x) => !x.cov.length).map((x) => x.cid)
  if (gaps.length) blocks.push(...gapAnswer(nb, gaps, scope).blocks)

  if (!used.length) {
    const terms = termsOf(question)
    const scored = scope
      .flatMap((id) => videoOf(id)?.segments ?? [])
      .filter((s) => s.relevance !== "aside")
      .map((s) => {
        const hay = `${s.title} ${s.gist} ${s.lines.map((l) => l.text).join(" ")}`.toLowerCase()
        return { s, score: terms.filter((t) => hay.includes(t)).length }
      })
      .filter((x) => x.score >= Math.min(2, terms.length))
      .sort((a, b) => b.score - a.score)
      .slice(0, 3)
    if (scored.length && terms.length) {
      blocks.push({ kind: "p", inl: parseMarkup("和你的问题最相关的片段：") })
      blocks.push({
        kind: "list",
        items: scored.map(({ s }) => {
          const v = videoOf(s.videoId)!
          const line =
            s.lines.find((l) => terms.some((t) => l.text.toLowerCase().includes(t))) ?? s.lines[0] ?? undefined
          const inl: Inline[] = [{ t: "b", v: `${v.short} · ${s.title}` }]
          if (line) inl.push({ t: "text", v: `：「${line.text}」 ` }, { t: "cite", seg: s.id, at: line.t })
          else inl.push({ t: "text", v: `：${s.gist} ` }, { t: "cite", seg: s.id, at: s.start })
          return inl
        }),
      })
    } else {
      blocks.push(
        note("所选的视频里没有找到和这个问题直接相关的内容。我只根据你选的视频回答——换个说法，或者扩大提问范围试试。", "discover"),
      )
    }
  }

  const first = used.find((c) => coverage(nb, c, scope).length > 1)
  const followups = first ? [`对比几种讲法：${CONCEPT_BY_ID[first].name}`] : []
  return { steps: stepsFor(used, scope, blocks), blocks, followups, conceptIds: used }
}

export function explainQuestion(segId: string): string {
  const s = segOf(segId)!
  const v = videoOf(s.videoId)!
  return `解释这一段：${s.title}（${v.short} ${fmt(s.start)}）`
}

function explain(nb: Notebook, segId: string, scope: string[], at?: number): Answer {
  const s = segOf(segId)
  if (!s) return generic(nb, "", [], scope)
  const v = videoOf(s.videoId)!
  const blocks: AnswerBlock[] = [
    {
      kind: "p",
      inl: [{ t: "b", v: "这一段在讲" }, { t: "text", v: `：${s.gist} ` }, { t: "cite", seg: s.id, at: s.start }],
    },
  ]
  if (s.analogy) blocks.push({ kind: "p", inl: [{ t: "text", v: `作者用的比喻是“${s.analogy}”。` }] })
  const line = lineAt(s, at ?? s.start)
  if (line) {
    blocks.push({
      kind: "p",
      inl: [{ t: "text", v: `原话：「${line.text}」 ` }, { t: "cite", seg: s.id, at: line.t }],
    })
  }
  const main = s.concepts[0]
  if (main) {
    const others = coverage(nb, main, scope).filter((c) => c.video.id !== v.id)
    if (others.length) {
      blocks.push({
        kind: "p",
        inl: parseMarkup(`同一个知识点（**${CONCEPT_BY_ID[main].name}**），其他视频是这样讲的：`),
      })
      blocks.push({
        kind: "list",
        items: others.slice(0, 3).map((o) => {
          const b = bestSegment(o.segs)
          return parseMarkup(`**${o.video.short}**（${b.approach ?? "讲解"}）${b.gist} [[${b.id}]]`)
        }),
      })
    } else {
      const outside = coverage(nb, main).filter((c) => c.video.id !== v.id)
      if (outside.length)
        blocks.push(
          note(`笔记本里的 ${outside.map((c) => c.video.short).join("、")} 也讲到这一点，加入提问范围就能对照。`, "scope", outside[0].video.id),
        )
    }
  }
  const name = main ? CONCEPT_BY_ID[main].name : s.title
  return {
    steps: [`定位 ${v.short} ${fmtRange(s.start, s.end)}`, "读取这一段的字幕与画面", `查找其他视频里的「${name}」`, "组织解释，标注出处"],
    blocks,
    followups: main ? [`对比几种讲法：${CONCEPT_BY_ID[main].name}`] : [],
    conceptIds: main ? [main] : [],
  }
}
