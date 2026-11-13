import { CircleCheck, CircleDashed, CircleSlash, Copy, Link2Off } from "lucide-react"
import { VIDEO_BY_YT } from "../data/catalog"
import { fmtDur } from "../domain/time"
import type { ParsedLink } from "../domain/youtube"

export function LinkList({ parsed }: { parsed: ParsedLink[] }) {
  if (!parsed.length) return null
  return (
    <ul className="links">
      {parsed.map((p, i) => {
        const v = p.youtubeId ? VIDEO_BY_YT[p.youtubeId] : undefined
        if (p.status === "invalid")
          return (
            <li key={i} className="links__row is-bad">
              <Link2Off size={14} />
              <span className="links__main mono">{p.raw.length > 46 ? `${p.raw.slice(0, 45)}…` : p.raw}</span>
              <span className="links__note">不是 YouTube 视频链接</span>
            </li>
          )
        if (p.status === "duplicate")
          return (
            <li key={i} className="links__row is-dim">
              <Copy size={14} />
              <span className="links__main mono">{p.youtubeId}</span>
              <span className="links__note">重复，已忽略</span>
            </li>
          )
        if (p.status === "exists")
          return (
            <li key={i} className="links__row is-dim">
              <CircleSlash size={14} />
              <span className="links__main">{v?.titleZh ?? p.youtubeId}</span>
              <span className="links__note">已在笔记本里</span>
            </li>
          )
        return (
          <li key={i} className="links__row is-ok">
            {v ? <CircleCheck size={14} /> : <CircleDashed size={14} />}
            <span className="links__main">
              {v ? (
                <>
                  {v.title}
                  <span className="links__meta">
                    {v.channel} · {fmtDur(v.duration)}
                  </span>
                </>
              ) : (
                <span className="mono">YouTube · {p.youtubeId}</span>
              )}
            </span>
            <span className="links__note">{v ? "公开信息" : "演示数据未收录"}</span>
          </li>
        )
      })}
    </ul>
  )
}
