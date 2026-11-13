import {
  Check,
  ChevronDown,
  Clock3,
  Download,
  FilePlus2,
  GripVertical,
  Heading2,
  MessageCircleQuestion,
  NotebookPen,
  PanelRightClose,
  PanelRightOpen,
  Play,
  Sparkles,
  Telescope,
  Trash,
  Type,
  Undo2,
} from "lucide-react"
import { Fragment, useEffect, useMemo, useRef, useState } from "react"
import { segOf, videoOf } from "../../data/catalog"
import { CONCEPT_BY_ID } from "../../data/concepts"
import { noteToMarkdown } from "../../domain/markdown"
import { citesOf, sameInlines } from "../../domain/markup"
import { textBlock, uid } from "../../domain/notes"
import { entryOf, recsOf, segmentsAt } from "../../domain/selectors"
import { fmt, fmtDurShort, fmtRange, relTime } from "../../domain/time"
import type { Block, Hue, Inline, Note } from "../../domain/types"
import { useAddToNotes, useJump, useNbStrict } from "../../state/notebook-ctx"
import { usePlayer } from "../../state/player"
import { go, paths } from "../../state/router"
import { useStore } from "../../state/store"
import { useUI, useUIState } from "../../state/ui"
import { Cite, Inl } from "../../ui/Cite"
import { Frame } from "../../ui/Frame"
import { hueVars } from "../../ui/hues"
import { AutoTextarea, InlineEditor, type InlineEditorHandle } from "../../ui/InlineEditor"
import { Dropdown } from "../../ui/overlays"
import { CompareTable } from "../ask/Ask"

function blockVideos(b: Block): string[] {
  const ids = new Set<string>()
  const addSeg = (s: string) => {
    const seg = segOf(s)
    if (seg) ids.add(seg.videoId)
  }
  if (b.kind === "clip") addSeg(b.seg)
  if (b.kind === "text" || b.kind === "ai") citesOf(b.inl).forEach((c) => addSeg(c.seg))
  if (b.kind === "compare") b.cols.forEach((c) => ids.add(c))
  return [...ids]
}

interface RowProps {
  b: Block
  index: number
  note: Note
  dimmed: boolean
  flash: boolean
  autoFocus: boolean
  hueOf: (videoId: string) => Hue | undefined
  hueKey: string
  register: (id: string, h: InlineEditorHandle | null) => void
  onFocusEditor: (id: string) => void
  onInsertAfter: (index: number, b: Block) => void
  onRemove: (b: Block, index: number, quiet?: boolean) => void
}

function AiBlock({ b, update, editorProps }: { b: Extract<Block, { kind: "ai" }>; update: (p: Partial<Block>) => void; editorProps: Omit<Parameters<typeof InlineEditor>[0], "value" | "onChange"> }) {
  const [showOrig, setShowOrig] = useState(false)
  const onChange = (inl: Inline[]) => {
    const original = b.original ?? b.inl
    update({ inl, original, edited: !sameInlines(inl, original) })
  }
  return (
    <div className="nb-ai">
      <div className="nb-ai__h">
        <Sparkles size={12} />
        <span>AI 整理</span>
        {b.question && <span className="nb-ai__q">· {b.question}</span>}
        {b.edited && <span className="nb-ai__edited">已改写</span>}
        {b.edited && b.original && (
          <button className="nb-ai__toggle" onClick={() => setShowOrig((s) => !s)}>
            {showOrig ? "收起原文" : "对照原文"}
          </button>
        )}
      </div>
      <InlineEditor {...editorProps} value={b.inl} onChange={onChange} className="nb-ai__text" />
      {showOrig && b.original && (
        <div className="nb-ai__orig">
          <div className="nb-ai__orig-h">
            AI 原文
            <button
              className="btn btn--ghost btn--xs"
              onClick={() => {
                update({ inl: b.original, edited: false })
                setShowOrig(false)
              }}
            >
              <Undo2 size={12} /> 恢复原文
            </button>
          </div>
          <p>
            <Inl inl={b.original} />
          </p>
        </div>
      )}
    </div>
  )
}

function QuestionBlock({ b, update }: { b: Extract<Block, { kind: "question" }>; update: (p: Partial<Block>) => void }) {
  const nb = useNbStrict()
  const ui = useUI()
  const recs = useMemo(
    () => recsOf(nb).filter((r) => !r.entry && !r.dismissed && r.def.questionHint && b.text.includes(r.def.questionHint)),
    [nb, b.text],
  )
  return (
    <div className={`nb-q${b.resolved ? " is-resolved" : ""}`}>
      <button className="nb-q__mark" onClick={() => update({ resolved: !b.resolved })} title={b.resolved ? "标为未解决" : "标为已解决"}>
        {b.resolved ? <Check size={12} strokeWidth={3} /> : "?"}
      </button>
      <div className="nb-q__main">
        <AutoTextarea className="nb-q__text" value={b.text} placeholder="还没弄懂的地方…" onCommit={(text) => update({ text })} />
        {!b.resolved && b.text.trim() && (
          <div className="nb-q__acts">
            <button
              className="btn btn--xs"
              onClick={() => {
                ui.setAskDraft({ question: b.text, send: true })
                go(paths.notebook(nb.id, "ask"))
              }}
            >
              <MessageCircleQuestion size={12} /> 去问
            </button>
            {recs.length > 0 && (
              <button className="btn btn--xs btn--marker" onClick={() => go(paths.notebook(nb.id, "discover"))}>
                <Telescope size={12} /> 发现里有 {recs.length} 条视频可能回答
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  )
}

function ClipBlock({ b, update }: { b: Extract<Block, { kind: "clip" }>; update: (p: Partial<Block>) => void }) {
  const nb = useNbStrict()
  const jump = useJump()
  const seg = segOf(b.seg)
  const v = seg ? videoOf(seg.videoId) : undefined
  if (!seg || !v) return null
  const here = entryOf(nb, v.id)?.status === "ready"
  return (
    <div className="nb-clip" style={hueVars(here ? entryOf(nb, v.id)?.hue : undefined)}>
      <blockquote className="nb-clip__q">{b.quote}</blockquote>
      <div className="nb-clip__src">
        <button className="nb-clip__thumb" onClick={() => here && jump(v.id, b.start)} disabled={!here} aria-label="播放这段">
          <Frame spec={seg.frame} style={v.style} seed={seg.id} />
          <span className="nb-clip__play">
            <Play size={10} fill="currentColor" />
          </span>
        </button>
        <div className="nb-clip__meta">
          <div className="nb-clip__row">
            <Cite seg={b.seg} at={b.start} />
            <span className="muted" title={fmtRange(b.start, b.end)}>
              {fmtDurShort(b.end - b.start)}
            </span>
          </div>
          <span className="nb-clip__st">{seg.title}</span>
        </div>
      </div>
      <AutoTextarea className="nb-clip__c" value={b.comment ?? ""} multiline placeholder="写一句批注…" onCommit={(comment) => update({ comment })} />
    </div>
  )
}

function BlockRow(p: RowProps) {
  const nb = useNbStrict()
  const { dispatch } = useStore()
  const ui = useUI()
  const jump = useJump()
  const row = useRef<HTMLDivElement>(null)
  const { b } = p
  const update = (patch: Partial<Block>) => dispatch({ type: "updateBlock", nbId: nb.id, noteId: p.note.id, blockId: b.id, patch })
  const vids = blockVideos(b)
  const editorProps = {
    hueOf: p.hueOf,
    hueKey: p.hueKey,
    onCite: (seg: string, at: number) => {
      const s = segOf(seg)
      if (s) jump(s.videoId, at)
    },
    onFocus: () => p.onFocusEditor(b.id),
    autoFocus: p.autoFocus,
    ref: (h: InlineEditorHandle | null) => p.register(b.id, h),
  }
  let body
  switch (b.kind) {
    case "h":
      body = (
        <AutoTextarea
          className="nb-h"
          value={b.text}
          placeholder="小标题"
          autoFocus={p.autoFocus}
          onCommit={(text) => update({ text })}
          onEnter={() => p.onInsertAfter(p.index, textBlock())}
          onBackspaceEmpty={() => p.onRemove(b, p.index, true)}
        />
      )
      break
    case "text":
      body = (
        <InlineEditor
          {...editorProps}
          className="nb-text"
          value={b.inl}
          placeholder="写下你的理解…（Enter 新起一段，Ctrl+B 加粗）"
          onChange={(inl) => update({ inl })}
          onEnter={() => p.onInsertAfter(p.index, textBlock())}
          onBackspaceEmpty={() => p.onRemove(b, p.index, true)}
        />
      )
      break
    case "ai":
      body = <AiBlock b={b} update={update} editorProps={editorProps} />
      break
    case "clip":
      body = <ClipBlock b={b} update={update} />
      break
    case "question":
      body = <QuestionBlock b={b} update={update} />
      break
    case "compare":
      body = (
        <div className="nb-cmp" style={{ ["--cols" as string]: b.cols.length }}>
          <div className="nb-cmp__h">讲法对照 · {CONCEPT_BY_ID[b.conceptId]?.name}</div>
          <CompareTable cols={b.cols} rows={b.rows} />
        </div>
      )
      break
  }
  return (
    <div ref={row} className={`nbr k-${b.kind}${p.flash ? " is-flash" : ""}${p.dimmed ? " is-dim" : ""}`} data-block={b.id}>
      <div className="nbr__gut">
        <span
          className="nbr__grip"
          draggable
          title="拖动调整顺序"
          onDragStart={(e) => {
            e.dataTransfer.effectAllowed = "move"
            e.dataTransfer.setData("text/plain", "move")
            if (row.current) e.dataTransfer.setDragImage(row.current, 16, 16)
            ui.setDragging({ type: "move", noteId: p.note.id, blockId: b.id, label: "移到这里" })
          }}
          onDragEnd={() => ui.setDragging(null)}
        >
          <GripVertical size={13} />
        </span>
        <span className="nbr__prov">
          {vids.map((id) => (
            <i key={id} style={hueVars(p.hueOf(id))} title={videoOf(id)?.short} />
          ))}
        </span>
      </div>
      <div className="nbr__main">{body}</div>
      <button className="nbr__del icon-btn icon-btn--sm" onClick={() => p.onRemove(b, p.index)} aria-label="删除这段">
        <Trash size={13} />
      </button>
    </div>
  )
}

function download(name: string, text: string) {
  const blob = new Blob([text], { type: "text/markdown;charset=utf-8" })
  const url = URL.createObjectURL(blob)
  const a = document.createElement("a")
  a.href = url
  a.download = `${name.replace(/[\\/:*?"<>|]/g, "_") || "笔记"}.md`
  a.click()
  window.setTimeout(() => URL.revokeObjectURL(url), 1000)
}

export function NotesPanel() {
  const nb = useNbStrict()
  const { dispatch } = useStore()
  const ui = useUI()
  const { notesOpen, dragging, flashBlock, focusBlock } = useUIState()
  const player = usePlayer()
  const add = useAddToNotes()
  const note = nb.notes.find((n) => n.id === nb.activeNote) ?? nb.notes[0]
  const [dropAt, setDropAt] = useState<number | null>(null)
  const [focusVideo, setFocusVideo] = useState<string | null>(null)
  const list = useRef<HTMLDivElement>(null)
  const editors = useRef(new Map<string, InlineEditorHandle>())
  const lastEditor = useRef<string | null>(null)

  const hueOf = (videoId: string): Hue | undefined => {
    const e = entryOf(nb, videoId)
    return e && e.status === "ready" ? e.hue : undefined
  }
  const hueKey = nb.sources.map((s) => `${s.videoId}:${s.status === "ready" ? s.hue : "-"}`).join(",")

  useEffect(() => {
    if (!dragging) setDropAt(null)
  }, [dragging])

  useEffect(() => {
    const id = flashBlock ?? focusBlock
    if (!id || !list.current) return
    const el = list.current.querySelector<HTMLElement>(`[data-block="${id}"]`)
    el?.scrollIntoView({ block: "nearest", behavior: "smooth" })
  }, [flashBlock, focusBlock, note?.blocks.length])

  useEffect(() => {
    if (focusBlock) {
      const t = window.setTimeout(() => ui.setFocusBlock(null), 400)
      return () => window.clearTimeout(t)
    }
  }, [focusBlock, ui])

  if (!note) return null

  const playerHere = player.videoId && player.nbId === nb.id ? videoOf(player.videoId) : undefined
  const curSeg = playerHere ? segmentsAt(playerHere, player.t) : undefined

  const allVids = [...new Set(note.blocks.flatMap(blockVideos))]
  const citeCount = note.blocks.reduce(
    (a, b) => a + (b.kind === "clip" ? 1 : b.kind === "text" || b.kind === "ai" ? citesOf(b.inl).length : 0),
    0,
  )

  const insertAt = (index: number, b: Block, focus = true) => {
    dispatch({ type: "insertBlocks", nbId: nb.id, noteId: note.id, index, blocks: [b] })
    if (focus) ui.setFocusBlock(b.id)
  }
  const remove = (b: Block, index: number, quiet?: boolean) => {
    dispatch({ type: "removeBlock", nbId: nb.id, noteId: note.id, blockId: b.id })
    if (quiet) {
      const prev = note.blocks[index - 1]
      if (prev) {
        const h = editors.current.get(prev.id)
        if (h) window.setTimeout(() => h.focusEnd(), 0)
      }
      return
    }
    ui.toast("已删除一段笔记", {
      action: { label: "撤销", run: () => dispatch({ type: "insertBlocks", nbId: nb.id, noteId: note.id, index, blocks: [b] }) },
    })
  }

  const insertTime = () => {
    if (!playerHere || !curSeg) return
    const at = Math.floor(player.t)
    const id = lastEditor.current
    const h = id ? editors.current.get(id) : undefined
    if (h && note.blocks.some((b) => b.id === id)) {
      h.insertCite(curSeg.id, at)
      return
    }
    add([textBlock([{ t: "cite", seg: curSeg.id, at }, { t: "text", v: " " }])], "已插入时间点")
  }

  const indexAt = (y: number) => {
    const rows = list.current?.querySelectorAll<HTMLElement>("[data-block]") ?? []
    let i = 0
    for (const r of Array.from(rows)) {
      const rect = r.getBoundingClientRect()
      if (y > rect.top + rect.height / 2) i++
      else break
    }
    return i
  }

  const drop = (index: number) => {
    if (!dragging) return
    if (dragging.type === "blocks") add(dragging.blocks, `已存入${dragging.label}`, index)
    else if (dragging.noteId === note.id) dispatch({ type: "moveBlock", nbId: nb.id, noteId: note.id, blockId: dragging.blockId, to: index })
    setDropAt(null)
    ui.setDragging(null)
  }

  if (!notesOpen)
    return (
      <aside
        className={`pane pane--notes is-collapsed${dragging?.type === "blocks" ? " is-drop" : ""}`}
        onDragOver={(e) => {
          if (dragging?.type !== "blocks") return
          e.preventDefault()
          e.dataTransfer.dropEffect = "copy"
        }}
        onDrop={(e) => {
          e.preventDefault()
          drop(note.blocks.length)
        }}
      >
        <button className="rail" onClick={() => ui.setNotesOpen(true)} title="展开笔记">
          <PanelRightOpen size={16} />
          <span className="rail__label">笔记</span>
          <span className="rail__n mono">{note.blocks.length}</span>
          {dragging?.type === "blocks" && <span className="rail__drop">放到这里</span>}
        </button>
      </aside>
    )

  return (
    <aside
      className={`pane pane--notes${dragging ? " is-drop" : ""}`}
      onDragOver={(e) => {
        if (!dragging) return
        e.preventDefault()
        e.dataTransfer.dropEffect = dragging.type === "move" ? "move" : "copy"
        const i = indexAt(e.clientY)
        if (i !== dropAt) setDropAt(i)
      }}
      onDragLeave={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node)) setDropAt(null)
      }}
      onDrop={(e) => {
        e.preventDefault()
        drop(dropAt ?? note.blocks.length)
      }}
    >
      <header className="pane__head nh">
        <Dropdown
          width={280}
          button={({ toggle }) => (
            <button className="nh__switch" onClick={toggle}>
              <NotebookPen size={15} />
              <span className="nh__name">笔记</span>
              <span className="nh__count mono">{nb.notes.length}</span>
              <ChevronDown size={13} />
            </button>
          )}
        >
          {(close) => (
            <>
              {nb.notes.map((n) => (
                <button
                  key={n.id}
                  className={`dd__item${n.id === note.id ? " is-active" : ""}`}
                  onClick={() => {
                    close()
                    dispatch({ type: "setNote", nbId: nb.id, noteId: n.id })
                  }}
                >
                  <span className="grow">{n.title}</span>
                  <span className="muted">{relTime(n.updatedAt)}</span>
                </button>
              ))}
              <div className="dd__sep" />
              <button
                className="dd__item"
                onClick={() => {
                  close()
                  const n: Note = { id: uid("note"), title: "新笔记", blocks: [], updatedAt: Date.now() }
                  dispatch({ type: "newNote", nbId: nb.id, note: n })
                }}
              >
                <FilePlus2 size={14} /> 新建一篇笔记
              </button>
            </>
          )}
        </Dropdown>
        <div className="grow" />
        <Dropdown
          align="right"
          width={200}
          button={({ toggle }) => (
            <button className="icon-btn icon-btn--sm" onClick={toggle} title="导出">
              <Download size={15} />
            </button>
          )}
        >
          {(close) => (
            <>
              <button
                className="dd__item"
                onClick={() => {
                  close()
                  download(note.title, noteToMarkdown(note))
                }}
              >
                下载 Markdown
              </button>
              <button
                className="dd__item"
                onClick={() => {
                  close()
                  void navigator.clipboard?.writeText(noteToMarkdown(note))
                  ui.toast("已复制 Markdown，引用会变成带时间点的 YouTube 链接")
                }}
              >
                复制 Markdown
              </button>
            </>
          )}
        </Dropdown>
        <button className="icon-btn icon-btn--sm" onClick={() => ui.setNotesOpen(false)} title="收起笔记">
          <PanelRightClose size={15} />
        </button>
      </header>

      <div className="nlist" ref={list}>
        <AutoTextarea
          className="note__title"
          value={note.title}
          onCommit={(title) => title.trim() && dispatch({ type: "renameNote", nbId: nb.id, noteId: note.id, title: title.trim() })}
          aria-label="笔记标题"
        />
        <div className="note__prov">
          {note.blocks.length} 段 · {citeCount} 处出处
          {allVids.map((id) => (
            <button
              key={id}
              className={`note__pv${focusVideo === id ? " is-on" : ""}`}
              style={hueVars(hueOf(id))}
              onMouseEnter={() => setFocusVideo(id)}
              onMouseLeave={() => setFocusVideo(null)}
              title="悬停：高亮引用这条视频的段落"
            >
              <i className="dot" />
              {videoOf(id)?.short}
            </button>
          ))}
        </div>
        {note.blocks.map((b, i) => (
          <Fragment key={b.id}>
            {dropAt === i && dragging && <div className="dropline">{dragging.label}</div>}
            <BlockRow
              b={b}
              index={i}
              note={note}
              dimmed={Boolean(focusVideo) && !blockVideos(b).includes(focusVideo!)}
              flash={flashBlock === b.id}
              autoFocus={focusBlock === b.id}
              hueOf={hueOf}
              hueKey={hueKey}
              register={(id, h) => {
                if (h) editors.current.set(id, h)
                else editors.current.delete(id)
              }}
              onFocusEditor={(id) => (lastEditor.current = id)}
              onInsertAfter={(index, blk) => insertAt(index + 1, blk)}
              onRemove={remove}
            />
          </Fragment>
        ))}
        {dropAt === note.blocks.length && dragging && <div className="dropline">{dragging.label}</div>}
        {note.blocks.length === 0 ? (
          <div className="nempty">
            <p className="hand">这里是你自己的笔记。</p>
            <ul>
              <li>把回答、总览段落或引用芯片拖进来</li>
              <li>看视频时点「摘录」或「记一笔」</li>
              <li>或者直接写下你的理解</li>
            </ul>
            <button className="btn btn--sm" onClick={() => insertAt(0, textBlock())}>
              开始写
            </button>
          </div>
        ) : (
          <button className="nadd" onClick={() => insertAt(note.blocks.length, textBlock())}>
            ＋ 接着写
          </button>
        )}
      </div>

      <footer className="ntool">
        <button className="ntool__b" onMouseDown={(e) => e.preventDefault()} onClick={() => insertAt(note.blocks.length, textBlock())} title="添加一段文字">
          <Type size={14} /> 文字
        </button>
        <button
          className="ntool__b"
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => insertAt(note.blocks.length, { id: uid(), kind: "h", text: "" })}
          title="添加小标题"
        >
          <Heading2 size={14} /> 标题
        </button>
        <button
          className="ntool__b"
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => insertAt(note.blocks.length, { id: uid(), kind: "question", text: "" })}
          title="记下一个还没弄懂的问题"
        >
          <MessageCircleQuestion size={14} /> 疑问
        </button>
        <div className="grow" />
        <button
          className="ntool__b ntool__time"
          style={hueVars(playerHere ? hueOf(playerHere.id) : undefined)}
          onMouseDown={(e) => e.preventDefault()}
          onClick={insertTime}
          disabled={!playerHere}
          title={playerHere ? "在光标处插入正在播放的时间点" : "打开一条视频后可以插入时间点"}
        >
          <Clock3 size={14} />
          {playerHere ? (
            <>
              插入 <span className="mono">{playerHere.short} {fmt(player.t)}</span>
            </>
          ) : (
            "插入时间点"
          )}
        </button>
      </footer>
    </aside>
  )
}
