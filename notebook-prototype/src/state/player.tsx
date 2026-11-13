import { createContext, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react"
import { segOf, videoOf } from "../data/catalog"

export interface PlayerQueue {
  segs: string[]
  index: number
  label: string
}

export interface PlayerState {
  nbId: string | null
  videoId: string | null
  t: number
  playing: boolean
  rate: number
  queue: PlayerQueue | null
}

export interface PlayerApi {
  open: (nbId: string, videoId: string, t: number, opts?: { play?: boolean }) => void
  playQueue: (nbId: string, segs: string[], index: number, label: string) => void
  toggle: () => void
  seek: (t: number) => void
  skip: (d: number) => void
  setRate: (r: number) => void
  step: (d: 1 | -1) => void
  close: () => void
}

const initial: PlayerState = { nbId: null, videoId: null, t: 0, playing: false, rate: 1, queue: null }

const StateCtx = createContext<PlayerState>(initial)
const ApiCtx = createContext<PlayerApi | null>(null)

/**
 * Simulated playback clock. The prototype has no real video stream, so time
 * simply advances while "playing"; frames and subtitles follow the clock.
 */
export function PlayerProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<PlayerState>(initial)
  const ref = useRef(state)
  ref.current = state

  useEffect(() => {
    if (!state.playing || !state.videoId) return
    let last = performance.now()
    const id = window.setInterval(() => {
      const now = performance.now()
      const dt = ((now - last) / 1000) * ref.current.rate
      last = now
      setState((s) => {
        if (!s.videoId || !s.playing) return s
        const v = videoOf(s.videoId)
        if (!v) return s
        let t = s.t + dt
        if (s.queue) {
          const seg = segOf(s.queue.segs[s.queue.index])
          if (seg && t >= seg.end) {
            const nextIndex = s.queue.index + 1
            const next = segOf(s.queue.segs[nextIndex] ?? "")
            if (!next) return { ...s, t: seg.end, playing: false }
            return { ...s, videoId: next.videoId, t: next.start, queue: { ...s.queue, index: nextIndex } }
          }
        }
        if (t >= v.duration) return { ...s, t: v.duration, playing: false }
        if (t < 0) t = 0
        return { ...s, t }
      })
    }, 250)
    return () => window.clearInterval(id)
  }, [state.playing, state.videoId])

  const api = useMemo<PlayerApi>(
    () => ({
      open: (nbId, videoId, t, opts) =>
        setState((s) => ({ ...s, nbId, videoId, t, playing: opts?.play ?? true, queue: null })),
      playQueue: (nbId, segs, index, label) => {
        const seg = segOf(segs[index])
        if (!seg) return
        setState((s) => ({ ...s, nbId, videoId: seg.videoId, t: seg.start, playing: true, queue: { segs, index, label } }))
      },
      toggle: () =>
        setState((s) => {
          if (!s.videoId) return s
          const v = videoOf(s.videoId)
          const atEnd = v && s.t >= v.duration - 0.5
          return { ...s, playing: !s.playing, t: atEnd && !s.playing ? 0 : s.t }
        }),
      seek: (t) =>
        setState((s) => {
          const v = s.videoId ? videoOf(s.videoId) : undefined
          return { ...s, t: Math.max(0, Math.min(v?.duration ?? t, t)) }
        }),
      skip: (d) =>
        setState((s) => {
          const v = s.videoId ? videoOf(s.videoId) : undefined
          return { ...s, t: Math.max(0, Math.min(v?.duration ?? s.t + d, s.t + d)) }
        }),
      setRate: (rate) => setState((s) => ({ ...s, rate })),
      step: (d) =>
        setState((s) => {
          if (!s.queue) return s
          const index = s.queue.index + d
          const seg = segOf(s.queue.segs[index] ?? "")
          if (!seg) return s
          return { ...s, videoId: seg.videoId, t: seg.start, playing: true, queue: { ...s.queue, index } }
        }),
      close: () => setState((s) => ({ ...s, videoId: null, playing: false, queue: null })),
    }),
    [],
  )

  return (
    <ApiCtx.Provider value={api}>
      <StateCtx.Provider value={state}>{children}</StateCtx.Provider>
    </ApiCtx.Provider>
  )
}

export function usePlayer(): PlayerState {
  return useContext(StateCtx)
}

export function usePlayerApi(): PlayerApi {
  const v = useContext(ApiCtx)
  if (!v) throw new Error("PlayerProvider missing")
  return v
}
