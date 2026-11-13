import { ArrowRight, Ellipsis, Play, Plus, Settings2, Trash } from "lucide-react"
import { useState } from "react"
import { videoOf } from "../data/catalog"
import { createSeed } from "../data/seed"
import { isWorking } from "../domain/processing"
import { readyIds, routeOf } from "../domain/selectors"
import { fmt, fmtDur, relTime } from "../domain/time"
import type { Notebook } from "../domain/types"
import { usePlayerApi } from "../state/player"
import { go, paths } from "../state/router"
import { clearSaved, useStore } from "../state/store"
import { useUI } from "../state/ui"
import { hueVars } from "../ui/hues"
import { Logo } from "../ui/Logo"
import { PreviewStatus } from "../ui/PreviewStatus"
import { Dropdown } from "../ui/overlays"
import { GoalProgress, goalState, MARK_LABEL, Spectrum } from "../ui/Spectrum"
import { CreateNotebook } from "./CreateNotebook"

function totalMinutes(nb: Notebook): number {
  return nb.sources.reduce((a, s) => a + (videoOf(s.videoId)?.duration ?? 0), 0)
}

function ContinueCard({ nb }: { nb: Notebook }) {
  const player = usePlayerApi()
  const route = routeOf(nb)
  const next = route.find((s) => nb.marks[s.conceptId] !== "got")
  const counts = nb.goalConcepts.reduce<Record<string, number>>((acc, c) => {
    const s = goalState(nb, c)
    acc[s] = (acc[s] ?? 0) + 1
    return acc
  }, {})
  const working = nb.sources.filter(isWorking).length
  return (
    <article className="cont">
      <div className="cont__eyebrow">
        <span className="eyebrow__n">继续</span>
        <span>上次学习 {relTime(nb.updatedAt)}</span>
        {working > 0 && <span className="cont__busy">· {working} 条视频正在准备</span>}
      </div>
      <h2 className="cont__title">{nb.title}</h2>
      <p className="cont__goal">{nb.goal}</p>
      <div className="cont__spec">
        <Spectrum nb={nb} height={10} />
        <div className="cont__legend">
          {nb.sources.map((e) => {
            const v = videoOf(e.videoId)
            return (
              <span key={e.videoId} style={hueVars(e.hue)} className={e.status === "ready" ? undefined : "is-pending"}>
                <i className="dot" />
                {v?.short ?? "未知视频"}
              </span>
            )
          })}
          <span className="muted">共 {fmtDur(totalMinutes(nb))}</span>
        </div>
      </div>
      <div className="cont__row">
        <div className="cont__progress">
          <div className="cont__label">目标知识点</div>
          <GoalProgress nb={nb} />
          <div className="cont__counts">
            {(["got", "seen", "confused", "gap"] as const)
              .filter((k) => counts[k])
              .map((k) => (
                <span key={k}>
                  {MARK_LABEL[k]} {counts[k]}
                </span>
              ))}
          </div>
        </div>
        {next && (
          <button
            className="cont__next"
            style={hueVars(nb.sources.find((s) => s.videoId === next.video.id)?.hue)}
            onClick={() => {
              player.open(nb.id, next.video.id, next.segment.start)
              go(paths.notebook(nb.id))
            }}
          >
            <span className="cont__play">
              <Play size={14} fill="currentColor" />
            </span>
            <span>
              <span className="cont__label">下一站</span>
              <b>{next.label}</b>
              <span className="muted">
                {next.video.short} · {fmt(next.segment.start)}
              </span>
            </span>
          </button>
        )}
      </div>
      <button className="btn btn--ink btn--lg cont__open" onClick={() => go(paths.notebook(nb.id))}>
        打开笔记本 <ArrowRight size={16} />
      </button>
    </article>
  )
}

function NotebookCard({ nb }: { nb: Notebook }) {
  const { dispatch } = useStore()
  const ui = useUI()
  const ready = readyIds(nb).length
  return (
    <div className="nbcard" onClick={() => go(paths.notebook(nb.id))} role="link" tabIndex={0} onKeyDown={(e) => e.key === "Enter" && go(paths.notebook(nb.id))}>
      <div className="nbcard__top">
        <Spectrum nb={nb} height={6} />
      </div>
      <h3 className="nbcard__title">{nb.title}</h3>
      <p className="nbcard__goal">{nb.goal || "还没有写学习目标"}</p>
      <div className="nbcard__meta">
        <span>
          {ready}/{nb.sources.length} 条视频就绪
        </span>
        <span>{nb.notes.reduce((a, n) => a + n.blocks.length, 0)} 段笔记</span>
        <span>{relTime(nb.updatedAt)}</span>
      </div>
      <div className="nbcard__menu" onClick={(e) => e.stopPropagation()}>
        <Dropdown
          align="right"
          button={({ toggle }) => (
            <button className="icon-btn icon-btn--sm" onClick={toggle} aria-label="更多">
              <Ellipsis size={16} />
            </button>
          )}
        >
          {(close) => (
            <button
              className="dd__item is-danger"
              onClick={() => {
                close()
                dispatch({ type: "deleteNotebook", id: nb.id })
                ui.toast(`已删除「${nb.title}」`, { action: { label: "撤销", run: () => dispatch({ type: "createNotebook", nb }) } })
              }}
            >
              <Trash size={14} /> 删除笔记本
            </button>
          )}
        </Dropdown>
      </div>
    </div>
  )
}

export function DemoMenu() {
  const { state, dispatch } = useStore()
  const ui = useUI()
  return (
    <Dropdown
      align="right"
      width={260}
      button={({ toggle, open }) => (
        <button className={`btn btn--ghost btn--sm${open ? " is-open" : ""}`} onClick={toggle}>
          <Settings2 size={14} /> 演示设置
        </button>
      )}
    >
      {(close) => (
        <div className="demo">
          <div className="demo__label">视频准备速度</div>
          <div className="seg">
            {[1, 4, 12].map((s) => (
              <button key={s} aria-pressed={state.speed === s} onClick={() => dispatch({ type: "setSpeed", speed: s })}>
                {s}×
              </button>
            ))}
          </div>
          <p className="demo__note">原型里的视频内容、字幕和回答都是预置的演示数据；准备过程按真实步骤模拟。</p>
          <button
            className="dd__item is-danger"
            onClick={() => {
              close()
              clearSaved()
              dispatch({ type: "reset", data: createSeed() })
              go(paths.library())
              ui.toast("已恢复初始演示数据")
            }}
          >
            恢复初始演示数据
          </button>
        </div>
      )}
    </Dropdown>
  )
}

export function Library() {
  const { state } = useStore()
  const [creating, setCreating] = useState(false)
  const nbs = [...state.notebooks].sort((a, b) => b.updatedAt - a.updatedAt)
  const hero = nbs[0]
  return (
    <div className="lib">
      <header className="lib__top">
        <Logo />
        <span className="lib__tag">视频学习笔记本</span>
        <div className="grow" />
        <PreviewStatus />
        <DemoMenu />
      </header>
      <main className="lib__main">
        <section className="lib__hero">
          <div className="lib__intro">
            <h1 className="lib__title">
              想<span className="lib__mark">弄懂</span>一件事，
              <br />
              就把讲它的视频放在一起。
            </h1>
            <p className="lib__lede">
              把同一主题的 YouTube 视频收进一本笔记本。VidLens 逐条读完字幕与画面，按知识点把它们连起来：你可以对照几种讲法、追问细节，再把有用的部分连同出处记进自己的笔记。
            </p>
            <div className="lib__cta">
              <button className="btn btn--ink btn--lg" onClick={() => setCreating(true)}>
                <Plus size={16} /> 新建笔记本
              </button>
              <span className="muted">粘贴几条链接就能开始</span>
            </div>
            <ul className="lib__principles">
              <li>
                <b>逐条准备</b>先准备好的视频立刻可用
              </li>
              <li>
                <b>句句有出处</b>引用一点就回到视频原处
              </li>
              <li>
                <b>不装懂</b>没读过的视频，只按公开信息推荐
              </li>
            </ul>
          </div>
          {hero ? <ContinueCard nb={hero} /> : <div className="cont cont--empty">还没有笔记本</div>}
        </section>
        <section className="lib__all">
          <div className="lib__gh">
            <h2 className="sec-title">全部笔记本</h2>
            <span className="muted mono">{nbs.length}</span>
          </div>
          <div className="lib__cards">
            {nbs.map((nb) => (
              <NotebookCard key={nb.id} nb={nb} />
            ))}
            <button className="nbcard nbcard--new" onClick={() => setCreating(true)}>
              <Plus size={20} />
              <span>新建笔记本</span>
              <span className="muted">一个主题 · 一个目标 · 几条视频</span>
            </button>
          </div>
        </section>
      </main>
      <CreateNotebook open={creating} onClose={() => setCreating(false)} />
    </div>
  )
}
