import {
  ArrowLeft,
  Bookmark,
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  GitCompareArrows,
  MessageCircleQuestion,
  Pause,
  Play,
  RotateCcw,
  RotateCw,
  Scissors,
  Sparkles,
  X,
} from "lucide-react"
import { memo, useEffect, useMemo, useRef, useState, type MouseEvent } from "react"
import { segOf, videoOf } from "../../data/catalog"
import { CONCEPT_BY_ID } from "../../data/concepts"
import { explainQuestion } from "../../domain/engine"
import { citesOf } from "../../domain/markup"
import { clipFrom, clipLine, textBlock } from "../../domain/notes"
import { coverage, entryOf, lineAt, segmentsAt } from "../../domain/selectors"
import { fmt, fmtRange } from "../../domain/time"
import type { Line, Notebook, Segment, Video } from "../../domain/types"
import { watchUrl } from "../../domain/youtube"
import { useAddToNotes, useNbStrict } from "../../state/notebook-ctx"
import { usePlayer, usePlayerApi } from "../../state/player"
import { go, paths } from "../../state/router"
import { useUI } from "../../state/ui"
import { Frame } from "../../ui/Frame"
import { hueVars } from "../../ui/hues"

const DEPTH = { 1: "提及", 2: "讲到", 3: "详讲" } as const

function noteMarks(nb: Notebook, videoId: string): number[] {
  const out: number[] = []
  for (const n of nb.notes)
    for (const b of n.blocks) {
      if (b.kind === "clip") {
        if (segOf(b.seg)?.videoId === videoId) out.push(b.start)
      } else if (b.kind === "text" || b.kind === "ai") {
        for (const c of citesOf(b.inl)) if (segOf(c.seg)?.videoId === videoId) out.push(c.at)
      }
    }
  return [...new Set(out)].sort((a, b) => a - b)
}

function Screen({ video, seg, line }: { video: Video; seg: Segment; line?: Line }) {
  const p = usePlayer()
  const api = usePlayerApi()
  return (
    <div className={`scr${line ? " has-sub" : ""}`} onClick={api.toggle} role="button" aria-label={p.playing ? "暂停" : "播放"}>
      <div key={seg.id} className="scr__frame">
        <Frame spec={seg.frame} style={video.style} seed={seg.id} title={seg.title} />
      </div>
      <span className="scr__badge">示意画面 · 非真实视频流</span>
      {!p.playing && (
        <span className="scr__play">
          <Play size={22} fill="currentColor" />
        </span>
      )}
      {line && (
        <div className="scr__sub">
          <span key={line.t}>{line.text}</span>
        </div>
      )}
    </div>
  )
}

function SeekBar({ video, seg }: { video: Video; seg: Segment }) {
  const p = usePlayer()
  const api = usePlayerApi()
  const nb = useNbStrict()
  const [hover, setHover] = useState<number | null>(null)
  const marks = useMemo(() => noteMarks(nb, video.id), [nb, video.id])
  const pct = (t: number) => `${(t / video.duration) * 100}%`
  const at = (e: MouseEvent<HTMLDivElement>) => {
    const r = e.currentTarget.getBoundingClientRect()
    return Math.max(0, Math.min(1, (e.clientX - r.left) / r.width)) * video.duration
  }
  const hoverSeg = hover !== null ? segmentsAt(video, hover) : undefined
  return (
    <div className="seek">
      <div className="seek__marks" aria-hidden>
        {marks.map((m) => (
          <span key={m} className="seek__note" style={{ left: pct(m) }} title={`你的笔记引用了 ${fmt(m)}`} />
        ))}
      </div>
      <div
        className="seek__track"
        onMouseMove={(e) => setHover(at(e))}
        onMouseLeave={() => setHover(null)}
        onClick={(e) => api.seek(at(e))}
        role="slider"
        aria-valuemin={0}
        aria-valuemax={video.duration}
        aria-valuenow={Math.round(p.t)}
        aria-label="播放进度"
      >
        {video.segments.map((s) => (
          <span
            key={s.id}
            className={`seek__seg is-${s.relevance}${s.id === seg.id ? " is-cur" : ""}`}
            style={{ left: pct(s.start), width: pct(s.end - s.start) }}
          />
        ))}
        <span className="seek__fill" style={{ width: pct(p.t) }} />
        <span className="seek__head" style={{ left: pct(p.t) }} />
        {hover !== null && (
          <span className="seek__tip" style={{ left: pct(hover) }}>
            <b className="mono">{fmt(hover)}</b>
            {hoverSeg?.title}
          </span>
        )}
      </div>
      {marks.length > 0 && (
        <div className="seek__legend">
          <i /> 你的笔记引用过的位置
        </div>
      )}
    </div>
  )
}

function Controls({ video, seg }: { video: Video; seg: Segment }) {
  const p = usePlayer()
  const api = usePlayerApi()
  const add = useAddToNotes()
  const ui = useUI()
  return (
    <div className="ctl">
      <button className="ctl__play" onClick={api.toggle} aria-label={p.playing ? "暂停" : "播放"} title="空格">
        {p.playing ? <Pause size={16} fill="currentColor" /> : <Play size={16} fill="currentColor" />}
      </button>
      <button className="icon-btn icon-btn--sm" onClick={() => api.skip(-10)} title="后退 10 秒（←）">
        <RotateCcw size={14} />
      </button>
      <button className="icon-btn icon-btn--sm" onClick={() => api.skip(10)} title="前进 10 秒（→）">
        <RotateCw size={14} />
      </button>
      <span className="ctl__time mono">
        {fmt(p.t)} <span className="muted">/ {fmt(video.duration)}</span>
      </span>
      <div className="grow" />
      <select className="ctl__rate mono" value={p.rate} onChange={(e) => api.setRate(Number(e.target.value))} aria-label="播放速度">
        {[1, 1.25, 1.5, 2].map((r) => (
          <option key={r} value={r}>
            {r}×
          </option>
        ))}
      </select>
      <button
        className="btn btn--sm"
        title="在当前笔记里插入这个时间点，接着写你的想法"
        onClick={() => {
          const b = textBlock([
            { t: "cite", seg: seg.id, at: Math.floor(p.t) },
            { t: "text", v: " " },
          ])
          add([b], "已记下时间点")
          ui.setNotesOpen(true)
          ui.setFocusBlock(b.id)
        }}
      >
        <Bookmark size={13} /> 记一笔
      </button>
      <button
        className="btn btn--sm"
        title="把正在播放的这两句字幕摘进笔记"
        onClick={() => {
          const b = clipFrom(seg.id, p.t)
          if (b) add([b], "已摘录片段")
        }}
      >
        <Scissors size={13} /> 摘录
      </button>
    </div>
  )
}

function SegmentCard({ seg }: { seg: Segment }) {
  const nb = useNbStrict()
  const p = usePlayer()
  const ui = useUI()
  const main = seg.concepts[0]
  const others = main ? coverage(nb, main).filter((c) => c.video.id !== seg.videoId) : []
  return (
    <section className="segc">
      <div className="segc__top">
        <span className="mono">{fmtRange(seg.start, seg.end)}</span>
        {seg.approach && <span className="tag">{seg.approach}</span>}
        <span className="tag tag--line">{DEPTH[seg.depth]}</span>
      </div>
      <h3 className="segc__title">{seg.title}</h3>
      <p className="segc__gist">{seg.gist}</p>
      <div className="segc__foot">
        {seg.concepts.map((c) => (
          <a key={c} className="segc__concept" href={paths.notebook(nb.id, "map", c)}>
            {CONCEPT_BY_ID[c].name}
          </a>
        ))}
        <div className="grow" />
        <button
          className="btn btn--xs"
          onClick={() => {
            ui.setAskDraft({ question: explainQuestion(seg.id), contextSeg: seg.id, contextAt: p.t, send: true })
            go(paths.notebook(nb.id, "ask"))
          }}
        >
          <Sparkles size={12} /> 解释这一段
        </button>
        {others.length > 0 && main && (
          <button className="btn btn--xs" onClick={() => go(paths.notebook(nb.id, "map", main))} title={`还有 ${others.length} 条视频讲到「${CONCEPT_BY_ID[main].name}」`}>
            <GitCompareArrows size={12} /> 对照 {others.length} 种讲法
          </button>
        )}
      </div>
    </section>
  )
}

const TranscriptLines = memo(function TranscriptLines({ video, curLine, curSeg }: { video: Video; curLine?: number; curSeg: string }) {
  const nb = useNbStrict()
  const api = usePlayerApi()
  const add = useAddToNotes()
  const ui = useUI()
  return (
    <>
      {video.segments.map((s) => (
        <div key={s.id} className={`tr__seg${s.id === curSeg ? " is-cur" : ""}`}>
          <button className="tr__head" onClick={() => api.seek(s.start)}>
            <span className="mono">{fmt(s.start)}</span>
            {s.title}
          </button>
          {s.lines.map((l) => (
            <div key={l.t} className={`tr__line${l.t === curLine ? " is-cur" : ""}`} data-cur={l.t === curLine || undefined}>
              <button className="tr__t mono" onClick={() => api.seek(l.t)}>
                {fmt(l.t)}
              </button>
              <span className="tr__text" onClick={() => api.seek(l.t)}>
                {l.text}
              </span>
              <span className="tr__acts">
                <button
                  className="icon-btn icon-btn--sm"
                  title="摘进笔记"
                  onClick={() => {
                    const b = clipLine(s.id, l.t)
                    if (b) add([b], "已摘录这句")
                  }}
                >
                  <Scissors size={13} />
                </button>
                <button
                  className="icon-btn icon-btn--sm"
                  title="就这句话提问"
                  onClick={() => {
                    ui.setAskDraft({ question: `「${l.text.slice(0, 40)}${l.text.length > 40 ? "…" : ""}」这句话是什么意思？`, contextSeg: s.id, contextAt: l.t, send: true })
                    go(paths.notebook(nb.id, "ask"))
                  }}
                >
                  <MessageCircleQuestion size={13} />
                </button>
              </span>
            </div>
          ))}
        </div>
      ))}
    </>
  )
})

function Transcript({ video, seg, t }: { video: Video; seg: Segment; t: number }) {
  const box = useRef<HTMLDivElement>(null)
  const userScroll = useRef(0)
  const placed = useRef<string | null>(null)
  const line = lineAt(seg, t)
  useEffect(() => {
    const el = box.current
    if (!el || Date.now() - userScroll.current < 3500) return
    const cur = el.querySelector<HTMLElement>("[data-cur]") ?? el.querySelector<HTMLElement>(".tr__seg.is-cur")
    if (!cur) return
    const top = el.scrollTop + cur.getBoundingClientRect().top - el.getBoundingClientRect().top - el.clientHeight * 0.35
    el.scrollTo({ top, behavior: placed.current === video.id ? "smooth" : "auto" })
    placed.current = video.id
  }, [line?.t, seg.id, video.id])
  return (
    <div className="tr" ref={box} onWheel={() => (userScroll.current = Date.now())}>
      <div className="tr__label">
        字幕 <span className="muted">· {video.lang === "zh" ? "中文原声" : "英文原声，显示中文译文"}</span>
      </div>
      <TranscriptLines video={video} curLine={line?.t} curSeg={seg.id} />
    </div>
  )
}

function QueueBar() {
  const p = usePlayer()
  const api = usePlayerApi()
  if (!p.queue) return null
  const q = p.queue
  return (
    <div className="qbar">
      <span className="qbar__label">{q.label}</span>
      <span className="mono">
        {q.index + 1}/{q.segs.length}
      </span>
      <div className="qbar__dots">
        {q.segs.map((id, i) => {
          const s = segOf(id)
          return (
            <span
              key={id + i}
              className={`qbar__dot${i === q.index ? " is-cur" : i < q.index ? " is-done" : ""}`}
              title={s ? `${videoOf(s.videoId)?.short} · ${s.title}` : undefined}
            />
          )
        })}
      </div>
      <button className="icon-btn icon-btn--sm" disabled={q.index === 0} onClick={() => api.step(-1)} aria-label="上一站">
        <ChevronLeft size={15} />
      </button>
      <button className="icon-btn icon-btn--sm" disabled={q.index >= q.segs.length - 1} onClick={() => api.step(1)} aria-label="下一站">
        <ChevronRight size={15} />
      </button>
    </div>
  )
}

export function PlayerPanel() {
  const nb = useNbStrict()
  const p = usePlayer()
  const api = usePlayerApi()
  const v = p.videoId ? videoOf(p.videoId) : undefined
  if (!v) return null
  const entry = entryOf(nb, v.id)
  const seg = segmentsAt(v, p.t)!
  const line = lineAt(seg, p.t)
  return (
    <div className="pl" style={hueVars(entry?.hue)}>
      <header className="pl__head">
        <button className="btn btn--ghost btn--sm" onClick={api.close}>
          <ArrowLeft size={14} /> 资料
        </button>
        <div className="pl__src">
          <i className="dot" />
          <b>{v.short}</b>
          <span className="pl__title" title={v.title}>
            {v.titleZh}
          </span>
        </div>
        <a className="icon-btn icon-btn--sm" href={watchUrl(v.youtubeId, p.t)} target="_blank" rel="noreferrer" title="在 YouTube 打开当前时间点">
          <ExternalLink size={14} />
        </a>
        <button className="icon-btn icon-btn--sm" onClick={api.close} aria-label="关闭播放器">
          <X size={15} />
        </button>
      </header>
      <QueueBar />
      <Screen video={v} seg={seg} line={line} />
      <Controls video={v} seg={seg} />
      <SeekBar video={v} seg={seg} />
      <SegmentCard seg={seg} />
      <Transcript video={v} seg={seg} t={p.t} />
    </div>
  )
}
