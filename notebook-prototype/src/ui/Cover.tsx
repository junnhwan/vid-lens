import { videoOf } from "../data/catalog"
import { STAGES } from "../domain/processing"
import type { SourceEntry } from "../domain/types"
import { Frame, NeutralCover } from "./Frame"

/**
 * Cover image for a notebook source. The picture only "develops" while the
 * frames are being looked at; before that only public metadata is known.
 */
export function SourceCover({ entry, className }: { entry: SourceEntry; className?: string }) {
  const v = videoOf(entry.videoId)
  const stage = STAGES.indexOf(entry.status)
  let reveal = 0
  if (entry.status === "ready") reveal = 1
  else if (entry.status === "frames") reveal = Math.min(1, entry.progress)
  else if (stage > STAGES.indexOf("frames")) reveal = 1
  const developing = entry.status === "frames"
  return (
    <div className={`cover ${className ?? ""}${developing ? " is-developing" : ""}`}>
      <NeutralCover className="cover__base" />
      {v && reveal > 0 && (
        <div
          className="cover__img"
          style={{
            opacity: 0.25 + reveal * 0.75,
            filter: reveal < 1 ? `blur(${(1 - reveal) * 6}px) grayscale(${1 - reveal}) contrast(${0.7 + reveal * 0.3})` : undefined,
          }}
        >
          <Frame spec={v.cover} style={v.style} seed={`${v.id}-cover`} />
        </div>
      )}
      {developing && <span className="cover__scan" style={{ top: `${Math.min(100, entry.progress * 100)}%` }} />}
    </div>
  )
}
