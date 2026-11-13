import { describe, expect, it } from "vitest"
import { CURATED_ANSWERS, CURATED_COMPARE } from "../data/answers"
import { segOf, VIDEOS } from "../data/catalog"
import { CONCEPT_BY_ID } from "../data/concepts"
import { MAIN_OVERVIEW, MAIN_OVERVIEW_GAP, MAIN_RECS, MAIN_ROUTE } from "../data/curated"
import { createSeed } from "../data/seed"
import { ask, compare } from "./engine"
import { noteToMarkdown } from "./markdown"
import { citesOf, parseMarkup } from "./markup"
import { advance } from "./processing"
import { conceptsOf, coverage, coveredConcepts, levelOf, overviewOf, recsOf, routeOf } from "./selectors"
import type { Answer, Notebook, SourceEntry } from "./types"
import { parseLinks } from "./youtube"

function answerVideos(a: Answer): Set<string> {
  const cites = a.blocks.flatMap((b) => {
    if (b.kind === "note") return []
    if (b.kind === "p") return citesOf(b.inl)
    if (b.kind === "list") return b.items.flatMap(citesOf)
    return b.rows.flatMap((r) => Object.values(r.cells).flatMap(citesOf))
  })
  return new Set(cites.map((c) => segOf(c.seg)!.videoId))
}

function mainNb(): Notebook {
  return createSeed(Date.now()).notebooks[0]
}

describe("catalog integrity", () => {
  it("keeps segments ordered, inside the video and with transcript lines in range", () => {
    for (const v of VIDEOS) {
      let last = 0
      for (const s of v.segments) {
        expect(s.start, s.id).toBeGreaterThanOrEqual(last)
        expect(s.end, s.id).toBeGreaterThan(s.start)
        expect(s.end, s.id).toBeLessThanOrEqual(v.duration)
        for (const l of s.lines) {
          expect(l.t, `${s.id} ${l.text}`).toBeGreaterThanOrEqual(s.start)
          expect(l.t, `${s.id} ${l.text}`).toBeLessThan(s.end)
        }
        s.concepts.forEach((c) => expect(CONCEPT_BY_ID[c], `${s.id}:${c}`).toBeTruthy())
        last = s.end
      }
      for (const c of v.chapters) expect(c.t).toBeLessThan(v.duration)
    }
  })

  it("resolves every citation in curated content", () => {
    const texts = [
      ...MAIN_OVERVIEW,
      MAIN_OVERVIEW_GAP,
      ...VIDEOS.map((v) => v.contribution),
      ...CURATED_ANSWERS.flatMap((a) => [...a.parts.map((p) => p.text), ...Object.values(a.missing ?? {}), a.gap?.text ?? ""]),
      ...CURATED_COMPARE.flatMap((c) => [...c.synthesis.map((p) => p.text), ...(c.rows ?? []).flatMap((r) => Object.values(r.cells))]),
    ]
    for (const t of texts) {
      for (const c of citesOf(parseMarkup(t))) {
        const seg = segOf(c.seg)!
        expect(c.at, `${c.seg}@${c.at}`).toBeGreaterThanOrEqual(seg.start)
        expect(c.at, `${c.seg}@${c.at}`).toBeLessThan(seg.end)
      }
    }
    MAIN_ROUTE.forEach((s) => expect(segOf(s.seg)).toBeTruthy())
    MAIN_RECS.forEach((r) => r.expects.forEach((c) => expect(CONCEPT_BY_ID[c]).toBeTruthy()))
  })
})

describe("parseLinks", () => {
  it("extracts several formats, flags duplicates, existing and invalid links", () => {
    const text = `看看这些：
      https://www.youtube.com/watch?v=Mn_9W1nCFLo&t=90s
      youtu.be/o29P0Kpobz0?si=abc
      https://youtube.com/shorts/gmsMY5kc-zw
      https://youtu.be/o29P0Kpobz0
      https://www.youtube.com/watch?v=eMlx5fFNoYc
      https://vimeo.com/12345/`
    const r = parseLinks(text, ["eMlx5fFNoYc"])
    expect(r.map((x) => [x.youtubeId, x.status])).toEqual([
      ["Mn_9W1nCFLo", "ok"],
      ["o29P0Kpobz0", "ok"],
      ["gmsMY5kc-zw", "ok"],
      ["o29P0Kpobz0", "duplicate"],
      ["eMlx5fFNoYc", "exists"],
      [undefined, "invalid"],
    ])
    expect(r[0].start).toBe(90)
  })
})

describe("ask", () => {
  const questions = [
    "为什么要除以 √dₖ？",
    "因果掩码是怎么实现的？",
    "多头注意力比单头好在哪里？",
    "位置编码为什么用正弦函数？",
    "Q、K、V 分别是什么？几位老师的讲法有什么不同？",
    "Value 为什么要单独一个矩阵？",
    "RoPE 和正弦位置编码有什么区别？",
    "多头之间会学到重复的东西吗？",
    "残差连接起什么作用？",
    "softmax 温度是什么",
    "莎士比亚数据集怎么切分",
  ]
  const scopes = [
    ["v-3b1b-attn"],
    ["v-karpathy-gpt", "v-statquest"],
    ["v-3b1b-attn", "v-karpathy-gpt", "v-statquest", "v-hungyi-sa1"],
  ]

  it("never cites a video outside the scope", () => {
    const nb = mainNb()
    for (const q of questions)
      for (const scope of scopes)
        for (const mode of ["answer", "compare"] as const) {
          const a = ask(nb, { question: q, scope, mode })
          for (const v of answerVideos(a)) expect(scope, `${q} / ${mode}`).toContain(v)
        }
  })

  it("ignores videos that are still being prepared", () => {
    const nb = mainNb()
    const a = ask(nb, { question: "什么是词嵌入", scope: ["v-3b1b-gpt"], mode: "answer" })
    expect(answerVideos(a).size).toBe(0)
    expect(a.blocks[0].kind).toBe("note")
  })

  it("reports gaps instead of inventing content", () => {
    const nb = mainNb()
    const a = ask(nb, { question: "RoPE 是什么？", scope: nb.selected, mode: "answer" })
    expect(a.blocks.some((b) => b.kind === "note" && b.action === "discover")).toBe(true)
    expect(answerVideos(a).size).toBe(0)
  })

  it("cites each segment at most once when an answer spans several concepts", () => {
    const ids = ["v-umar-llama", "v-enlp-rope", "v-hungyi-sa2"]
    const nb: Notebook = {
      ...mainNb(),
      curated: false,
      sources: ids.map((videoId) => ({ videoId, youtubeId: videoId, hue: "cobalt", status: "ready", progress: 1, addedAt: 0 })),
      selected: ids,
    }
    const a = ask(nb, { question: "RoPE 为什么能表示相对位置？", scope: ids, mode: "answer" })
    const segs = a.blocks.flatMap((b) => (b.kind === "list" ? b.items.flatMap(citesOf).map((c) => c.seg) : []))
    expect(segs.length).toBeGreaterThan(1)
    expect(new Set(segs).size).toBe(segs.length)
  })

  it("builds a comparison column for every covering video in scope", () => {
    const nb = mainNb()
    const all = compare(nb, "qkv", nb.selected)
    const table = all.blocks.find((b) => b.kind === "compare")
    expect(table && table.kind === "compare" && table.cols.length).toBe(4)
    const two = compare(nb, "qkv", ["v-3b1b-attn", "v-statquest"])
    const t2 = two.blocks.find((b) => b.kind === "compare")
    expect(t2 && t2.kind === "compare" && t2.cols).toEqual(["v-3b1b-attn", "v-statquest"])
  })
})

describe("processing", () => {
  const entry = (videoId: string, status: SourceEntry["status"] = "queued"): SourceEntry => ({
    videoId,
    youtubeId: videoId,
    hue: "cobalt",
    status,
    progress: 0,
    addedAt: 0,
  })

  it("prepares one video at a time, in order", () => {
    let sources = [entry("v-enlp-rope"), entry("v-3b1b-mlp")]
    const readied: string[] = []
    for (let i = 0; i < 400 && readied.length < 2; i++) {
      const r = advance(sources, 250, 1, i)
      sources = r.sources
      readied.push(...r.readied)
      const working = sources.filter((s) => s.status !== "queued" && s.status !== "ready")
      expect(working.length).toBeLessThanOrEqual(1)
    }
    expect(readied).toEqual(["v-enlp-rope", "v-3b1b-mlp"])
  })

  it("fails unknown videos after the metadata step", () => {
    let sources = [entry("yt-AAAAAAAAAAA")]
    let failed: string[] = []
    for (let i = 0; i < 40 && !failed.length; i++) {
      const r = advance(sources, 250, 1, i)
      sources = r.sources
      failed = r.failed
    }
    expect(sources[0].status).toBe("failed")
  })
})

describe("notebook views", () => {
  it("offers the newly ready video for merging into the overview", () => {
    const nb = mainNb()
    expect(overviewOf(nb).pending).toHaveLength(0)
    const readyNb: Notebook = {
      ...nb,
      sources: nb.sources.map((s) => (s.videoId === "v-3b1b-gpt" ? { ...s, status: "ready", progress: 1 } : s)),
    }
    expect(overviewOf(readyNb).pending.map((v) => v.id)).toEqual(["v-3b1b-gpt"])
    expect(levelOf(coverage(readyNb, "embed"))).toBe("ok")
  })

  it("counts only concepts the ready videos cover, while keeping goal gaps as rows", () => {
    const nb: Notebook = { ...mainNb(), curated: false, sources: [], selected: [] }
    expect(coveredConcepts(nb)).toHaveLength(0)
    expect(conceptsOf(nb).map((c) => c.id)).toEqual(expect.arrayContaining(["rope", "kv", "gqa"]))
  })

  it("keeps the route on ready videos and lists gap recommendations", () => {
    const nb = mainNb()
    const route = routeOf(nb)
    expect(route.length).toBeGreaterThanOrEqual(MAIN_ROUTE.length)
    route.forEach((s) => expect(nb.sources.find((e) => e.videoId === s.video.id)?.status).toBe("ready"))
    expect(levelOf(coverage(nb, "rope"))).toBe("gap")
    const recs = recsOf(nb)
    expect(recs.find((r) => r.def.id === "rec-llama")?.questionMatch).toContain("正弦位置编码")
  })

  it("exports notes with source links", () => {
    const md = noteToMarkdown(mainNb().notes[0])
    expect(md).toContain("https://www.youtube.com/watch?v=kCc8FmEb1nY&t=3790s")
    expect(md).toContain("### 出处")
  })
})
