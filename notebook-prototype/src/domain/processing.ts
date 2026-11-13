import { videoOf } from "../data/catalog"
import type { SourceEntry, SourceStatus } from "./types"

export const STAGES: SourceStatus[] = ["meta", "transcript", "frames", "concepts"]

export const STATUS_LABEL: Record<SourceStatus, string> = {
  queued: "排队中",
  meta: "读取公开信息",
  transcript: "转写字幕",
  frames: "查看画面",
  concepts: "提炼知识点",
  ready: "已就绪",
  failed: "无法准备",
}

export const STAGE_SHORT: Record<string, string> = {
  meta: "信息",
  transcript: "字幕",
  frames: "画面",
  concepts: "知识点",
}

export const UNKNOWN_REASON = "演示数据里没有这条视频。真实环境会在这一步读取它的标题、字幕与画面。"

function stageMs(status: SourceStatus, videoId: string): number {
  const v = videoOf(videoId)
  const mins = v ? v.duration / 60 : 10
  switch (status) {
    case "meta":
      return 1800
    case "transcript":
    case "frames":
      return 3500 + mins * 120
    case "concepts":
      return 3200
    default:
      return 1000
  }
}

export function isWorking(s: SourceEntry): boolean {
  return s.status !== "ready" && s.status !== "failed"
}

/** Overall 0..1 progress across all preparation stages. */
export function overallProgress(s: SourceEntry): number {
  if (s.status === "ready") return 1
  if (s.status === "queued" || s.status === "failed") return 0
  const i = STAGES.indexOf(s.status)
  return (i + Math.min(1, s.progress)) / STAGES.length
}

/**
 * Advances the first unfinished source only: videos are prepared one at a
 * time, in the order they were added. Returns ids that became ready.
 */
export function advance(
  sources: SourceEntry[],
  dtMs: number,
  speed: number,
  now: number,
): { sources: SourceEntry[]; readied: string[]; failed: string[] } {
  const idx = sources.findIndex(isWorking)
  if (idx === -1) return { sources, readied: [], failed: [] }
  const cur = { ...sources[idx] }
  const readied: string[] = []
  const failed: string[] = []
  const known = Boolean(videoOf(cur.videoId))

  if (cur.status === "queued") {
    cur.status = "meta"
    cur.progress = 0
  } else {
    const pace = cur.pace ?? 1
    cur.progress += (dtMs * speed * pace) / stageMs(cur.status, cur.videoId)
    while (cur.progress >= 1 && isWorking(cur)) {
      const next: SourceStatus | undefined = STAGES[STAGES.indexOf(cur.status) + 1]
      if (cur.status === "meta" && !known) {
        cur.status = "failed"
        cur.failReason = UNKNOWN_REASON
        cur.progress = 0
        failed.push(cur.videoId)
        break
      }
      if (!next) {
        cur.status = "ready"
        cur.progress = 1
        cur.readyAt = now
        readied.push(cur.videoId)
        break
      }
      cur.status = next
      cur.progress -= 1
    }
  }
  const out = sources.slice()
  out[idx] = cur
  return { sources: out, readied, failed }
}
