import { createContext, useCallback, useContext, type ReactNode } from "react"
import type { Block, Notebook } from "../domain/types"
import { usePlayerApi } from "./player"
import { useStore } from "./store"
import { useUI } from "./ui"

const NbCtx = createContext<Notebook | null>(null)

export function NotebookProvider({ nb, children }: { nb: Notebook; children: ReactNode }) {
  return <NbCtx.Provider value={nb}>{children}</NbCtx.Provider>
}

export function useNb(): Notebook | null {
  return useContext(NbCtx)
}

export function useNbStrict(): Notebook {
  const nb = useContext(NbCtx)
  if (!nb) throw new Error("NotebookProvider missing")
  return nb
}

/** Jump to a moment of a video inside the current notebook. */
export function useJump() {
  const nb = useNb()
  const player = usePlayerApi()
  return useCallback(
    (videoId: string, t: number) => {
      if (!nb) return
      player.open(nb.id, videoId, t)
    },
    [nb, player],
  )
}

/** Append blocks to the active note, with undo and a flash on the new block. */
export function useAddToNotes() {
  const nb = useNb()
  const { dispatch } = useStore()
  const ui = useUI()
  return useCallback(
    (blocks: Block[], label = "已存入笔记", index?: number) => {
      if (!nb || !blocks.length) return
      const note = nb.notes.find((n) => n.id === nb.activeNote) ?? nb.notes[0]
      if (!note) return
      dispatch({
        type: "insertBlocks",
        nbId: nb.id,
        noteId: note.id,
        index: index ?? note.blocks.length,
        blocks,
      })
      ui.setFlashBlock(blocks[0].id)
      ui.toast(`${label} · 「${note.title}」`, {
        action: {
          label: "撤销",
          run: () => blocks.forEach((b) => dispatch({ type: "removeBlock", nbId: nb.id, noteId: note.id, blockId: b.id })),
        },
      })
    },
    [nb, dispatch, ui],
  )
}
