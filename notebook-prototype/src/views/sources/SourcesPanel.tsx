import { Check, ClipboardPaste, Ellipsis, ExternalLink, Info, LoaderCircle, Plus, Trash } from "lucide-react"
import { useEffect, useMemo, useState } from "react"
import { videoOf } from "../../data/catalog"
import { isWorking, overallProgress, STAGE_SHORT, STAGES, STATUS_LABEL } from "../../domain/processing"
import { readyIds, scopeOf } from "../../domain/selectors"
import { fmt } from "../../domain/time"
import type { SourceEntry, Video } from "../../domain/types"
import { parseLinks, watchUrl } from "../../domain/youtube"
import { useNbStrict } from "../../state/notebook-ctx"
import { usePlayerApi } from "../../state/player"
import { useStore } from "../../state/store"
import { useUI } from "../../state/ui"
import { SourceCover } from "../../ui/Cover"
import { hueVars } from "../../ui/hues"
import { Dropdown } from "../../ui/overlays"
import { LinkList } from "../LinkList"

export function Stages({ entry, compact }: { entry: SourceEntry; compact?: boolean }) {
  const cur = STAGES.indexOf(entry.status)
  return (
    <div className={`stages${compact ? " stages--compact" : ""}`}>
      <div className="stages__row">
        {STAGES.map((s, i) => (
          <span key={s} className={`stages__step${i < cur ? " is-done" : i === cur ? " is-cur" : ""}`}>
            <i style={i === cur ? { width: `${Math.min(100, entry.progress * 100)}%` } : undefined} />
            {!compact && <em>{STAGE_SHORT[s]}</em>}
          </span>
        ))}
      </div>
      <div className="stages__label">
        <LoaderCircle size={12} className="spin" />
        {STATUS_LABEL[entry.status]}
        <span className="mono">{Math.round(overallProgress(entry) * 100)}%</span>
      </div>
    </div>
  )
}

/** Where the segments sit inside the video; darker means more central to the topic. */
function SegStrip({ video, onPick }: { video: Video; onPick: (t: number) => void }) {
  return (
    <div className="strip">
      {video.segments.map((s) => (
        <button
          key={s.id}
          className={`strip__seg is-${s.relevance}`}
          style={{ left: `${(s.start / video.duration) * 100}%`, width: `${((s.end - s.start) / video.duration) * 100}%` }}
          title={`${fmt(s.start)} ${s.title}`}
          onClick={(e) => {
            e.stopPropagation()
            onPick(s.start)
          }}
        />
      ))}
    </div>
  )
}

function SourceCard({ entry, index, ahead }: { entry: SourceEntry; index: number; ahead: number }) {
  const nb = useNbStrict()
  const { dispatch } = useStore()
  const ui = useUI()
  const player = usePlayerApi()
  const v = videoOf(entry.videoId)
  const ready = entry.status === "ready" && Boolean(v)
  const selected = ready && nb.selected.includes(entry.videoId)
  const remove = () => {
    const wasSelected = nb.selected.includes(entry.videoId)
    dispatch({ type: "removeSource", nbId: nb.id, videoId: entry.videoId })
    ui.toast(`已移除「${v?.short ?? entry.youtubeId}」，笔记里的引用会保留`, {
      action: {
        label: "撤销",
        run: () => dispatch({ type: "restoreSource", nbId: nb.id, entry, index, selected: wasSelected }),
      },
    })
  }
  return (
    <li className={`sc is-${entry.status}${selected ? " is-selected" : ""}`} style={hueVars(entry.hue)}>
      <button
        className={`check${selected ? " is-on" : ""}${ready ? "" : " is-disabled"}`}
        disabled={!ready}
        onClick={() => dispatch({ type: "toggleSelect", nbId: nb.id, videoId: entry.videoId })}
        title={ready ? (selected ? "从提问范围移除" : "加入提问范围") : "准备好之后才能用于提问"}
        aria-label={selected ? "从提问范围移除" : "加入提问范围"}
        aria-pressed={selected}
      >
        {selected && <Check size={11} strokeWidth={3.2} />}
      </button>
      <button className="sc__cover" disabled={!ready} onClick={() => v && player.open(nb.id, v.id, 0, { play: false })} aria-label="打开播放">
        <SourceCover entry={entry} />
        {ready && v && <span className="sc__dur mono">{fmt(v.duration)}</span>}
      </button>
      <div className="sc__body">
        <div className="sc__title" title={v?.title}>
          {v ? v.titleZh : <span className="mono">YouTube · {entry.youtubeId}</span>}
        </div>
        {ready && v ? (
          <>
            <div className="sc__meta">
              <b>{v.short}</b>
              <span>{v.channel}</span>
              <span>{v.segments.length} 个片段</span>
            </div>
            <SegStrip video={v} onPick={(t) => player.open(nb.id, v.id, t)} />
          </>
        ) : entry.status === "failed" ? (
          <div className="sc__fail">{entry.failReason}</div>
        ) : entry.status === "queued" ? (
          <div className="sc__meta">
            <span>排队中{ahead > 0 ? `，前面还有 ${ahead} 条` : ""}</span>
          </div>
        ) : (
          <Stages entry={entry} />
        )}
      </div>
      <div className="sc__more">
        <Dropdown
          align="right"
          button={({ toggle }) => (
            <button className="icon-btn icon-btn--sm" onClick={toggle} aria-label="更多操作">
              <Ellipsis size={15} />
            </button>
          )}
        >
          {(close) => (
            <>
              <a className="dd__item" href={watchUrl(entry.youtubeId)} target="_blank" rel="noreferrer" onClick={close}>
                <ExternalLink size={14} /> 在 YouTube 打开
              </a>
              <button
                className="dd__item is-danger"
                onClick={() => {
                  close()
                  remove()
                }}
              >
                <Trash size={14} /> 从笔记本移除
              </button>
            </>
          )}
        </Dropdown>
      </div>
    </li>
  )
}

function AddSources({ text, setText, onDone }: { text: string; setText: (s: string) => void; onDone: () => void }) {
  const nb = useNbStrict()
  const { dispatch } = useStore()
  const ui = useUI()
  const parsed = useMemo(() => parseLinks(text, nb.sources.map((s) => s.youtubeId)), [text, nb.sources])
  const ok = parsed.filter((p) => p.status === "ok")
  const add = () => {
    dispatch({ type: "addSources", nbId: nb.id, items: ok.map((p) => ({ youtubeId: p.youtubeId! })), now: Date.now() })
    ui.toast(`已加入 ${ok.length} 条视频，会按顺序逐条准备`)
    setText("")
    onDone()
  }
  return (
    <div className="add">
      <textarea
        className="textarea mono add__input"
        autoFocus
        rows={3}
        value={text}
        onChange={(e) => setText(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter" && (e.ctrlKey || e.metaKey) && ok.length) add()
        }}
        placeholder={"粘贴一条或多条 YouTube 链接\n空格、换行或逗号分隔都可以"}
      />
      <LinkList parsed={parsed} />
      <div className="add__foot">
        <span className="muted">
          <ClipboardPaste size={12} /> 在页面任意处直接粘贴链接也可以
        </span>
        <button className="btn btn--ink btn--sm" disabled={!ok.length} onClick={add}>
          加入{ok.length ? ` ${ok.length} 条` : ""}
        </button>
      </div>
    </div>
  )
}

export function SourcesPanel({ incoming, onIncoming }: { incoming: string | null; onIncoming: () => void }) {
  const nb = useNbStrict()
  const { dispatch } = useStore()
  const [adding, setAdding] = useState(nb.sources.length === 0)
  const [text, setText] = useState("")

  useEffect(() => {
    if (incoming === null) return
    setAdding(true)
    setText((t) => (t ? `${t}\n${incoming}` : incoming))
    onIncoming()
  }, [incoming, onIncoming])

  const ready = readyIds(nb)
  const scope = scopeOf(nb)

  return (
    <div className="src">
      <header className="pane__head">
        <h2 className="pane__title">资料</h2>
        <span className="pane__count mono">
          {ready.length}/{nb.sources.length} 就绪
        </span>
        <div className="grow" />
        <button className={`btn btn--sm${adding ? "" : " btn--ink"}`} onClick={() => setAdding((a) => !a)}>
          {adding ? (
            "收起"
          ) : (
            <>
              <Plus size={14} /> 添加视频
            </>
          )}
        </button>
      </header>
      {adding && <AddSources text={text} setText={setText} onDone={() => setAdding(false)} />}
      {ready.length > 0 && (
        <div className="src__scope">
          <span>
            勾选的视频组成<b>提问范围</b> · {scope.length}/{ready.length}
          </span>
          <div className="grow" />
          <button className="btn btn--ghost btn--xs" onClick={() => dispatch({ type: "setSelected", nbId: nb.id, ids: ready })}>
            全选
          </button>
          <button className="btn btn--ghost btn--xs" onClick={() => dispatch({ type: "setSelected", nbId: nb.id, ids: [] })}>
            清空
          </button>
        </div>
      )}
      <ul className="src__list">
        {nb.sources.map((e, i) => (
          <SourceCard
            key={e.videoId}
            entry={e}
            index={i}
            ahead={e.status === "queued" ? nb.sources.slice(0, i).filter(isWorking).length : 0}
          />
        ))}
        {nb.sources.length === 0 && !adding && (
          <li className="empty">
            还没有视频
            <button className="btn btn--sm" onClick={() => setAdding(true)}>
              <Plus size={14} /> 粘贴链接
            </button>
          </li>
        )}
      </ul>
      <footer className="src__foot">
        <Info size={13} />
        <span>视频逐条准备。就绪的视频才会进入总览、知识谱和问答；准备中的不会被当作已读。</span>
      </footer>
    </div>
  )
}
