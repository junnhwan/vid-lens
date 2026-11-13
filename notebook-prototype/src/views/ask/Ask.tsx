import {
  ArrowUp,
  BookmarkPlus,
  Check,
  ChevronDown,
  CircleQuestionMark,
  Copy,
  GitCompareArrows,
  GripVertical,
  Info,
  LoaderCircle,
  MessageSquarePlus,
  NotebookPen,
  Plus,
  Telescope,
  X,
} from "lucide-react"
import { useEffect, useLayoutEffect, useRef, useState } from "react"
import { segOf, videoOf } from "../../data/catalog"
import { CONCEPT_BY_ID } from "../../data/concepts"
import { ask } from "../../domain/engine"
import { citesOf, inlineText } from "../../domain/markup"
import { blocksFromTurn, compareBlock, uid } from "../../domain/notes"
import { coverage, entryOf, isReady, scopeOf } from "../../domain/selectors"
import { fmt, relTime } from "../../domain/time"
import type { AnswerBlock, AskMode, CompareRow, Inline, Thread, Turn } from "../../domain/types"
import { useAddToNotes, useNbStrict } from "../../state/notebook-ctx"
import { go, paths } from "../../state/router"
import { useStore } from "../../state/store"
import { useUI, useUIState } from "../../state/ui"
import { Cite, Inl } from "../../ui/Cite"
import { hueVars } from "../../ui/hues"
import { Dropdown } from "../../ui/overlays"

export function CompareTable({ cols, rows }: { cols: string[]; rows: CompareRow[] }) {
  const nb = useNbStrict()
  return (
    <div className="cmp">
      <table>
        <thead>
          <tr>
            <th />
            {cols.map((id) => {
              const v = videoOf(id)
              return (
                <th key={id} style={hueVars(entryOf(nb, id)?.hue)}>
                  <span className="cmp__bar" />
                  <b>{v?.short}</b>
                  <span className="muted">{v?.angle}</span>
                </th>
              )
            })}
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.label}>
              <th>{r.label}</th>
              {cols.map((id) => (
                <td key={id}>
                  <Inl inl={r.cells[id] ?? []} />
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

function AnswerBlockView({ b }: { b: AnswerBlock }) {
  const nb = useNbStrict()
  const { dispatch } = useStore()
  const ui = useUI()
  const add = useAddToNotes()
  if (b.kind === "p")
    return (
      <p className="ans__p">
        <Inl inl={b.inl} hl />
      </p>
    )
  if (b.kind === "list")
    return (
      <ul className="ans__list">
        {b.items.map((it, i) => (
          <li key={i}>
            <Inl inl={it} hl />
          </li>
        ))}
      </ul>
    )
  if (b.kind === "compare")
    return (
      <div className="ans__cmp">
        <CompareTable cols={b.cols} rows={b.rows} />
        <button className="btn btn--xs ans__cmp-save" onClick={() => add([compareBlock(b.conceptId, b.cols, b.rows)], "已存入对比表")}>
          <BookmarkPlus size={12} /> 表格存入笔记
        </button>
      </div>
    )
  const inScope = b.videoId ? nb.selected.includes(b.videoId) : false
  return (
    <div className={`ans__note${b.action === "discover" ? " is-gap" : ""}`}>
      <Info size={15} />
      <p>
        <Inl inl={b.inl} />
      </p>
      {b.action === "discover" && (
        <button className="btn btn--sm" onClick={() => go(paths.notebook(nb.id, "discover"))}>
          <Telescope size={13} /> 去发现
        </button>
      )}
      {b.action === "scope" && b.videoId && isReady(nb, b.videoId) && (
        <button
          className="btn btn--sm"
          disabled={inScope}
          onClick={() => {
            dispatch({ type: "toggleSelect", nbId: nb.id, videoId: b.videoId! })
            ui.toast(`已把 ${videoOf(b.videoId!)?.short} 加入提问范围，可以再问一次`)
          }}
        >
          {inScope ? (
            <>
              <Check size={13} /> 已在范围内
            </>
          ) : (
            <>
              <Plus size={13} /> 加入提问范围
            </>
          )}
        </button>
      )}
    </div>
  )
}

function allCites(blocks: AnswerBlock[]) {
  return blocks.flatMap((b) => {
    if (b.kind === "p" || b.kind === "note") return citesOf(b.inl)
    if (b.kind === "list") return b.items.flatMap(citesOf)
    return b.rows.flatMap((r) => Object.values(r.cells).flatMap(citesOf))
  })
}

function answerText(blocks: AnswerBlock[]): string {
  const cite = (inl: Inline[]) =>
    inl
      .map((n) => (n.t === "cite" ? `[${videoOf(segOf(n.seg)?.videoId ?? "")?.short ?? ""} ${fmt(n.at)}]` : n.v))
      .join("")
  return blocks
    .map((b) => {
      if (b.kind === "p" || b.kind === "note") return cite(b.inl)
      if (b.kind === "list") return b.items.map((i) => `- ${cite(i)}`).join("\n")
      return b.rows.map((r) => `${r.label}：${b.cols.map((c) => `${videoOf(c)?.short} ${inlineText(r.cells[c] ?? [])}`).join("；")}`).join("\n")
    })
    .join("\n\n")
}

function TurnView({ turn, threadId, onFollow }: { turn: Turn; threadId: string; onFollow: (q: string) => void }) {
  const nb = useNbStrict()
  const { dispatch } = useStore()
  const ui = useUI()
  const add = useAddToNotes()
  const steps = turn.answer.steps
  const blocks = turn.answer.blocks
  const total = steps.length + blocks.length
  const [shown, setShown] = useState(turn.fresh ? 0 : total)
  const [openSteps, setOpenSteps] = useState(false)

  useEffect(() => {
    if (!turn.fresh) return
    let i = 0
    let timer = 0
    const tick = () => {
      i += 1
      setShown(i)
      if (i >= total) {
        dispatch({ type: "settleTurn", nbId: nb.id, threadId, turnId: turn.id })
        return
      }
      timer = window.setTimeout(tick, i < steps.length ? 430 : 240)
    }
    timer = window.setTimeout(tick, 300)
    return () => window.clearTimeout(timer)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [turn.id])

  const done = shown >= total
  const stepShown = Math.min(shown, steps.length)
  const blockShown = Math.max(0, shown - steps.length)
  const cites = allCites(blocks)
  const vids = [...new Set(cites.map((c) => segOf(c.seg)?.videoId).filter((x): x is string => Boolean(x)))]
  const saveBlocks = () => blocksFromTurn(turn)

  return (
    <article className="turn" data-turn={turn.id}>
      <header className="turn__q">
        <p className="turn__question">{turn.question}</p>
        <div className="turn__scope">
          {turn.mode === "compare" ? <GitCompareArrows size={12} /> : <CircleQuestionMark size={12} />}
          {turn.mode === "compare" ? "对比讲法" : "提问"} · 范围
          {turn.scope.map((id) => (
            <span key={id} className="sdot" style={hueVars(entryOf(nb, id)?.hue)}>
              <i className="dot" />
              {videoOf(id)?.short}
            </span>
          ))}
          <span className="muted">· {relTime(turn.createdAt)}</span>
        </div>
      </header>
      <div
        className="turn__a"
        draggable={done}
        onDragStart={(e) => {
          e.dataTransfer.setData("text/plain", turn.question)
          e.dataTransfer.effectAllowed = "copy"
          ui.setDragging({ type: "blocks", blocks: saveBlocks(), label: "问答" })
        }}
        onDragEnd={() => ui.setDragging(null)}
      >
        {done && (
          <span className="turn__grip" title="拖进笔记">
            <GripVertical size={14} />
          </span>
        )}
        {steps.length > 0 && (
          <div className={`steps${done ? " is-done" : ""}`}>
            {done ? (
              <button className="steps__sum" onClick={() => setOpenSteps((o) => !o)}>
                <Check size={13} /> 已在 {turn.scope.length} 条视频里检索并核对出处
                <ChevronDown size={13} className={openSteps ? "is-open" : undefined} />
              </button>
            ) : null}
            {(!done || openSteps) && (
              <ol className="steps__list">
                {steps.slice(0, Math.max(1, stepShown + (done ? 0 : 1))).map((s, i) => (
                  <li key={i} className={i < stepShown ? "is-done" : "is-cur"}>
                    {i < stepShown ? <Check size={12} /> : <LoaderCircle size={12} className="spin" />}
                    {s}
                  </li>
                ))}
              </ol>
            )}
          </div>
        )}
        <div className="ans">
          {blocks.slice(0, blockShown).map((b, i) => (
            <div key={i} className="ans__unit">
              <AnswerBlockView b={b} />
            </div>
          ))}
        </div>
        {done && (
          <footer className="turn__foot">
            {cites.length > 0 ? (
              <span className="turn__cites">
                {vids.map((id) => (
                  <i key={id} className="dot" style={hueVars(entryOf(nb, id)?.hue)} />
                ))}
                引用 {vids.length} 条视频的 {cites.length} 处
              </span>
            ) : (
              <span className="turn__cites muted">没有可引用的片段</span>
            )}
            <div className="grow" />
            <button
              className="btn btn--ghost btn--xs"
              onClick={() => {
                void navigator.clipboard?.writeText(answerText(blocks))
                ui.toast("已复制回答（含出处时间）")
              }}
            >
              <Copy size={12} /> 复制
            </button>
            {cites.length > 0 && (
              <button className="btn btn--xs" onClick={() => add(saveBlocks(), "已存入回答")}>
                <BookmarkPlus size={12} /> 存入笔记
              </button>
            )}
          </footer>
        )}
      </div>
      {done && turn.answer.followups.length > 0 && (
        <div className="turn__follow">
          {turn.answer.followups.map((f) => (
            <button key={f} className="follow" onClick={() => onFollow(f)}>
              {f}
            </button>
          ))}
        </div>
      )}
    </article>
  )
}

interface Suggestion {
  q: string
  why: string
  mode?: AskMode
}

function suggestions(nb: ReturnType<typeof useNbStrict>): Suggestion[] {
  const scope = scopeOf(nb)
  const out: Suggestion[] = []
  for (const n of nb.notes)
    for (const b of n.blocks) if (b.kind === "question" && !b.resolved) out.push({ q: b.text, why: "来自你笔记里的疑问" })
  for (const [cid, m] of Object.entries(nb.marks))
    if (m === "confused" && CONCEPT_BY_ID[cid]) out.push({ q: `我还没弄懂${CONCEPT_BY_ID[cid].name}，能换种讲法讲讲吗？`, why: "你标了“有疑问”" })
  const comparable = nb.goalConcepts.filter((c) => coverage(nb, c, scope).length >= 2)
  for (const c of comparable.slice(0, 2)) out.push({ q: `对比几种讲法：${CONCEPT_BY_ID[c].name}`, why: `${coverage(nb, c, scope).length} 条视频都讲到`, mode: "compare" })
  if (scope.length) out.push({ q: "为什么要除以 √dₖ？", why: "常见难点" })
  const seen = new Set<string>()
  return out.filter((s) => (seen.has(s.q) ? false : (seen.add(s.q), true))).slice(0, 6)
}

function Composer({
  onSend,
  draft,
}: {
  onSend: (q: string, mode: AskMode, ctx?: { seg: string; at: number }) => void
  draft: { text: string; mode?: AskMode; ctx?: { seg: string; at: number }; n: number } | null
}) {
  const nb = useNbStrict()
  const { dispatch } = useStore()
  const [text, setText] = useState("")
  const [mode, setMode] = useState<AskMode>("answer")
  const [ctx, setCtx] = useState<{ seg: string; at: number } | undefined>()
  const ref = useRef<HTMLTextAreaElement>(null)
  const scope = scopeOf(nb)

  useEffect(() => {
    if (!draft) return
    setText(draft.text)
    if (draft.mode) setMode(draft.mode)
    setCtx(draft.ctx)
    ref.current?.focus()
  }, [draft])

  useLayoutEffect(() => {
    const t = ref.current
    if (!t) return
    t.style.height = "0px"
    t.style.height = `${Math.min(140, Math.max(44, t.scrollHeight))}px`
  }, [text])

  const send = () => {
    const q = text.trim()
    if (!q) return
    onSend(q, mode, ctx)
    setText("")
    setCtx(undefined)
  }
  const ctxSeg = ctx ? segOf(ctx.seg) : undefined
  return (
    <div className="comp">
      {ctxSeg && ctx && (
        <div className="comp__ctx">
          关于
          <Cite seg={ctx.seg} at={ctx.at} />
          <span>{ctxSeg.title}</span>
          <button className="icon-btn icon-btn--sm" onClick={() => setCtx(undefined)} aria-label="去掉上下文">
            <X size={12} />
          </button>
        </div>
      )}
      <div className="comp__box">
        <textarea
          ref={ref}
          className="comp__input"
          value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
              e.preventDefault()
              send()
            }
          }}
          placeholder={
            scope.length
              ? mode === "compare"
                ? "想对比哪个知识点？例如：位置编码"
                : `向所选的 ${scope.length} 条视频提问…`
              : "先在下面选择至少一条已就绪的视频"
          }
        />
        <div className="comp__row">
          <div className="comp__scope">
            {nb.sources.map((e) => {
              const v = videoOf(e.videoId)
              if (e.status === "failed") return null
              if (e.status !== "ready")
                return (
                  <span key={e.videoId} className="schip is-pending" style={hueVars(e.hue)} title="准备好之后才能用于提问">
                    <LoaderCircle size={11} className="spin" />
                    {v?.short ?? "新视频"}
                  </span>
                )
              const on = nb.selected.includes(e.videoId)
              return (
                <button
                  key={e.videoId}
                  className={`schip${on ? " is-on" : ""}`}
                  style={hueVars(e.hue)}
                  onClick={() => dispatch({ type: "toggleSelect", nbId: nb.id, videoId: e.videoId })}
                  aria-pressed={on}
                  title={v?.titleZh}
                >
                  <i className="dot" />
                  {v?.short}
                </button>
              )
            })}
          </div>
          <div className="seg comp__mode">
            <button aria-pressed={mode === "answer"} onClick={() => setMode("answer")}>
              提问
            </button>
            <button aria-pressed={mode === "compare"} onClick={() => setMode("compare")}>
              对比讲法
            </button>
          </div>
          <button className="comp__send" disabled={!text.trim() || !scope.length} onClick={send} aria-label="发送">
            <ArrowUp size={16} strokeWidth={2.5} />
          </button>
        </div>
      </div>
      <p className="comp__hint">只根据所选视频回答，每句都标出处；视频里没讲的，会直接告诉你。</p>
    </div>
  )
}

export function Ask() {
  const nb = useNbStrict()
  const { dispatch } = useStore()
  const ui = useUI()
  const { askDraft } = useUIState()
  const thread: Thread | undefined = nb.threads.find((t) => t.id === nb.activeThread)
  const scroller = useRef<HTMLDivElement>(null)
  const [draft, setDraft] = useState<{ text: string; mode?: AskMode; ctx?: { seg: string; at: number }; n: number } | null>(null)
  const pendingScroll = useRef<string | null>(null)

  const send = (question: string, mode: AskMode, ctx?: { seg: string; at: number }, scopeOverride?: string[]) => {
    const scope = (scopeOverride ?? scopeOf(nb)).filter((id) => isReady(nb, id))
    const answer = ask(nb, { question, scope, mode, contextSeg: ctx?.seg, contextAt: ctx?.at })
    const turn: Turn = { id: uid("tu"), question, scope, mode, answer, createdAt: Date.now(), fresh: true }
    pendingScroll.current = turn.id
    if (!thread) {
      const t: Thread = { id: uid("th"), title: question.length > 16 ? `${question.slice(0, 16)}…` : question, turns: [turn], createdAt: Date.now() }
      dispatch({ type: "newThread", nbId: nb.id, thread: t })
    } else {
      dispatch({ type: "addTurn", nbId: nb.id, threadId: thread.id, turn })
    }
  }

  useEffect(() => {
    if (!askDraft) return
    if (askDraft.scope) {
      const ids = askDraft.scope.filter((id) => isReady(nb, id))
      if (ids.length) dispatch({ type: "setSelected", nbId: nb.id, ids })
    }
    const ctx = askDraft.contextSeg ? { seg: askDraft.contextSeg, at: askDraft.contextAt ?? 0 } : undefined
    if (askDraft.send) send(askDraft.question, askDraft.mode ?? "answer", ctx, askDraft.scope)
    else setDraft({ text: askDraft.question, mode: askDraft.mode, ctx, n: Date.now() })
    ui.setAskDraft(null)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [askDraft])

  useEffect(() => {
    const id = pendingScroll.current
    if (!id || !scroller.current) return
    const el = scroller.current.querySelector<HTMLElement>(`[data-turn="${id}"]`)
    if (el) {
      pendingScroll.current = null
      scroller.current.scrollTo({ top: el.offsetTop - 16, behavior: "smooth" })
    }
  })

  const sugg = suggestions(nb)
  return (
    <div className="askv">
      <div className="askv__bar">
        <Dropdown
          width={300}
          button={({ toggle }) => (
            <button className="btn btn--ghost btn--sm askv__thread" onClick={toggle}>
              <NotebookPen size={14} />
              {thread ? thread.title : "新话题"}
              <ChevronDown size={13} />
            </button>
          )}
        >
          {(close) => (
            <>
              {nb.threads.map((t) => (
                <button
                  key={t.id}
                  className={`dd__item${t.id === nb.activeThread ? " is-active" : ""}`}
                  onClick={() => {
                    close()
                    dispatch({ type: "setThread", nbId: nb.id, threadId: t.id })
                  }}
                >
                  <span className="grow">{t.title}</span>
                  <span className="muted mono">{t.turns.length}</span>
                </button>
              ))}
              {nb.threads.length === 0 && <div className="dd__empty">还没有话题</div>}
            </>
          )}
        </Dropdown>
        <div className="grow" />
        <button className="btn btn--sm" onClick={() => dispatch({ type: "setThread", nbId: nb.id, threadId: null })}>
          <MessageSquarePlus size={14} /> 新话题
        </button>
      </div>
      <div className="askv__scroll" ref={scroller}>
        {thread && thread.turns.length > 0 ? (
          <div className="askv__turns">
            {thread.turns.map((t) => (
              <TurnView key={t.id} turn={t} threadId={thread.id} onFollow={(q) => send(q, /^对比/.test(q) ? "compare" : "answer")} />
            ))}
          </div>
        ) : (
          <div className="askv__intro">
            <h2 className="askv__title">问问这些视频</h2>
            <p className="muted">回答只来自你勾选的视频，每一句都带着出处，点开就能回到视频原处核对。</p>
            <div className="sugg">
              {sugg.map((s) => (
                <button key={s.q} className="sugg__item" onClick={() => send(s.q, s.mode ?? (/^对比/.test(s.q) ? "compare" : "answer"))}>
                  <span className="sugg__why">{s.why}</span>
                  <span className="sugg__q">{s.q}</span>
                </button>
              ))}
            </div>
          </div>
        )}
      </div>
      <Composer onSend={(q, m, c) => send(q, m, c)} draft={draft} />
    </div>
  )
}
