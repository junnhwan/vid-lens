import { Fragment, useLayoutEffect, useRef, useState, type ReactNode } from "react"
import { segOf, videoOf } from "../data/catalog"
import { clipFrom } from "../domain/notes"
import { entryOf, lineAt } from "../domain/selectors"
import { fmt, fmtRange } from "../domain/time"
import type { Inline } from "../domain/types"
import { useJump, useNb } from "../state/notebook-ctx"
import { usePreview, useUI } from "../state/ui"
import { Frame } from "./Frame"
import { hueVars } from "./hues"

export function Cite({ seg, at, compact }: { seg: string; at: number; compact?: boolean }) {
  const nb = useNb()
  const ui = useUI()
  const jump = useJump()
  const ref = useRef<HTMLButtonElement>(null)
  const s = segOf(seg)
  const v = s ? videoOf(s.videoId) : undefined
  if (!s || !v) return null
  const entry = nb ? entryOf(nb, v.id) : undefined
  const missing = !entry || entry.status !== "ready"
  return (
    <button
      ref={ref}
      type="button"
      className={`cite${missing ? " cite--missing" : ""}`}
      style={hueVars(missing ? undefined : entry?.hue)}
      onClick={(e) => {
        e.stopPropagation()
        ui.hidePreview(true)
        if (!missing) jump(v.id, at)
      }}
      onMouseEnter={() => ref.current && ui.showPreview({ seg, at, rect: ref.current.getBoundingClientRect(), missing })}
      onMouseLeave={() => ui.hidePreview()}
      draggable={!missing}
      onDragStart={(e) => {
        ui.hidePreview(true)
        const b = clipFrom(seg, at)
        if (!b) return
        e.dataTransfer.setData("text/plain", `${v.short} ${fmt(at)}`)
        e.dataTransfer.effectAllowed = "copy"
        ui.setDragging({ type: "blocks", blocks: [b], label: "片段摘录" })
      }}
      onDragEnd={() => ui.setDragging(null)}
      aria-label={`${v.short} ${fmt(at)}${missing ? "（来源已移除）" : "，跳转播放"}`}
    >
      {!compact && <span className="cite__src">{v.short}</span>}
      <span className="cite__t">{fmt(at)}</span>
    </button>
  )
}

function textWithBreaks(v: string): ReactNode {
  if (!v.includes("\n")) return v
  const parts = v.split("\n")
  return parts.map((p, i) => (
    <Fragment key={i}>
      {p}
      {i < parts.length - 1 && <br />}
    </Fragment>
  ))
}

const TRAILING_PUNCT = /^[。，、；：！？）」』”’.,;:!?)]+/

export function Inl({ inl, hl }: { inl: Inline[]; hl?: boolean }) {
  return (
    <>
      {inl.map((x, i) => {
        const prev = inl[i - 1]
        if (x.t === "text") {
          const glued = prev?.t === "cite" ? (TRAILING_PUNCT.exec(x.v)?.[0] ?? "") : ""
          return <Fragment key={i}>{textWithBreaks(x.v.slice(glued.length))}</Fragment>
        }
        if (x.t === "b")
          return (
            <strong key={i} className={hl ? "hl" : undefined}>
              {x.v}
            </strong>
          )
        const next = inl[i + 1]
        const glued = next?.t === "text" ? TRAILING_PUNCT.exec(next.v)?.[0] : undefined
        if (!glued) return <Cite key={i} seg={x.seg} at={x.at} />
        return (
          <span key={i} className="nowrap">
            <Cite seg={x.seg} at={x.at} />
            {glued}
          </span>
        )
      })}
    </>
  )
}

/** Hover card for a citation: the frame and the transcript around the cited moment. */
export function PreviewLayer() {
  const p = usePreview()
  const nb = useNb()
  const ref = useRef<HTMLDivElement>(null)
  const [pos, setPos] = useState<{ left: number; top: number } | null>(null)

  useLayoutEffect(() => {
    if (!p || !ref.current) {
      setPos(null)
      return
    }
    const h = ref.current.offsetHeight
    const w = ref.current.offsetWidth
    const below = p.rect.bottom + 10 + h < window.innerHeight - 8
    const top = below ? p.rect.bottom + 10 : Math.max(8, p.rect.top - 10 - h)
    const left = Math.min(window.innerWidth - w - 12, Math.max(12, p.rect.left + p.rect.width / 2 - w / 2))
    setPos({ left, top })
  }, [p])

  if (!p) return null
  const seg = segOf(p.seg)
  const v = seg ? videoOf(seg.videoId) : undefined
  if (!seg || !v) return null
  const entry = nb ? entryOf(nb, v.id) : undefined
  const cur = lineAt(seg, p.at)
  const i = cur ? seg.lines.indexOf(cur) : -1
  const lines = i >= 0 ? seg.lines.slice(Math.max(0, i - 1), i + 2) : []
  return (
    <div
      ref={ref}
      className="pv"
      style={{ ...hueVars(entry?.hue), left: pos?.left ?? -9999, top: pos?.top ?? -9999, opacity: pos ? 1 : 0 }}
      aria-hidden
    >
      <div className="pv__frame">
        <Frame spec={seg.frame} style={v.style} seed={seg.id} />
        <span className="pv__badge">示意画面</span>
        <span className="pv__time mono">{fmt(p.at)}</span>
      </div>
      <div className="pv__body">
        <div className="pv__src">
          <span className="dot" />
          <b>{v.short}</b>
          <span className="muted">· {fmtRange(seg.start, seg.end)}</span>
        </div>
        <div className="pv__title">{seg.title}</div>
        {lines.length > 0 && (
          <div className="pv__lines">
            {lines.map((l) => (
              <p key={l.t} className={l === cur ? "is-cur" : undefined}>
                <span className="mono">{fmt(l.t)}</span>
                {l.text}
              </p>
            ))}
          </div>
        )}
        <div className="pv__foot">
          {p.missing ? "这条视频已不在笔记本里，引用保留了原始时间点" : "点击跳到这里播放 · 拖进笔记即摘录"}
        </div>
      </div>
    </div>
  )
}
