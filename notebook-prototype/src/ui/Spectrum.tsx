import { videoOf } from "../data/catalog"
import { CONCEPT_BY_ID } from "../data/concepts"
import { overallProgress, STATUS_LABEL } from "../domain/processing"
import { coverage, levelOf } from "../domain/selectors"
import type { Mark, Notebook } from "../domain/types"
import { hueVars } from "./hues"

/** Every source as a strip proportional to its length; colour is the source, hatching means not ready. */
export function Spectrum({ nb, height = 8 }: { nb: Notebook; height?: number }) {
  return (
    <div className="spec" style={{ height }}>
      {nb.sources.map((e) => {
        const v = videoOf(e.videoId)
        const state = e.status === "ready" ? "ready" : e.status === "failed" ? "failed" : "pending"
        return (
          <span
            key={e.videoId}
            className={`spec__seg is-${state}`}
            style={{ flexGrow: v?.duration ?? 600, ...hueVars(e.hue) }}
            title={`${v?.short ?? e.youtubeId} · ${STATUS_LABEL[e.status]}`}
          >
            {state === "pending" && <i style={{ width: `${overallProgress(e) * 100}%` }} />}
          </span>
        )
      })}
      {nb.sources.length === 0 && <span className="spec__seg is-empty" style={{ flexGrow: 1 }} />}
    </div>
  )
}

export const MARK_LABEL: Record<Mark | "none" | "gap", string> = {
  got: "懂了",
  seen: "看过",
  confused: "有疑问",
  none: "未开始",
  gap: "资料空缺",
}

export function goalState(nb: Notebook, cid: string): Mark | "none" | "gap" {
  const m = nb.marks[cid]
  if (m) return m
  return levelOf(coverage(nb, cid)) === "gap" ? "gap" : "none"
}

/** One cell per goal concept: what the learner has understood so far. */
export function GoalProgress({ nb }: { nb: Notebook }) {
  return (
    <div className="gp">
      {nb.goalConcepts.map((cid) => {
        const s = goalState(nb, cid)
        return <span key={cid} className={`gp__cell is-${s}`} title={`${CONCEPT_BY_ID[cid]?.name} · ${MARK_LABEL[s]}`} />
      })}
    </div>
  )
}
