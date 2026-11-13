import { useSyncExternalStore } from "react"

export type Tab = "overview" | "map" | "ask" | "discover"

export type Route =
  | { name: "library" }
  | { name: "notebook"; id: string; tab: Tab; concept?: string }

const TABS: Tab[] = ["overview", "map", "ask", "discover"]

export function parseHash(hash: string): Route {
  const parts = hash.replace(/^#\/?/, "").split("/").filter(Boolean).map(decodeURIComponent)
  if (parts[0] === "n" && parts[1]) {
    const tab = TABS.includes(parts[2] as Tab) ? (parts[2] as Tab) : "overview"
    return { name: "notebook", id: parts[1], tab, concept: tab === "map" ? parts[3] : undefined }
  }
  return { name: "library" }
}

function subscribe(cb: () => void) {
  window.addEventListener("hashchange", cb)
  return () => window.removeEventListener("hashchange", cb)
}

export function useRoute(): Route {
  const hash = useSyncExternalStore(subscribe, () => window.location.hash)
  return parseHash(hash)
}

export const paths = {
  library: () => "#/",
  notebook: (id: string, tab: Tab = "overview", concept?: string) =>
    `#/n/${encodeURIComponent(id)}/${tab}${concept ? `/${encodeURIComponent(concept)}` : ""}`,
}

export function go(path: string) {
  if (window.location.hash !== path) window.location.hash = path
}
