import { createContext, useContext, useEffect, useReducer, useRef, type Dispatch, type ReactNode } from "react"
import { unknownVideoId, VIDEO_BY_YT } from "../data/catalog"
import { createSeed, DATA_VERSION, type AppData } from "../data/seed"
import { advance, isWorking } from "../domain/processing"
import { inferGoalConcepts } from "../domain/selectors"
import type { Block, Mark, Note, Notebook, SourceEntry, Thread, Turn } from "../domain/types"
import { pickHue } from "../ui/hues"

export type Action =
  | { type: "tick"; dt: number; now: number }
  | { type: "createNotebook"; nb: Notebook }
  | { type: "deleteNotebook"; id: string }
  | { type: "updateNotebook"; id: string; title?: string; goal?: string }
  | { type: "addSources"; nbId: string; items: { youtubeId: string; fromRec?: string }[]; now: number }
  | { type: "removeSource"; nbId: string; videoId: string }
  | { type: "restoreSource"; nbId: string; entry: SourceEntry; index: number; selected: boolean }
  | { type: "toggleSelect"; nbId: string; videoId: string }
  | { type: "setSelected"; nbId: string; ids: string[] }
  | { type: "merge"; nbId: string; videoIds: string[] }
  | { type: "setMark"; nbId: string; conceptId: string; mark: Mark | null }
  | { type: "setRouteOverride"; nbId: string; key: string; seg: string | null }
  | { type: "dismissRec"; nbId: string; recId: string; undo?: boolean }
  | { type: "newThread"; nbId: string; thread: Thread }
  | { type: "setThread"; nbId: string; threadId: string | null }
  | { type: "addTurn"; nbId: string; threadId: string; turn: Turn; title?: string }
  | { type: "settleTurn"; nbId: string; threadId: string; turnId: string }
  | { type: "newNote"; nbId: string; note: Note }
  | { type: "setNote"; nbId: string; noteId: string }
  | { type: "renameNote"; nbId: string; noteId: string; title: string }
  | { type: "insertBlocks"; nbId: string; noteId: string; index: number; blocks: Block[] }
  | { type: "updateBlock"; nbId: string; noteId: string; blockId: string; patch: Partial<Block> }
  | { type: "removeBlock"; nbId: string; noteId: string; blockId: string }
  | { type: "moveBlock"; nbId: string; noteId: string; blockId: string; to: number }
  | { type: "setSpeed"; speed: number }
  | { type: "reset"; data: AppData }

function mapNb(state: AppData, id: string, fn: (nb: Notebook) => Notebook): AppData {
  return { ...state, notebooks: state.notebooks.map((nb) => (nb.id === id ? fn(nb) : nb)) }
}

function touch(nb: Notebook): Notebook {
  return { ...nb, updatedAt: Date.now() }
}

function mapNote(nb: Notebook, noteId: string, fn: (n: Note) => Note): Notebook {
  return touch({
    ...nb,
    notes: nb.notes.map((n) => (n.id === noteId ? { ...fn(n), updatedAt: Date.now() } : n)),
  })
}

export function reducer(state: AppData, a: Action): AppData {
  switch (a.type) {
    case "tick": {
      let changed = false
      const notebooks = state.notebooks.map((nb) => {
        if (!nb.sources.some(isWorking)) return nb
        const r = advance(nb.sources, a.dt, state.speed, a.now)
        changed = true
        const selected = r.readied.length ? [...nb.selected, ...r.readied.filter((id) => !nb.selected.includes(id))] : nb.selected
        return { ...nb, sources: r.sources, selected }
      })
      return changed ? { ...state, notebooks } : state
    }
    case "createNotebook":
      return { ...state, notebooks: [a.nb, ...state.notebooks] }
    case "deleteNotebook":
      return { ...state, notebooks: state.notebooks.filter((n) => n.id !== a.id) }
    case "updateNotebook":
      return mapNb(state, a.id, (nb) =>
        touch({
          ...nb,
          title: a.title ?? nb.title,
          goal: a.goal ?? nb.goal,
          goalConcepts: a.goal !== undefined && !nb.curated ? inferGoalConcepts(a.goal) : nb.goalConcepts,
        }),
      )
    case "addSources":
      return mapNb(state, a.nbId, (nb) => {
        const sources = [...nb.sources]
        for (const item of a.items) {
          const v = VIDEO_BY_YT[item.youtubeId]
          const videoId = v?.id ?? unknownVideoId(item.youtubeId)
          if (sources.some((s) => s.videoId === videoId)) continue
          sources.push({
            videoId,
            youtubeId: item.youtubeId,
            hue: pickHue(
              sources.map((s) => s.hue),
              v?.preferredHue,
            ),
            status: "queued",
            progress: 0,
            addedAt: a.now,
            fromRec: item.fromRec,
          })
        }
        return touch({ ...nb, sources })
      })
    case "removeSource":
      return mapNb(state, a.nbId, (nb) =>
        touch({
          ...nb,
          sources: nb.sources.filter((s) => s.videoId !== a.videoId),
          selected: nb.selected.filter((id) => id !== a.videoId),
          merged: nb.merged.filter((id) => id !== a.videoId),
        }),
      )
    case "restoreSource":
      return mapNb(state, a.nbId, (nb) => {
        if (nb.sources.some((s) => s.videoId === a.entry.videoId)) return nb
        const sources = [...nb.sources]
        sources.splice(Math.min(a.index, sources.length), 0, a.entry)
        return touch({ ...nb, sources, selected: a.selected ? [...nb.selected, a.entry.videoId] : nb.selected })
      })
    case "toggleSelect":
      return mapNb(state, a.nbId, (nb) => ({
        ...nb,
        selected: nb.selected.includes(a.videoId)
          ? nb.selected.filter((id) => id !== a.videoId)
          : [...nb.selected, a.videoId],
      }))
    case "setSelected":
      return mapNb(state, a.nbId, (nb) => ({ ...nb, selected: a.ids }))
    case "merge":
      return mapNb(state, a.nbId, (nb) =>
        touch({ ...nb, merged: [...nb.merged, ...a.videoIds.filter((id) => !nb.merged.includes(id))] }),
      )
    case "setMark":
      return mapNb(state, a.nbId, (nb) => {
        const marks = { ...nb.marks }
        if (a.mark) marks[a.conceptId] = a.mark
        else delete marks[a.conceptId]
        return { ...nb, marks }
      })
    case "setRouteOverride":
      return mapNb(state, a.nbId, (nb) => {
        const routeOverrides = { ...nb.routeOverrides }
        if (a.seg) routeOverrides[a.key] = a.seg
        else delete routeOverrides[a.key]
        return { ...nb, routeOverrides }
      })
    case "dismissRec":
      return mapNb(state, a.nbId, (nb) => ({
        ...nb,
        dismissed: a.undo ? nb.dismissed.filter((id) => id !== a.recId) : [...nb.dismissed, a.recId],
      }))
    case "newThread":
      return mapNb(state, a.nbId, (nb) => ({ ...nb, threads: [a.thread, ...nb.threads], activeThread: a.thread.id }))
    case "setThread":
      return mapNb(state, a.nbId, (nb) => ({ ...nb, activeThread: a.threadId }))
    case "addTurn":
      return mapNb(state, a.nbId, (nb) =>
        touch({
          ...nb,
          threads: nb.threads.map((t) =>
            t.id === a.threadId ? { ...t, title: a.title ?? t.title, turns: [...t.turns, a.turn] } : t,
          ),
        }),
      )
    case "settleTurn":
      return mapNb(state, a.nbId, (nb) => ({
        ...nb,
        threads: nb.threads.map((t) =>
          t.id === a.threadId
            ? { ...t, turns: t.turns.map((u) => (u.id === a.turnId ? { ...u, fresh: false } : u)) }
            : t,
        ),
      }))
    case "newNote":
      return mapNb(state, a.nbId, (nb) => touch({ ...nb, notes: [...nb.notes, a.note], activeNote: a.note.id }))
    case "setNote":
      return mapNb(state, a.nbId, (nb) => ({ ...nb, activeNote: a.noteId }))
    case "renameNote":
      return mapNb(state, a.nbId, (nb) => mapNote(nb, a.noteId, (n) => ({ ...n, title: a.title })))
    case "insertBlocks":
      return mapNb(state, a.nbId, (nb) =>
        mapNote(nb, a.noteId, (n) => {
          const blocks = [...n.blocks]
          blocks.splice(Math.max(0, Math.min(a.index, blocks.length)), 0, ...a.blocks)
          return { ...n, blocks }
        }),
      )
    case "updateBlock":
      return mapNb(state, a.nbId, (nb) =>
        mapNote(nb, a.noteId, (n) => ({
          ...n,
          blocks: n.blocks.map((b) => (b.id === a.blockId ? ({ ...b, ...a.patch } as Block) : b)),
        })),
      )
    case "removeBlock":
      return mapNb(state, a.nbId, (nb) =>
        mapNote(nb, a.noteId, (n) => ({ ...n, blocks: n.blocks.filter((b) => b.id !== a.blockId) })),
      )
    case "moveBlock":
      return mapNb(state, a.nbId, (nb) =>
        mapNote(nb, a.noteId, (n) => {
          const from = n.blocks.findIndex((b) => b.id === a.blockId)
          if (from === -1) return n
          const blocks = [...n.blocks]
          const [b] = blocks.splice(from, 1)
          const to = a.to > from ? a.to - 1 : a.to
          blocks.splice(Math.max(0, Math.min(to, blocks.length)), 0, b)
          return { ...n, blocks }
        }),
      )
    case "setSpeed":
      return { ...state, speed: a.speed }
    case "reset":
      return a.data
  }
}

const KEY = "vidlens-notebook-proto"

function load(): AppData {
  try {
    const raw = localStorage.getItem(KEY)
    if (raw) {
      const data = JSON.parse(raw) as AppData
      if (data.version === DATA_VERSION && Array.isArray(data.notebooks)) return data
    }
  } catch {
    // Fall through to a fresh seed when storage is unavailable or corrupt.
  }
  return createSeed()
}

export function clearSaved() {
  try {
    localStorage.removeItem(KEY)
  } catch {
    // Storage may be unavailable; nothing to clear then.
  }
}

interface StoreValue {
  state: AppData
  dispatch: Dispatch<Action>
}

const StoreCtx = createContext<StoreValue | null>(null)

export function StoreProvider({ children }: { children: ReactNode }) {
  const [state, dispatch] = useReducer(reducer, undefined, load)
  const latest = useRef(state)
  latest.current = state
  const timer = useRef<number | null>(null)
  const adopted = useRef<AppData | null>(null)

  useEffect(() => {
    if (adopted.current === state) return
    if (timer.current !== null) return
    timer.current = window.setTimeout(() => {
      timer.current = null
      try {
        localStorage.setItem(KEY, JSON.stringify(latest.current))
      } catch {
        // Persistence is best-effort in the prototype.
      }
    }, 800)
  }, [state])

  useEffect(() => {
    // Only flush a pending write, so a stale tab never overwrites newer data from another tab.
    const flush = () => {
      if (timer.current === null) return
      window.clearTimeout(timer.current)
      timer.current = null
      try {
        localStorage.setItem(KEY, JSON.stringify(latest.current))
      } catch {
        // Ignore quota or privacy-mode errors.
      }
    }
    const onStorage = (e: StorageEvent) => {
      if (e.key !== KEY || !e.newValue) return
      try {
        const data = JSON.parse(e.newValue) as AppData
        if (data.version !== DATA_VERSION || !Array.isArray(data.notebooks)) return
        if (timer.current !== null) {
          window.clearTimeout(timer.current)
          timer.current = null
        }
        adopted.current = data
        dispatch({ type: "reset", data })
      } catch {
        // Ignore malformed writes from other tabs.
      }
    }
    window.addEventListener("beforeunload", flush)
    window.addEventListener("storage", onStorage)
    return () => {
      window.removeEventListener("beforeunload", flush)
      window.removeEventListener("storage", onStorage)
    }
  }, [])

  const working = state.notebooks.some((nb) => nb.sources.some(isWorking))
  useEffect(() => {
    if (!working) return
    let last = performance.now()
    const id = window.setInterval(() => {
      const now = performance.now()
      dispatch({ type: "tick", dt: now - last, now: Date.now() })
      last = now
    }, 200)
    return () => window.clearInterval(id)
  }, [working])

  return <StoreCtx.Provider value={{ state, dispatch }}>{children}</StoreCtx.Provider>
}

export function useStore(): StoreValue {
  const v = useContext(StoreCtx)
  if (!v) throw new Error("StoreProvider missing")
  return v
}

export function useNotebook(id: string | undefined): Notebook | undefined {
  const { state } = useStore()
  return state.notebooks.find((n) => n.id === id)
}
