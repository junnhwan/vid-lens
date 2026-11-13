import { ArrowUpRight } from "lucide-react"

/** This application is an interactive demonstration, not the live video service. */
export function PreviewStatus() {
  return (
    <div
      className="preview-status"
      role="note"
      aria-label="交互预览：演示数据，笔记仅保存在当前浏览器"
      title="视频、字幕、处理进度、AI 回答和推荐均为预置演示。粘贴链接不会启动真实解析；笔记仅保存在当前浏览器。"
    >
      <span className="preview-status__mode">交互预览 · 演示数据</span>
      <span className="preview-status__storage">仅本地保存</span>
      <a href="/">
        正式版 <ArrowUpRight size={12} aria-hidden="true" />
      </a>
    </div>
  )
}
