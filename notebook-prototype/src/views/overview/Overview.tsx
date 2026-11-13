import { BookmarkPlus, GitMerge, GripVertical, PenLine, Play, Telescope } from "lucide-react"
import { videoOf } from "../../data/catalog"
import { aiBlock } from "../../domain/notes"
import { isWorking } from "../../domain/processing"
import { coveredConcepts, entryOf, overviewOf, readyIds, readyVideos, totalDuration } from "../../domain/selectors"
import { fmtDur } from "../../domain/time"
import type { Inline } from "../../domain/types"
import { useAddToNotes, useNbStrict } from "../../state/notebook-ctx"
import { usePlayerApi } from "../../state/player"
import { go, paths } from "../../state/router"
import { useStore } from "../../state/store"
import { useUI } from "../../state/ui"
import { Inl } from "../../ui/Cite"
import { SourceCover } from "../../ui/Cover"
import { Frame } from "../../ui/Frame"
import { hueVars } from "../../ui/hues"
import { AutoTextarea } from "../../ui/InlineEditor"
import { Stages } from "../sources/SourcesPanel"
import { RouteMap } from "./RouteMap"

function Para({ inl, from, fresh }: { inl: Inline[]; from?: string; fresh?: boolean }) {
  const nb = useNbStrict()
  const ui = useUI()
  const add = useAddToNotes()
  const v = from ? videoOf(from) : undefined
  const block = () => aiBlock(inl, "笔记本总览")
  return (
    <div
      className={`para${fresh ? " is-fresh" : ""}`}
      draggable
      onDragStart={(e) => {
        e.dataTransfer.setData("text/plain", "总览段落")
        e.dataTransfer.effectAllowed = "copy"
        ui.setDragging({ type: "blocks", blocks: [block()], label: "总览段落" })
      }}
      onDragEnd={() => ui.setDragging(null)}
    >
      <span className="para__grip" aria-hidden>
        <GripVertical size={14} />
      </span>
      {v && (
        <span className="para__from" style={hueVars(entryOf(nb, v.id)?.hue)}>
          <i className="dot" /> 新加入 · {v.short}
        </span>
      )}
      <p className="para__text">
        <Inl inl={inl} hl />
      </p>
      <button className="para__save" onClick={() => add([block()], "已存入总览段落")} title="存入笔记">
        <BookmarkPlus size={14} />
      </button>
    </div>
  )
}

function Summary() {
  const nb = useNbStrict()
  const { dispatch } = useStore()
  const ov = overviewOf(nb)
  const working = nb.sources.filter(isWorking)
  if (!ov.paragraphs.length)
    return (
      <div className="sum sum--empty">
        <p>还没有准备好的视频。第一条视频就绪后，这里会写出它讲了什么；之后每加入一条，都可以把新内容合并进来。</p>
      </div>
    )
  return (
    <div className="sum">
      <div className="sum__basis">
        根据
        {ov.basedOn.map((id) => {
          const v = videoOf(id)
          return (
            <span key={id} className="sum__src" style={hueVars(entryOf(nb, id)?.hue)}>
              <i className="dot" />
              {v?.short}
            </span>
          )
        })}
        整理
        {working.length > 0 && <span className="muted">· 另有 {working.length} 条正在准备，尚未读到</span>}
      </div>
      {ov.pending.length > 0 && (
        <div className="merge">
          <GitMerge size={16} />
          <div className="merge__text">
            <b>{ov.pending.map((v) => v.short).join("、")}</b> 已经准备好，总览还没有考虑它。
            <span className="muted">合并后会补充它带来的新内容，原有段落保持不变。</span>
          </div>
          <button className="btn btn--marker btn--sm" onClick={() => dispatch({ type: "merge", nbId: nb.id, videoIds: ov.pending.map((v) => v.id) })}>
            合并进总览
          </button>
        </div>
      )}
      <div className="sum__body">
        {ov.paragraphs.map((p, i) => (
          <Para key={i} inl={p.inl} from={p.from} fresh={Boolean(p.from) && nb.merged[nb.merged.length - 1] === p.from} />
        ))}
      </div>
      {ov.gap && (
        <div className="gapnote">
          <span className="gapnote__mark">缺口</span>
          <p>
            <Inl inl={ov.gap} />
          </p>
          <button className="btn btn--sm" onClick={() => go(paths.notebook(nb.id, "discover"))}>
            <Telescope size={14} /> 去发现补充视频
          </button>
        </div>
      )}
    </div>
  )
}

function Perspectives() {
  const nb = useNbStrict()
  const player = usePlayerApi()
  return (
    <div className="persp">
      {nb.sources.map((e) => {
        const v = videoOf(e.videoId)
        if (e.status === "failed") return null
        if (e.status !== "ready" || !v)
          return (
            <article key={e.videoId} className="pc pc--pending" style={hueVars(e.hue)}>
              <SourceCover entry={e} className="pc__cover" />
              <div className="pc__body">
                <div className="pc__src">
                  <i className="dot" />
                  {v?.short ?? "新视频"}
                  <span className="muted">{v?.channel}</span>
                </div>
                <p className="pc__unknown">准备好之前，还不知道它的讲法。</p>
                {isWorking(e) && e.status !== "queued" ? <Stages entry={e} compact /> : <span className="muted">排队中</span>}
              </div>
            </article>
          )
        const first = v.segments.find((s) => s.relevance === "core") ?? v.segments[0]
        return (
          <article key={e.videoId} className="pc" style={hueVars(e.hue)}>
            <button className="pc__cover" onClick={() => player.open(nb.id, v.id, first.start)} aria-label={`从 ${v.short} 开始看`}>
              <Frame spec={v.cover} style={v.style} seed={`${v.id}-cover`} />
              <span className="pc__play">
                <Play size={14} fill="currentColor" />
              </span>
            </button>
            <div className="pc__body">
              <div className="pc__src">
                <i className="dot" />
                {v.short}
                <span className="muted">
                  {v.channel} · {fmtDur(v.duration)}
                </span>
              </div>
              <h4 className="pc__angle">{v.angle}</h4>
              <p className="pc__desc">{v.angleDesc}</p>
              <div className="pc__fit">
                <span>适合</span>
                {v.fitFor}
              </div>
            </div>
          </article>
        )
      })}
    </div>
  )
}

export function Overview() {
  const nb = useNbStrict()
  const { dispatch } = useStore()
  const ready = readyIds(nb)
  const concepts = coveredConcepts(nb).length
  const total = totalDuration(readyVideos(nb))
  return (
    <div className="ov">
      <header className="ov__hero">
        <AutoTextarea
          className="ov__title"
          value={nb.title}
          onCommit={(v) => v.trim() && dispatch({ type: "updateNotebook", id: nb.id, title: v.trim() })}
          aria-label="笔记本标题"
        />
        <div className="ov__goal">
          <span className="ov__goal-label">
            <PenLine size={13} /> 学习目标
          </span>
          <AutoTextarea
            className="ov__goal-text"
            value={nb.goal}
            multiline
            placeholder="写下你想弄懂到什么程度，发现页会据此找缺口"
            onCommit={(v) => dispatch({ type: "updateNotebook", id: nb.id, goal: v.trim() })}
            aria-label="学习目标"
          />
        </div>
        <div className="ov__stats">
          <span>
            <b>{ready.length}</b>/{nb.sources.length} 条视频就绪
          </span>
          <span>
            <b>{total > 0 ? fmtDur(total) : "—"}</b> 已读内容
          </span>
          <span>
            <b>{concepts}</b> 个知识点讲到
          </span>
          <span>
            <b>{nb.notes.reduce((a, n) => a + n.blocks.length, 0)}</b> 段笔记
          </span>
        </div>
      </header>

      <section className="ov__sec">
        <div className="eyebrow">
          <span className="eyebrow__n">01</span>
          <h2 className="sec-title">一页看懂</h2>
          <span>这些视频合起来讲了什么，各自补了哪一块</span>
        </div>
        <Summary />
      </section>

      <section className="ov__sec">
        <div className="eyebrow">
          <span className="eyebrow__n">02</span>
          <h2 className="sec-title">学习路线</h2>
          <span>按知识点的先后，从不同视频里挑出最合适的一段</span>
        </div>
        <RouteMap />
      </section>

      <section className="ov__sec">
        <div className="eyebrow">
          <span className="eyebrow__n">03</span>
          <h2 className="sec-title">几种讲法</h2>
          <span>每条视频的切入角度，决定了它适合在什么时候看</span>
        </div>
        <Perspectives />
      </section>
    </div>
  )
}
