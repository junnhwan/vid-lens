import { useEffect, useRef } from "react"
import { videoOf } from "./data/catalog"
import { overviewOf } from "./domain/selectors"
import { PlayerProvider } from "./state/player"
import { go, paths, useRoute } from "./state/router"
import { StoreProvider, useStore } from "./state/store"
import { UIProvider, useUI } from "./state/ui"
import { Toasts } from "./ui/overlays"
import { Library } from "./views/Library"
import { Workspace } from "./views/Workspace"

/** Announces sources that finished (or failed) preparing, in any notebook. */
function ReadyWatcher() {
  const { state, dispatch } = useStore()
  const ui = useUI()
  const prev = useRef<Map<string, string> | null>(null)
  useEffect(() => {
    const now = new Map<string, string>()
    for (const nb of state.notebooks) for (const s of nb.sources) now.set(`${nb.id}/${s.videoId}`, s.status)
    const before = prev.current
    prev.current = now
    if (!before) return
    for (const nb of state.notebooks)
      for (const s of nb.sources) {
        const was = before.get(`${nb.id}/${s.videoId}`)
        if (!was || was === s.status) continue
        const v = videoOf(s.videoId)
        if (s.status === "ready") {
          const pending = overviewOf(nb).pending.some((p) => p.id === s.videoId)
          ui.toast(`「${v?.short ?? "新视频"}」准备好了，已自动加入提问范围`, {
            tone: "ready",
            action: pending
              ? {
                  label: "合并进总览",
                  run: () => {
                    dispatch({ type: "merge", nbId: nb.id, videoIds: [s.videoId] })
                    go(paths.notebook(nb.id, "overview"))
                  },
                }
              : { label: "去知识谱看看", run: () => go(paths.notebook(nb.id, "map")) },
          })
        } else if (s.status === "failed") {
          ui.toast(`有一条视频无法准备：${s.failReason ?? "未知原因"}`, { tone: "warn" })
        }
      }
  }, [state.notebooks, ui, dispatch])
  return null
}

function Root() {
  const route = useRoute()
  return (
    <>
      {route.name === "library" ? <Library /> : <Workspace id={route.id} tab={route.tab} concept={route.concept} />}
      <Toasts />
      <ReadyWatcher />
    </>
  )
}

export function App() {
  return (
    <StoreProvider>
      <UIProvider>
        <PlayerProvider>
          <Root />
        </PlayerProvider>
      </UIProvider>
    </StoreProvider>
  )
}
