import type { Chapter, Line, Segment, Video } from "../domain/types"

export function tsec(s: string): number {
  return s
    .trim()
    .split(":")
    .map(Number)
    .reduce((acc, n) => acc * 60 + n, 0)
}

function timedLines(block: string): { t: number; text: string }[] {
  return block
    .split("\n")
    .map((l) => l.trim())
    .filter(Boolean)
    .map((l) => {
      const m = /^(\d+(?::\d+){1,2})\s+(.*)$/.exec(l)
      if (!m) throw new Error(`bad timed line: ${l}`)
      return { t: tsec(m[1]), text: m[2] }
    })
}

export function chapters(block: string): Chapter[] {
  return timedLines(block).map(({ t, text }) => ({ t, title: text }))
}

type SegBody = Omit<Segment, "id" | "videoId" | "start" | "end" | "lines">

export interface SegDraft {
  id: string
  start: number
  end: number
  body: SegBody
  lines: Line[]
}

export function S(
  id: string,
  start: string,
  end: string,
  body: SegBody,
  transcript = "",
): SegDraft {
  return { id, start: tsec(start), end: tsec(end), body, lines: timedLines(transcript) }
}

type VideoDraft = Omit<Video, "segments" | "duration"> & {
  duration: string
  segments: SegDraft[]
}

export function video(d: VideoDraft): Video {
  const segments: Segment[] = d.segments.map((s) => ({
    ...s.body,
    id: s.id,
    videoId: d.id,
    start: s.start,
    end: s.end,
    lines: s.lines,
  }))
  return { ...d, duration: tsec(d.duration), segments }
}
