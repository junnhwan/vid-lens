import "@fontsource-variable/geist"
import "@fontsource-variable/geist-mono"
import "@fontsource-variable/noto-serif-sc"
import "lxgw-wenkai-webfont/lxgwwenkai-regular.css"
import "./styles/base.css"
import "./styles/app.css"
import "./styles/panels.css"
import "./styles/views.css"
import "./styles/notes.css"
import { createRoot } from "react-dom/client"
import { App } from "./App"

createRoot(document.getElementById("root")!).render(<App />)
