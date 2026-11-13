import { Check, ChevronDown, CircleCheck, CircleQuestionMark, ExternalLink, EyeOff, GitCompareArrows, Plus, RotateCcw, X } from "lucide-react"
import { useState } from "react"
import { CONCEPT_BY_ID, STAGES } from "../../data/concepts"
import { coverage, fulfillment, LEVEL_LABEL, levelOf, overviewOf, recsOf, type RecView } from "../../domain/selectors"
import { fmt } from "../../domain/time"
import type { RecGroup } from "../../domain/types"
import { watchUrl } from "../../domain/youtube"
import { useNbStrict } from "../../state/notebook-ctx"
import { go, paths } from "../../state/router"
import { useStore } from "../../state/store"
import { useUI } from "../../state/ui"
import { Cite } from "../../ui/Cite"
import { SourceCover } from "../../ui/Cover"
import { NeutralCover } from "../../ui/Frame"
import { hueVars } from "../../ui/hues"
import { Stages } from "../sources/SourcesPanel"

const GROUPS: { id: RecGroup | "all"; label: string; hint: string }[] = [
  { id: "all", label: "全部", hint: "" },
  { id: "补空缺", label: "补空缺", hint: "目标里还没有视频讲到的" },
  { id: "加深", label: "加深", hint: "资料里讲得少、讲得浅的" },
  { id: "接着看", label: "接着看", hint: "已有视频的下一集、同一系列" },
  { id: "换讲法", label: "换讲法", hint: "风格不同的另一种讲解" },
]

function Chapters({ r }: { r: RecView }) {
  const [open, setOpen] = useState(false)
  const hits = new Set(r.def.chapterHits ?? [])
  const chapters = r.video.chapters
  if (!chapters.length) return null
  const shown = open ? chapters : chapters.filter((c) => hits.has(c.title)).slice(0, 3)
  return (
    <div className="rec__ch">
      <button className="rec__ch-h" onClick={() => setOpen((o) => !o)}>
        公开章节 <span className="mono">{chapters.length}</span>
        <span className="muted">· 来自 YouTube 页面</span>
        <ChevronDown size={13} className={open ? "is-open" : undefined} />
      </button>
      {shown.length > 0 && (
        <ol className="rec__chl">
          {shown.map((c) => (
            <li key={c.t} className={hits.has(c.title) ? "is-hit" : undefined}>
              <span className="mono">{fmt(c.t)}</span>
              <span className="rec__cht">{c.title}</span>
            </li>
          ))}
        </ol>
      )}
    </div>
  )
}

function Fulfillment({ r }: { r: RecView }) {
  const nb = useNbStrict()
  const f = fulfillment(nb, r)
  if (!f) return null
  const yes = f.found.filter((x) => x.seg).length
  return (
    <div className="ful">
      <div className="ful__h">
        <CircleCheck size={15} /> 已准备好 · 核对推荐时的推测
        <span className="muted">
          {yes}/{f.found.length} 项属实
        </span>
      </div>
      <ul className="ful__list">
        {f.found.map((x) => (
          <li key={x.conceptId} className={x.seg ? "is-yes" : "is-no"}>
            {x.seg ? <Check size={13} strokeWidth={3} /> : <X size={13} strokeWidth={3} />}
            <b>{CONCEPT_BY_ID[x.conceptId].name}</b>
            {x.seg ? (
              <>
                <Cite seg={x.seg.id} at={x.seg.start} />
                <span className="ful__t">{x.seg.title}</span>
              </>
            ) : (
              <span className="ful__t">视频里其实没有讲到</span>
            )}
          </li>
        ))}
      </ul>
      {f.extra.length > 0 && (
        <p className="ful__extra">
          推荐时没料到，它还讲到：
          {f.extra
            .map((c) => CONCEPT_BY_ID[c]?.name)
            .filter(Boolean)
            .join("、")}
        </p>
      )}
    </div>
  )
}

function RecCard({ r }: { r: RecView }) {
  const nb = useNbStrict()
  const { dispatch } = useStore()
  const ui = useUI()
  const e = r.entry
  const ready = e?.status === "ready"
  const failed = e?.status === "failed"
  const pendingMerge = ready && overviewOf(nb).pending.some((v) => v.id === r.video.id)
  const add = () => {
    dispatch({ type: "addSources", nbId: nb.id, items: [{ youtubeId: r.video.youtubeId, fromRec: r.def.id }], now: Date.now() })
    ui.toast(`已加入「${r.video.channel}」的视频，准备好之前不会被当作已读`)
  }
  const dismiss = () => {
    dispatch({ type: "dismissRec", nbId: nb.id, recId: r.def.id })
    ui.toast("已忽略这条推荐", { action: { label: "撤销", run: () => dispatch({ type: "dismissRec", nbId: nb.id, recId: r.def.id, undo: true }) } })
  }
  const expectInMap = r.def.expects.find((c) => coverage(nb, c).length > 0) ?? r.def.expects[0]
  return (
    <article className={`rec${e ? " is-added" : ""}${ready ? " is-ready" : ""}`} style={hueVars(e?.hue)}>
      <div className="rec__side">
        <div className="rec__cover">
          {e ? <SourceCover entry={e} /> : <NeutralCover />}
          <span className={`rec__badge${ready ? " is-ready" : ""}`}>{ready ? "已就绪" : e ? (failed ? "无法准备" : "准备中") : "未解析"}</span>
          <span className="rec__dur mono">{fmt(r.video.duration)}</span>
        </div>
        <div className="rec__chan">
          <b>{r.video.channel}</b>
          <span className="muted">{r.video.published}</span>
        </div>
      </div>
      <div className="rec__body">
        <div className="rec__top">
          <span className={`rec__group g-${r.def.group}`}>{r.def.group}</span>
          <span className="rec__match">
            匹配度 <b>{r.def.match}</b>
          </span>
        </div>
        <h3 className="rec__title">{r.video.title}</h3>
        <p className="rec__zh">{r.video.titleZh}</p>
        <div className="rec__why">
          <span className="rec__label">为什么推荐</span>
          <p>{r.def.reason}</p>
          <div className="rec__basis">
            依据
            {r.def.basis.map((b) => (
              <span key={b} className="tag tag--line">
                {b}
              </span>
            ))}
          </div>
        </div>
        {r.questionMatch && (
          <div className="rec__q">
            <CircleQuestionMark size={14} />
            <span>
              可能回答你笔记里的疑问：<b>「{r.questionMatch}」</b>
            </span>
          </div>
        )}
        {!ready && (
          <div className="rec__expect">
            <span className="rec__label">可能补上</span>
            {r.def.expects.map((c) => (
              <span key={c} className={`tag tag--dash${levelOf(coverage(nb, c)) === "gap" ? " is-gap" : ""}`}>
                {CONCEPT_BY_ID[c]?.name}
              </span>
            ))}
            <span className="muted rec__guess">按公开信息推测，加入后核对</span>
          </div>
        )}
        <Chapters r={r} />
        {e && !ready && !failed && (e.status === "queued" ? <div className="rec__queued muted">已加入，排队等待准备…</div> : <Stages entry={e} />)}
        {ready && <Fulfillment r={r} />}
        <div className="rec__acts">
          {!e && (
            <>
              <button className="btn btn--ink" onClick={add}>
                <Plus size={15} /> 加入笔记本
              </button>
              <button className="btn btn--ghost" onClick={dismiss}>
                不感兴趣
              </button>
            </>
          )}
          {ready && (
            <>
              {pendingMerge && (
                <button
                  className="btn btn--marker btn--sm"
                  onClick={() => {
                    dispatch({ type: "merge", nbId: nb.id, videoIds: [r.video.id] })
                    go(paths.notebook(nb.id, "overview"))
                  }}
                >
                  合并进总览
                </button>
              )}
              {expectInMap && (
                <button className="btn btn--sm" onClick={() => go(paths.notebook(nb.id, "map", expectInMap))}>
                  <GitCompareArrows size={14} /> 去知识谱对照
                </button>
              )}
            </>
          )}
          <div className="grow" />
          <a className="btn btn--ghost btn--sm" href={watchUrl(r.video.youtubeId)} target="_blank" rel="noreferrer">
            <ExternalLink size={13} /> YouTube
          </a>
        </div>
      </div>
    </article>
  )
}

export function Discover() {
  const nb = useNbStrict()
  const { dispatch } = useStore()
  const [group, setGroup] = useState<RecGroup | "all">("all")
  const [focus, setFocus] = useState<string | null>(null)
  const recs = recsOf(nb)
  const active = recs.filter((r) => !r.dismissed)
  const dismissed = recs.filter((r) => r.dismissed && !r.entry)
  const list = active.filter((r) => (group === "all" || r.def.group === group) && (!focus || r.def.expects.includes(focus)))
  const goal = nb.goalConcepts
  const gaps = goal.filter((c) => levelOf(coverage(nb, c)) === "gap")
  return (
    <div className="dsc">
      <div className="dsc__honest">
        <EyeOff size={16} />
        <p>
          <b>推荐只依据公开信息。</b>
          标题、简介、章节，加上你的学习目标和资料缺口。加入并准备好之前，VidLens 没有看过这些视频，所以不会替它们总结内容；准备好后会逐项核对推荐理由是否属实。
        </p>
      </div>

      <section className="dsc__goal">
        <div className="dsc__goal-h">
          <span className="rec__label">你的学习目标</span>
          <p>{nb.goal || "还没有写学习目标。写下目标后，这里能更准确地找出缺口。"}</p>
        </div>
        {goal.length > 0 && (
          <div className="covg">
            {STAGES.map((stage) => {
              const cs = goal.filter((c) => CONCEPT_BY_ID[c]?.stage === stage)
              if (!cs.length) return null
              return (
                <div key={stage} className="covg__col">
                  <div className="covg__stage">{stage}</div>
                  {cs.map((cid) => {
                    const cov = coverage(nb, cid)
                    const level = levelOf(cov)
                    return (
                      <button
                        key={cid}
                        className={`covt is-${level}`}
                        aria-pressed={focus === cid}
                        onClick={() => setFocus(focus === cid ? null : cid)}
                        title={level === "gap" ? "资料里还没有视频讲到" : `${cov.length} 条视频讲到`}
                      >
                        <span className="covt__name">{CONCEPT_BY_ID[cid].name}</span>
                        <span className="covt__dots">
                          {cov.map((x) => (
                            <i key={x.video.id} className="dot" style={hueVars(nb.sources.find((s) => s.videoId === x.video.id)?.hue)} />
                          ))}
                        </span>
                        <span className="covt__lvl">{LEVEL_LABEL[level]}</span>
                      </button>
                    )
                  })}
                </div>
              )
            })}
          </div>
        )}
        {gaps.length > 0 && (
          <p className="dsc__gaps">
            还没有视频讲到：<b>{gaps.map((c) => CONCEPT_BY_ID[c].name).join("、")}</b>
          </p>
        )}
      </section>

      <div className="dsc__filters">
        {GROUPS.map((g) => {
          const n = g.id === "all" ? active.length : active.filter((r) => r.def.group === g.id).length
          if (g.id !== "all" && n === 0) return null
          return (
            <button key={g.id} className="chip" aria-pressed={group === g.id} onClick={() => setGroup(g.id)} title={g.hint}>
              {g.label} <span className="mono">{n}</span>
            </button>
          )
        })}
        {focus && (
          <span className="dsc__focus">
            只看可能补上「{CONCEPT_BY_ID[focus].name}」的
            <button className="icon-btn icon-btn--sm" onClick={() => setFocus(null)} aria-label="取消筛选">
              <X size={12} />
            </button>
          </span>
        )}
      </div>

      <div className="dsc__list">
        {list.map((r) => (
          <RecCard key={r.def.id} r={r} />
        ))}
        {list.length === 0 && (
          <div className="empty">
            {active.length === 0 ? "暂时没有可推荐的视频——演示目录里的视频有限。" : "这个筛选下没有推荐。"}
          </div>
        )}
      </div>

      {dismissed.length > 0 && (
        <div className="dsc__dismissed">
          <span className="muted">已忽略 {dismissed.length} 条：</span>
          {dismissed.map((r) => (
            <button key={r.def.id} className="chip" onClick={() => dispatch({ type: "dismissRec", nbId: nb.id, recId: r.def.id, undo: true })}>
              <RotateCcw size={11} /> {r.video.channel} · {r.video.titleZh.slice(0, 14)}…
            </button>
          ))}
        </div>
      )}
    </div>
  )
}
