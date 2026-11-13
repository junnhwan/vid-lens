import type { CSSProperties } from "react"
import type { Hue } from "../domain/types"

export interface HueSpec {
  base: string
  tint: string
  ink: string
  soft: string
}

export const HUES: Record<Hue, HueSpec> = {
  cobalt: { base: "#3461EE", tint: "#E9EEFE", ink: "#1D3DA6", soft: "#C8D5FB" },
  amber: { base: "#E08700", tint: "#FDF1DC", ink: "#8A5200", soft: "#F6D7A2" },
  jade: { base: "#13A06B", tint: "#DFF4EA", ink: "#0A6443", soft: "#ACE1C8" },
  rose: { base: "#D9407E", tint: "#FCE7EF", ink: "#972156", soft: "#F3BBD1" },
  violet: { base: "#7B59EE", tint: "#EFEAFE", ink: "#4B30AF", soft: "#D1C5FA" },
  teal: { base: "#0B93AD", tint: "#DEF2F6", ink: "#07637A", soft: "#A8DCE7" },
  olive: { base: "#6E9912", tint: "#EEF5DC", ink: "#476507", soft: "#CEE1A3" },
  plum: { base: "#A43E93", tint: "#F6E6F3", ink: "#702363", soft: "#E3BCDB" },
}

export const HUE_ORDER: Hue[] = ["cobalt", "amber", "jade", "rose", "violet", "teal", "olive", "plum"]

export function pickHue(used: Hue[], preferred?: Hue): Hue {
  if (preferred && !used.includes(preferred)) return preferred
  return HUE_ORDER.find((h) => !used.includes(h)) ?? HUE_ORDER[used.length % HUE_ORDER.length]
}

export function hueVars(h: Hue | undefined): CSSProperties {
  if (!h) {
    return {
      "--h": "#9A968C",
      "--h-tint": "#F0EEE8",
      "--h-ink": "#5F5B52",
      "--h-soft": "#DAD6CC",
    } as CSSProperties
  }
  const s = HUES[h]
  return { "--h": s.base, "--h-tint": s.tint, "--h-ink": s.ink, "--h-soft": s.soft } as CSSProperties
}
