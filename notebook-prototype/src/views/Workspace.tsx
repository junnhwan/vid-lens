import { BookOpen, ChevronRight, LoaderCircle, MessagesSquare, Telescope, Waypoints } from "lucide-react"
import { useCallback, useEffect, useState } from "react"
import { videoOf } from "../data/catalog"
import { isWorking, overallProgress, STATUS_LABEL } from "../domain/processing"
import { coveredConcepts, readyIds, recsOf } from "../domain/selectors"
import { parseLinks } from "../domain/youtube"
import { NotebookProvider } from "../state/notebook-ctx"
import { usePlayer, usePlayerApi } from "../state/player"
import { go, paths, type Tab } from "../state/router"
import { useNotebook } from "../state/store"
import { PreviewLayer } from "../ui/Cite"
import { hueVars } from "../ui/hues"
import { LogoMark } from "../ui/Logo"
import { PreviewStatus } from "../ui/PreviewStatus"
import { Ask } from "./ask/Ask"
import { Discover } from "./discover/Discover"
import { DemoMenu } from "./Library"
import { KnowledgeMap } from "./map/KnowledgeMap"
import { NotesPanel } from "./notes/NotesPanel"
import { Overview } from "./overview/Overview"
import { PlayerPanel } from "./player/PlayerPanel"
import { SourcesPanel } from "./sources/SourcesPanel"
import type { Notebook } from "../domain/types"

const TABS: { id: Tab; label: string; icon: typeof BookOpen }[] = [
  { id: "overview", label: "总览", icon: BookOpen },
  { id: "map", label: "知识谱", icon: Waypoints },
  { id: "ask", label: "问答", icon: MessagesSquare },
  { id: "discover", label: "发现", icon: Telescope },
]

function ProcessingPill({ nb }: { nb: Notebook }) {
  const api = usePlayerApi()
  const working = nb.sources.filter(isWorking)
  const cur = working.find((s) => s.status !== "queued") ?? working[0]
  if (!cur)
    return nb.sources.length ? (
      <span className="pp pp--idle">
        <i className="pp__ok" /> {readyIds(nb).length} 条视频全部就绪
      </span>
    ) : null
  const v = videoOf(cur.videoId)
  return (
    <button className="pp" style={hueVars(cur.hue)} onClick={api.close} title="查看资料面板">
      <LoaderCircle size={13} className="spin" />
      <span>
        正在准备 <b>{v?.short ?? "新视频"}</b> · {STATUS_LABEL[cur.status]}
      </span>
      <span className="pp__bar">
        <i style={{ width: `${overallProgress(cur) * 100}%` }} />
      </span>
      {working.length > 1 && <span className="muted">还有 {working.length - 1} 条排队</span>}
    </button>
  )
}

function Tabs({ nb, tab }: { nb: Notebook; tab: Tab }) {
  const recs = recsOf(nb).filter((r) => !r.dismissed && !r.entry).length
  const counts: Partial<Record<Tab, number>> = {
    map: coveredConcepts(nb).length,
    ask: nb.threads.length,
    discover: recs,
  }
  return (
    <nav className="tabs" role="tablist">
      {TABS.map((t, i) => (
        <a key={t.id} href={paths.notebook(nb.id, t.id)} role="tab" aria-selected={tab === t.id} className="tab" title={`${t.label}（${i + 1}）`}>
          <t.icon size={15} />
          <span className="tab__label">{t.label}</span>
          {counts[t.id] ? <span className="tab__n mono">{counts[t.id]}</span> : null}
        </a>
      ))}
    </nav>
  )
}

export function Workspace({ id, tab, concept }: { id: string; tab: Tab; concept?: string }) {
  const nb = useNotebook(id)
  const player = usePlayer()
  const api = usePlayerApi()
  const [incoming, setIncoming] = useState<string | null>(null)
  const playerOpen = Boolean(nb && player.videoId && player.nbId === nb.id)
  const clearIncoming = useCallback(() => setIncoming(null), [])

  useEffect(() => {
    if (!nb) return
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement
      if (t.closest?.("input, textarea, select, [contenteditable='true']") || e.ctrlKey || e.metaKey || e.altKey) return
      if (["1", "2", "3", "4"].includes(e.key)) {
        e.preventDefault()
        go(paths.notebook(nb.id, TABS[Number(e.key) - 1].id))
        return
      }
      if (!playerOpen) return
      if ((e.key === " " || e.key === "k") && !t.closest?.("button, a")) {
        e.preventDefault()
        api.toggle()
      } else if (e.key === "ArrowLeft") api.skip(-10)
      else if (e.key === "ArrowRight") api.skip(10)
      else if (e.key === "Escape") api.close()
    }
    const onPaste = (e: ClipboardEvent) => {
      const t = e.target as HTMLElement
      if (t.closest?.("input, textarea, [contenteditable='true']")) return
      const text = e.clipboardData?.getData("text/plain") ?? ""
      if (!parseLinks(text).some((p) => p.youtubeId)) return
      e.preventDefault()
      api.close()
      setIncoming(text)
    }
    window.addEventListener("keydown", onKey)
    window.addEventListener("paste", onPaste)
    return () => {
      window.removeEventListener("keydown", onKey)
      window.removeEventListener("paste", onPaste)
    }
  }, [nb, playerOpen, api])

  if (!nb)
    return (
      <div className="lost">
        <p>找不到这本笔记本，可能已经删除了。</p>
        <a className="btn" href={paths.library()}>
          回到书架
        </a>
      </div>
    )

  return (
    <NotebookProvider nb={nb}>
      <div className="ws">
        <header className="ws__top">
          <a href={paths.library()} className="ws__home" title="回到书架">
            <LogoMark size={24} />
          </a>
          <nav className="crumbs">
            <a href={paths.library()}>书架</a>
            <ChevronRight size={13} />
            <span className="crumbs__cur">{nb.title}</span>
          </nav>
          <ProcessingPill nb={nb} />
          <div className="grow" />
          <PreviewStatus />
          <span className="ws__keys">
            <span className="kbd">1</span>–<span className="kbd">4</span> 切换视图
            <span className="kbd">空格</span> 播放/暂停
          </span>
          <DemoMenu />
        </header>
        <div className="ws__body">
          <aside className={`pane pane--left${playerOpen ? " is-player" : ""}`}>
            {playerOpen ? <PlayerPanel /> : <SourcesPanel incoming={incoming} onIncoming={clearIncoming} />}
          </aside>
          <main className="pane pane--center">
            <Tabs nb={nb} tab={tab} />
            <div className={`center__body center__body--${tab}`} key={tab}>
              {tab === "overview" && <Overview />}
              {tab === "map" && <KnowledgeMap concept={concept} />}
              {tab === "ask" && <Ask />}
              {tab === "discover" && <Discover />}
            </div>
          </main>
          <NotesPanel />
        </div>
      </div>
      <PreviewLayer />
    </NotebookProvider>
  )
}
