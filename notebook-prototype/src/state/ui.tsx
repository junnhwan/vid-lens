import { createContext, useContext, useMemo, useRef, useState, type ReactNode } from "react"
import type { AskMode, Block } from "../domain/types"

export interface Toast {
  id: number
  text: string
  tone?: "default" | "ready" | "warn"
  action?: { label: string; run: () => void }
}

export interface PreviewTarget {
  seg: string
  at: number
  rect: DOMRect
  missing?: boolean
}

/** Payload carried while dragging content toward the notes panel. */
export type DragPayload =
  | { type: "blocks"; blocks: Block[]; label: string }
  | { type: "move"; noteId: string; blockId: string; label: string }

export interface AskDraft {
  question: string
  mode?: AskMode
  scope?: string[]
  contextSeg?: string
  contextAt?: number
  send?: boolean
}

interface UIActions {
  toast: (text: string, opts?: Omit<Toast, "id" | "text">) => void
  dismissToast: (id: number) => void
  showPreview: (t: PreviewTarget) => void
  hidePreview: (immediate?: boolean) => void
  keepPreview: () => void
  setDragging: (p: DragPayload | null) => void
  setAskDraft: (d: AskDraft | null) => void
  setNotesOpen: (v: boolean | ((v: boolean) => boolean)) => void
  setFlashBlock: (id: string | null) => void
  setFocusBlock: (id: string | null) => void
}

interface UIState {
  dragging: DragPayload | null
  askDraft: AskDraft | null
  notesOpen: boolean
  flashBlock: string | null
  focusBlock: string | null
}

const ActionsCtx = createContext<UIActions | null>(null)
const StateCtx = createContext<UIState>({ dragging: null, askDraft: null, notesOpen: true, flashBlock: null, focusBlock: null })
const ToastCtx = createContext<Toast[]>([])
const PreviewCtx = createContext<PreviewTarget | null>(null)

export function UIProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<Toast[]>([])
  const [preview, setPreview] = useState<PreviewTarget | null>(null)
  const [dragging, setDragging] = useState<DragPayload | null>(null)
  const [askDraft, setAskDraft] = useState<AskDraft | null>(null)
  const [notesOpen, setNotesOpen] = useState(true)
  const [flashBlock, setFlashBlock] = useState<string | null>(null)
  const [focusBlock, setFocusBlock] = useState<string | null>(null)
  const seq = useRef(1)
  const hideTimer = useRef<number | null>(null)
  const showTimer = useRef<number | null>(null)

  const actions = useMemo<UIActions>(() => {
    const clearTimers = () => {
      if (hideTimer.current) window.clearTimeout(hideTimer.current)
      if (showTimer.current) window.clearTimeout(showTimer.current)
      hideTimer.current = null
      showTimer.current = null
    }
    const dismissToast = (id: number) => setToasts((ts) => ts.filter((t) => t.id !== id))
    return {
      dismissToast,
      toast: (text, opts = {}) => {
        const id = seq.current++
        setToasts((ts) => [...ts.slice(-2), { id, text, ...opts }])
        window.setTimeout(() => dismissToast(id), opts.action ? 6500 : 4200)
      },
      showPreview: (t) => {
        clearTimers()
        showTimer.current = window.setTimeout(() => setPreview(t), 240)
      },
      hidePreview: (immediate) => {
        clearTimers()
        if (immediate) setPreview(null)
        else hideTimer.current = window.setTimeout(() => setPreview(null), 160)
      },
      keepPreview: () => {
        if (hideTimer.current) window.clearTimeout(hideTimer.current)
        hideTimer.current = null
      },
      setDragging,
      setAskDraft,
      setNotesOpen,
      setFlashBlock: (id) => {
        setFlashBlock(id)
        if (id) window.setTimeout(() => setFlashBlock((cur) => (cur === id ? null : cur)), 1600)
      },
      setFocusBlock,
    }
  }, [])

  const state = useMemo(
    () => ({ dragging, askDraft, notesOpen, flashBlock, focusBlock }),
    [dragging, askDraft, notesOpen, flashBlock, focusBlock],
  )

  return (
    <ActionsCtx.Provider value={actions}>
      <StateCtx.Provider value={state}>
        <ToastCtx.Provider value={toasts}>
          <PreviewCtx.Provider value={preview}>{children}</PreviewCtx.Provider>
        </ToastCtx.Provider>
      </StateCtx.Provider>
    </ActionsCtx.Provider>
  )
}

export function useUI(): UIActions {
  const v = useContext(ActionsCtx)
  if (!v) throw new Error("UIProvider missing")
  return v
}

export function useUIState(): UIState {
  return useContext(StateCtx)
}

export function useToasts(): Toast[] {
  return useContext(ToastCtx)
}

export function usePreview(): PreviewTarget | null {
  return useContext(PreviewCtx)
}
