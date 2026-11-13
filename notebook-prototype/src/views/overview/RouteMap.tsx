import { Check, CirclePlay, ListVideo, Replace, Telescope, Undo2 } from "lucide-react"
import { useState } from "react"
import { CONCEPT_BY_ID } from "../../data/concepts"
import { clipFrom } from "../../domain/notes"
import { altsFor, coverage, entryOf, levelOf, routeOf, type Stop } from "../../domain/selectors"
import { fmt, fmtDur, fmtRange } from "../../domain/time"
import type { Mark } from "../../domain/types"
import { useAddToNotes, useNbStrict } from "../../state/notebook-ctx"
import { usePlayerApi } from "../../state/player"
import { go, paths } from "../../state/router"
import { useStore } from "../../state/store"
import { Frame } from "../../ui/Frame"
import { hueVars, HUES } from "../../ui/hues"

const MARKS: { id: Mark; label: string }[] = [
  { id: "got", label: "懂了" },
  { id: "seen", label: "看过" },
  { id: "confused", label: "有疑问" },
]

export function MarkButtons({ conceptId }: { conceptId: string }) {
  const nb = useNbStrict()
  const { dispatch } = useStore()
  const cur = nb.marks[conceptId]
  return (
    <div className="marks" role="group" aria-label="标记掌握程度">
      {MARKS.map((m) => (
        <button
          key={m.id}
          className={`marks__b is-${m.id}`}
          aria-pressed={cur === m.id}
          onClick={() => dispatch({ type: "setMark", nbId: nb.id, conceptId, mark: cur === m.id ? null : m.id })}
        >
          {m.label}
        </button>
      ))}
    </div>
  )
}

function StopDetail({ stop, index, total, onPlayFrom }: { stop: Stop; index: number; total: number; onPlayFrom: () => void }) {
  const nb = useNbStrict()
  const { dispatch } = useStore()
  const player = usePlayerApi()
  const add = useAddToNotes()
  const alts = altsFor(nb, stop)
  const overridden = Boolean(nb.routeOverrides[stop.key])
  const s = stop.segment
  return (
    <div className="stop" style={hueVars(entryOf(nb, stop.video.id)?.hue)}>
      <button className="stop__frame" onClick={() => player.open(nb.id, stop.video.id, s.start)} aria-label="播放这一站">
        <Frame spec={s.frame} style={stop.video.style} seed={s.id} />
        <span className="stop__play">
          <CirclePlay size={30} strokeWidth={1.5} />
        </span>
        <span className="stop__time mono">{fmtRange(s.start, s.end)}</span>
      </button>
      <div className="stop__body">
        <div className="stop__eyebrow">
          第 {index + 1} 站 / 共 {total} 站<span className="dot" />
          <b>{stop.video.short}</b>
          {s.approach && <span className="tag tag--hue">{s.approach}</span>}
          {overridden && <span className="tag tag--marker">已换讲法</span>}
        </div>
        <h3 className="stop__title">{stop.label}</h3>
        <p className="stop__gist">{s.gist}</p>
        {s.analogy && <p className="stop__analogy">“{s.analogy}”</p>}
        <div className="stop__row">
          <MarkButtons conceptId={stop.conceptId} />
          <div className="grow" />
          <button
            className="btn btn--sm"
            onClick={() => {
              const b = clipFrom(s.id)
              if (b) add([b], "已摘录这一站")
            }}
          >
            摘进笔记
          </button>
          <button className="btn btn--sm btn--ink" onClick={onPlayFrom}>
            <ListVideo size={14} /> 从这站连播
          </button>
        </div>
        {(alts.length > 0 || overridden) && (
          <div className="stop__alts">
            <div className="stop__alts-h">
              <Replace size={13} /> 换一种讲法
              {overridden && (
                <button className="btn btn--ghost btn--xs" onClick={() => dispatch({ type: "setRouteOverride", nbId: nb.id, key: stop.key, seg: null })}>
                  <Undo2 size={12} /> 恢复默认
                </button>
              )}
            </div>
            {alts.slice(0, 4).map((a) => {
              const e = entryOf(nb, a.videoId)
              return (
                <button
                  key={a.id}
                  className="alt"
                  style={hueVars(e?.hue)}
                  onClick={() => dispatch({ type: "setRouteOverride", nbId: nb.id, key: stop.key, seg: a.id === stop.key ? null : a.id })}
                >
                  <span className="dot" />
                  <b>{a.approach ?? "讲解"}</b>
                  <span className="alt__t">{a.title}</span>
                  <span className="mono muted">
                    {fmt(a.start)} · {fmtDur(a.end - a.start)}
                  </span>
                </button>
              )
            })}
          </div>
        )}
      </div>
    </div>
  )
}

export function RouteMap() {
  const nb = useNbStrict()
  const player = usePlayerApi()
  const stops = routeOf(nb)
  const gaps = nb.goalConcepts.filter((c) => levelOf(coverage(nb, c)) === "gap" && !stops.some((s) => s.conceptId === c))
  const firstOpen = Math.max(0, stops.findIndex((s) => nb.marks[s.conceptId] !== "got"))
  const [sel, setSel] = useState<number | null>(null)
  const active = sel ?? firstOpen
  const total = stops.reduce((a, s) => a + (s.segment.end - s.segment.start), 0)
  const videos = new Set(stops.map((s) => s.video.id)).size
  const hueOf = (i: number) => {
    const h = entryOf(nb, stops[i].video.id)?.hue
    return h ? HUES[h].base : "#9a968c"
  }
  const playFrom = (i: number) =>
    player.playQueue(
      nb.id,
      stops.map((s) => s.seg),
      i,
      "按路线连播",
    )
  if (!stops.length)
    return (
      <div className="route route--empty">
        <p className="muted">等第一条视频准备好，这里会排出一条跨视频的学习路线。</p>
      </div>
    )
  const cols = stops.length + gaps.length
  const compact = cols > 8
  return (
    <div className="route">
      <div className="route__bar">
        <span>
          {stops.length} 站 · 约 {fmtDur(total)} · 换乘 {videos} 条视频
        </span>
        <div className="route__legend">
          <span className="rl is-got">懂了</span>
          <span className="rl is-seen">看过</span>
          <span className="rl is-confused">有疑问</span>
          {gaps.length > 0 && <span className="rl is-gap">资料空缺</span>}
        </div>
        <div className="grow" />
        <button className="btn btn--ink btn--sm" onClick={() => playFrom(0)}>
          <ListVideo size={14} /> 按路线连播
        </button>
      </div>
      <div className="route__track" style={{ gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))` }}>
        {stops.map((s, i) => {
          const mark = nb.marks[s.conceptId]
          const next = i < stops.length - 1 ? hueOf(i + 1) : gaps.length ? "#cfc9bc" : null
          return (
            <button
              key={s.key}
              className={`rs${i % 2 ? " is-low" : " is-high"}${i === active ? " is-active" : ""}`}
              style={{ ...hueVars(entryOf(nb, s.video.id)?.hue), ["--next" as string]: next ?? "transparent" }}
              onClick={() => setSel(i)}
              aria-pressed={i === active}
              title={s.label}
            >
              <span className={`rs__line${next ? "" : " is-end"}${!next || i < stops.length - 1 ? "" : " is-dashed"}`} />
              <span className={`rs__dot is-${mark ?? "none"}`}>
                {mark === "got" && <Check size={10} strokeWidth={3.5} />}
                {mark === "confused" && "?"}
              </span>
              <span className="rs__label">
                <b>
                  {compact && s.auto ? CONCEPT_BY_ID[s.conceptId].short : s.label}
                  {nb.curated && s.auto && <em>新</em>}
                </b>
                <span className="mono">
                  {s.video.short} {fmt(s.segment.start)}
                </span>
              </span>
            </button>
          )
        })}
        {gaps.map((c, j) => {
          const i = stops.length + j
          return (
            <button
              key={c}
              className={`rs rs--gap${i % 2 ? " is-low" : " is-high"}`}
              onClick={() => go(paths.notebook(nb.id, "discover"))}
              title={`${CONCEPT_BY_ID[c].name}：资料里还没有视频讲到，去发现补充`}
            >
              <span className={`rs__line${j < gaps.length - 1 ? " is-dashed" : " is-end"}`} />
              <span className="rs__dot is-gap" />
              <span className="rs__label">
                <b>{compact ? CONCEPT_BY_ID[c].short : CONCEPT_BY_ID[c].name}</b>
                <span className="rs__find">
                  <Telescope size={11} /> 待补充
                </span>
              </span>
            </button>
          )
        })}
      </div>
      <StopDetail key={stops[active].key} stop={stops[active]} index={active} total={stops.length} onPlayFrom={() => playFrom(active)} />
    </div>
  )
}
