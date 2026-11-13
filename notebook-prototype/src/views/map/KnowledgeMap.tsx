import { ArrowLeft, ChartGantt, CirclePlay, Grid3x3, ListVideo, MessagesSquare, Scissors, Search, Telescope, X } from "lucide-react"
import { Fragment, useMemo, useRef, useState, type ReactNode } from "react"
import { CONCEPT_BY_ID, STAGES } from "../../data/concepts"
import { clipFrom, clipLine } from "../../domain/notes"
import { bestSegment, conceptsOf, coverage, entryOf, LEVEL_LABEL, levelOf, readyVideos, type CoverageItem } from "../../domain/selectors"
import { fmt, fmtRange } from "../../domain/time"
import type { Concept, Segment, Video } from "../../domain/types"
import { useAddToNotes, useNbStrict } from "../../state/notebook-ctx"
import { usePlayerApi } from "../../state/player"
import { go, paths } from "../../state/router"
import { useUI } from "../../state/ui"
import { Cite } from "../../ui/Cite"
import { Frame } from "../../ui/Frame"
import { hueVars } from "../../ui/hues"
import { MarkButtons } from "../overview/RouteMap"

const DEPTH = { 1: "提及", 2: "讲到", 3: "详讲" } as const

function segsFor(v: Video, cid: string): Segment[] {
  return v.segments.filter((s) => s.relevance !== "aside" && s.concepts.includes(cid))
}

function Matrix({ concepts, videos }: { concepts: Concept[]; videos: Video[] }) {
  const nb = useNbStrict()
  const ui = useUI()
  const pending = nb.sources.filter((s) => s.status !== "ready" && s.status !== "failed")
  return (
    <div className="mx-wrap">
      <table className="mx">
        <thead>
          <tr>
            <th className="mx__corner">
              <span>知识点</span>
              <span className="muted">视频 →</span>
            </th>
            {videos.map((v) => (
              <th key={v.id} className="mx__vh" style={hueVars(entryOf(nb, v.id)?.hue)}>
                <span className="mx__bar" />
                <b>{v.short}</b>
                <span>{v.angle}</span>
              </th>
            ))}
            {pending.map((e) => (
              <th key={e.videoId} className="mx__vh is-pending" style={hueVars(e.hue)} title="准备好之后才知道它讲了哪些知识点">
                <span className="mx__bar" />
                <b>准备中</b>
                <span>尚未读到</span>
              </th>
            ))}
            <th className="mx__lh">覆盖</th>
          </tr>
        </thead>
        <tbody>
          {STAGES.map((stage) => {
            const rows = concepts.filter((c) => c.stage === stage)
            if (!rows.length) return null
            return (
              <Fragment key={stage}>
                <tr className="mx__stage">
                  <td colSpan={videos.length + pending.length + 2}>{stage}</td>
                </tr>
                {rows.map((c) => {
                  const level = levelOf(coverage(nb, c.id))
                  const goal = nb.goalConcepts.includes(c.id)
                  return (
                    <tr key={c.id} className={`mx__row${level === "gap" ? " is-gap" : ""}`} onClick={() => go(paths.notebook(nb.id, "map", c.id))}>
                      <th className="mx__ch">
                        <span className="mx__label">
                          <span className={`mx__mark is-${nb.marks[c.id] ?? "none"}`} />
                          <span className="mx__name">{c.name}</span>
                        </span>
                        {goal && <span className="mx__goal" title="在你的学习目标里">目标</span>}
                      </th>
                      {videos.map((v) => {
                        const segs = segsFor(v, c.id)
                        if (!segs.length)
                          return (
                            <td key={v.id} className="mx__cell is-none">
                              <span className="mx__none" />
                            </td>
                          )
                        const best = bestSegment(segs)
                        const depth = Math.max(...segs.map((s) => s.depth)) as 1 | 2 | 3
                        return (
                          <td
                            key={v.id}
                            className="mx__cell"
                            style={hueVars(entryOf(nb, v.id)?.hue)}
                            onMouseEnter={(e) => ui.showPreview({ seg: best.id, at: best.start, rect: e.currentTarget.getBoundingClientRect() })}
                            onMouseLeave={() => ui.hidePreview()}
                          >
                            <span className={`mx__glyph d${depth}`} title={`${DEPTH[depth]} · ${segs.length} 段`} />
                            {segs.length > 1 && <sub className="mono">{segs.length}</sub>}
                          </td>
                        )
                      })}
                      {pending.map((e) => (
                        <td key={e.videoId} className="mx__cell is-pending" />
                      ))}
                      <td className="mx__lv">
                        {level === "gap" ? (
                          goal ? (
                            <button
                              className="lvl lvl--gap"
                              onClick={(e) => {
                                e.stopPropagation()
                                go(paths.notebook(nb.id, "discover"))
                              }}
                            >
                              空缺 · 去发现
                            </button>
                          ) : (
                            <span className="lvl lvl--gap">空缺</span>
                          )
                        ) : (
                          <span className={`lvl lvl--${level}`}>{LEVEL_LABEL[level]}</span>
                        )}
                      </td>
                    </tr>
                  )
                })}
              </Fragment>
            )
          })}
        </tbody>
      </table>
      <div className="mx__legend">
        <span>
          <i className="mx__glyph d1" /> 提及
        </span>
        <span>
          <i className="mx__glyph d2" /> 讲到
        </span>
        <span>
          <i className="mx__glyph d3" /> 详讲
        </span>
        <span className="muted">颜色代表视频 · 悬停查看片段 · 点一行进入对照</span>
      </div>
    </div>
  )
}

function Timeline({ concepts, videos }: { concepts: Concept[]; videos: Video[] }) {
  const nb = useNbStrict()
  const ui = useUI()
  const player = usePlayerApi()
  const [focus, setFocus] = useState<string | null>(null)
  const [hover, setHover] = useState<string | null>(null)
  const f = hover ?? focus
  return (
    <div className="tl">
      <div className="tl__filter">
        <span className="muted">高亮知识点</span>
        {concepts
          .filter((c) => coverage(nb, c.id).length > 0)
          .map((c) => (
            <button
              key={c.id}
              className="chip"
              aria-pressed={focus === c.id}
              onMouseEnter={() => setHover(c.id)}
              onMouseLeave={() => setHover(null)}
              onClick={() => setFocus(focus === c.id ? null : c.id)}
            >
              {c.name}
            </button>
          ))}
      </div>
      <div className="tl__tracks">
        {videos.map((v) => {
          const hits = f ? segsFor(v, f) : []
          return (
            <div key={v.id} className="tl__track" style={hueVars(entryOf(nb, v.id)?.hue)}>
              <div className="tl__name">
                <i className="dot" />
                <b>{v.short}</b>
                <span className="mono muted">{fmt(v.duration)}</span>
                {f && <span className="tl__hits">{hits.length ? `${hits.length} 段` : "未讲到"}</span>}
              </div>
              <div className="tl__lane">
                {v.segments.map((s) => {
                  const hit = f ? s.concepts.includes(f) && s.relevance !== "aside" : false
                  const w = ((s.end - s.start) / v.duration) * 100
                  return (
                    <button
                      key={s.id}
                      className={`tl__seg is-${s.relevance}${f ? (hit ? " is-hit" : " is-dim") : ""}`}
                      style={{ left: `${(s.start / v.duration) * 100}%`, width: `${w}%` }}
                      onMouseEnter={(e) => ui.showPreview({ seg: s.id, at: s.start, rect: e.currentTarget.getBoundingClientRect() })}
                      onMouseLeave={() => ui.hidePreview()}
                      onClick={() => {
                        ui.hidePreview(true)
                        player.open(nb.id, v.id, s.start)
                      }}
                    >
                      {w > 9 && <span>{s.title}</span>}
                    </button>
                  )
                })}
              </div>
            </div>
          )
        })}
      </div>
      <div className="tl__axis">
        <span>开头</span>
        <span className="muted">每条视频按自身时长展开 · 深色是核心片段</span>
        <span>结尾</span>
      </div>
    </div>
  )
}

function quoteFor(seg: Segment, c: Concept) {
  const keys = [c.name, c.short, c.en, ...c.aliases].map((k) => k.toLowerCase()).filter((k) => k.length > 1)
  return seg.lines.find((l) => keys.some((k) => l.text.toLowerCase().includes(k))) ?? seg.lines[0]
}

function LensCard({ item, concept }: { item: CoverageItem; concept: Concept }) {
  const nb = useNbStrict()
  const player = usePlayerApi()
  const add = useAddToNotes()
  const best = bestSegment(item.segs)
  const v = item.video
  const quote = quoteFor(best, concept)
  const others = item.segs.filter((s) => s.id !== best.id)
  return (
    <article className="lc" style={hueVars(entryOf(nb, v.id)?.hue)}>
      <header className="lc__head">
        <i className="dot" />
        <b>{v.short}</b>
        <span className="muted">{v.angle}</span>
        <div className="grow" />
        <span className="tag tag--line">{DEPTH[item.depth as 1 | 2 | 3]}</span>
      </header>
      <button className="lc__frame" onClick={() => player.open(nb.id, v.id, best.start)} aria-label="播放这一段">
        <Frame spec={best.frame} style={v.style} seed={best.id} />
        <span className="lc__play">
          <CirclePlay size={28} strokeWidth={1.5} />
        </span>
        <span className="lc__time mono">{fmtRange(best.start, best.end)}</span>
      </button>
      <div className="lc__body">
        <h4 className="lc__title">
          {best.approach && <span className="tag tag--hue">{best.approach}</span>}
          {best.title}
        </h4>
        <p className="lc__gist">{best.gist}</p>
        {best.analogy && <p className="lc__analogy">“{best.analogy}”</p>}
        {quote && (
          <blockquote className="lc__quote">
            {quote.text} <Cite seg={best.id} at={quote.t} compact />
          </blockquote>
        )}
        {others.length > 0 && (
          <ul className="lc__more">
            {others.map((s) => (
              <li key={s.id}>
                <button onClick={() => player.open(nb.id, v.id, s.start)}>
                  <span className="mono">{fmt(s.start)}</span>
                  {s.title}
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
      <footer className="lc__foot">
        <button
          className="btn btn--sm"
          onClick={() => {
            const b = quote ? clipLine(best.id, quote.t) : clipFrom(best.id)
            if (b) add([b], "已摘录")
          }}
        >
          <Scissors size={13} /> 摘进笔记
        </button>
      </footer>
    </article>
  )
}

function Lens({ cid }: { cid: string }) {
  const nb = useNbStrict()
  const ui = useUI()
  const player = usePlayerApi()
  const c = CONCEPT_BY_ID[cid]
  const cov = coverage(nb, cid)
  if (!c) return <div className="empty">没有这个知识点</div>
  const ready = readyVideos(nb)
  const none = ready.filter((v) => !cov.some((x) => x.video.id === v.id))
  const pending = nb.sources.filter((s) => s.status !== "ready" && s.status !== "failed")
  const all = cov.flatMap((x) => x.segs)
  return (
    <div className="lens">
      <header className="lens__head">
        <div className="lens__eyebrow">
          <span className="tag">{c.stage}</span>
          {nb.goalConcepts.includes(cid) && <span className="tag tag--marker">学习目标</span>}
          <span className="muted">{cov.length} 条视频讲到 · 共 {all.length} 段</span>
        </div>
        <h2 className="lens__title">
          {c.name}
          <span className="lens__en">{c.en}</span>
        </h2>
        <p className="lens__desc">
          <span className="lens__desc-label">通用释义</span>
          {c.desc}
          <span className="muted">（常识性说明，不来自视频）</span>
        </p>
        <div className="lens__acts">
          <MarkButtons conceptId={cid} />
          <div className="grow" />
          {all.length > 1 && (
            <button
              className="btn btn--sm"
              onClick={() =>
                player.playQueue(
                  nb.id,
                  cov.map((x) => bestSegment(x.segs).id),
                  0,
                  `连播「${c.name}」的 ${cov.length} 种讲法`,
                )
              }
            >
              <ListVideo size={14} /> 连播 {cov.length} 种讲法
            </button>
          )}
          {cov.length > 1 && (
            <button
              className="btn btn--sm btn--ink"
              onClick={() => {
                ui.setAskDraft({ question: `对比几种讲法：${c.name}`, mode: "compare", scope: cov.map((x) => x.video.id), send: true })
                go(paths.notebook(nb.id, "ask"))
              }}
            >
              <MessagesSquare size={14} /> 让 AI 逐项对比
            </button>
          )}
        </div>
      </header>
      {cov.length === 0 ? (
        <div className="gapnote">
          <span className="gapnote__mark">空缺</span>
          <p>资料里还没有视频讲到「{c.name}」。我不会凭空补充它的讲法。</p>
          <button className="btn btn--sm" onClick={() => go(paths.notebook(nb.id, "discover"))}>
            <Telescope size={14} /> 去发现补充视频
          </button>
        </div>
      ) : (
        <div className="lens__cols" data-n={Math.min(cov.length, 3)}>
          {cov.map((item) => (
            <LensCard key={item.video.id} item={item} concept={c} />
          ))}
        </div>
      )}
      {(none.length > 0 || pending.length > 0) && (
        <div className="lens__foot">
          {none.length > 0 && <span>没有讲到：{none.map((v) => v.short).join("、")}</span>}
          {pending.length > 0 && <span>准备中的 {pending.length} 条视频还没读到，完成后如果讲到会出现在这里</span>}
        </div>
      )}
    </div>
  )
}

function ConceptIndex({ concepts, active }: { concepts: Concept[]; active: string }) {
  const nb = useNbStrict()
  return (
    <nav className="cidx">
      {STAGES.map((stage) => {
        const rows = concepts.filter((c) => c.stage === stage)
        if (!rows.length) return null
        return (
          <div key={stage} className="cidx__group">
            <div className="cidx__stage">{stage}</div>
            {rows.map((c) => {
              const cov = coverage(nb, c.id)
              return (
                <a key={c.id} href={paths.notebook(nb.id, "map", c.id)} className={`cidx__item${c.id === active ? " is-active" : ""}${cov.length ? "" : " is-gap"}`}>
                  <span className={`mx__mark is-${nb.marks[c.id] ?? "none"}`} />
                  <span className="cidx__name">{c.name}</span>
                  <span className="cidx__dots">
                    {cov.map((x) => (
                      <i key={x.video.id} className="dot" style={hueVars(entryOf(nb, x.video.id)?.hue)} />
                    ))}
                  </span>
                </a>
              )
            })}
          </div>
        )
      })}
    </nav>
  )
}

function highlight(text: string, q: string): ReactNode {
  const i = text.toLowerCase().indexOf(q.toLowerCase())
  if (i < 0) return text
  return (
    <>
      {text.slice(0, i)}
      <mark>{text.slice(i, i + q.length)}</mark>
      {text.slice(i + q.length)}
    </>
  )
}

function SearchResults({ q, videos, concepts }: { q: string; videos: Video[]; concepts: Concept[] }) {
  const nb = useNbStrict()
  const ui = useUI()
  const player = usePlayerApi()
  const low = q.toLowerCase()
  const cs = concepts.filter((c) => [c.name, c.en, c.short, ...c.aliases].some((a) => a.toLowerCase().includes(low)))
  const hits = useMemo(() => {
    const out: { v: Video; s: Segment; t: number; text: string }[] = []
    for (const v of videos)
      for (const s of v.segments) {
        if (s.title.toLowerCase().includes(low)) out.push({ v, s, t: s.start, text: s.title })
        for (const l of s.lines) if (l.text.toLowerCase().includes(low)) out.push({ v, s, t: l.t, text: l.text })
      }
    return out.slice(0, 40)
  }, [videos, low])
  return (
    <div className="sr">
      {cs.length > 0 && (
        <div className="sr__concepts">
          <span className="muted">知识点</span>
          {cs.map((c) => (
            <a key={c.id} className="chip" href={paths.notebook(nb.id, "map", c.id)}>
              {c.name}
            </a>
          ))}
        </div>
      )}
      <div className="sr__count muted">
        在 {videos.length} 条就绪视频的字幕里找到 {hits.length} 处{hits.length === 40 ? "（只显示前 40 处）" : ""}
      </div>
      <ul className="sr__list">
        {hits.map((h, i) => (
          <li key={i} style={hueVars(entryOf(nb, h.v.id)?.hue)}>
            <button
              className="sr__hit"
              onMouseEnter={(e) => ui.showPreview({ seg: h.s.id, at: h.t, rect: e.currentTarget.getBoundingClientRect() })}
              onMouseLeave={() => ui.hidePreview()}
              onClick={() => {
                ui.hidePreview(true)
                player.open(nb.id, h.v.id, h.t)
              }}
            >
              <span className="sr__src">
                <i className="dot" />
                {h.v.short}
                <span className="mono">{fmt(h.t)}</span>
              </span>
              <span className="sr__text">{highlight(h.text, q)}</span>
              <span className="sr__seg muted">{h.s.title}</span>
            </button>
          </li>
        ))}
      </ul>
      {hits.length === 0 && cs.length === 0 && <div className="empty">就绪视频的字幕里没有「{q}」。准备中的视频还没读到，暂时搜不到。</div>}
    </div>
  )
}

export function KnowledgeMap({ concept }: { concept?: string }) {
  const nb = useNbStrict()
  const [view, setView] = useState<"matrix" | "timeline">("matrix")
  const [q, setQ] = useState("")
  const input = useRef<HTMLInputElement>(null)
  const videos = readyVideos(nb)
  const concepts = conceptsOf(nb)
  const c = concept ? CONCEPT_BY_ID[concept] : undefined

  if (!videos.length)
    return (
      <div className="km">
        <div className="empty km__empty">第一条视频准备好之后，这里会按知识点把视频里的片段排成一张谱。</div>
      </div>
    )

  return (
    <div className="km">
      <div className="km__bar">
        {c ? (
          <a className="btn btn--ghost btn--sm" href={paths.notebook(nb.id, "map")}>
            <ArrowLeft size={14} /> 全部知识点
          </a>
        ) : (
          <div className="seg">
            <button aria-pressed={view === "matrix"} onClick={() => setView("matrix")}>
              <Grid3x3 size={13} /> 矩阵
            </button>
            <button aria-pressed={view === "timeline"} onClick={() => setView("timeline")}>
              <ChartGantt size={13} /> 时间轴
            </button>
          </div>
        )}
        <label className="km__search">
          <Search size={14} />
          <input ref={input} value={q} onChange={(e) => setQ(e.target.value)} placeholder="搜知识点，或字幕里的原话…" />
          {q && (
            <button className="icon-btn icon-btn--sm" onClick={() => setQ("")} aria-label="清除">
              <X size={13} />
            </button>
          )}
        </label>
        <span className="km__stat muted">
          {concepts.length} 个知识点 × {videos.length} 条视频
        </span>
      </div>
      <div className={`km__body${c && !q ? " has-lens" : ""}`}>
        {q.trim() ? (
          <SearchResults q={q.trim()} videos={videos} concepts={concepts} />
        ) : c ? (
          <>
            <ConceptIndex concepts={concepts} active={c.id} />
            <Lens key={c.id} cid={c.id} />
          </>
        ) : view === "matrix" ? (
          <Matrix concepts={concepts} videos={videos} />
        ) : (
          <Timeline concepts={concepts} videos={videos} />
        )}
      </div>
    </div>
  )
}
