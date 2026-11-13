export type LinkStatus = "ok" | "duplicate" | "exists" | "invalid"

export interface ParsedLink {
  raw: string
  youtubeId?: string
  start?: number
  status: LinkStatus
}

const ID = "([A-Za-z0-9_-]{11})"
const PATTERNS = [
  new RegExp(`(?:https?://)?(?:www\\.|m\\.|music\\.)?youtube\\.com/watch\\?[^\\s]*?v=${ID}[^\\s]*`, "g"),
  new RegExp(`(?:https?://)?youtu\\.be/${ID}[^\\s]*`, "g"),
  new RegExp(`(?:https?://)?(?:www\\.|m\\.)?youtube\\.com/(?:shorts|live|embed)/${ID}[^\\s]*`, "g"),
]

function startOf(url: string): number | undefined {
  const m = /[?&#](?:t|start)=(\d+h)?(\d+m)?(\d+)?s?/.exec(url)
  if (!m) return undefined
  const h = m[1] ? parseInt(m[1], 10) : 0
  const min = m[2] ? parseInt(m[2], 10) : 0
  const s = m[3] ? parseInt(m[3], 10) : 0
  const total = h * 3600 + min * 60 + s
  return total > 0 ? total : undefined
}

/**
 * Extracts YouTube links from arbitrary pasted text. Lines that look like URLs
 * but are not YouTube videos are reported as invalid so the user can fix them.
 */
export function parseLinks(text: string, existing: string[] = []): ParsedLink[] {
  const found: { index: number; raw: string; id: string }[] = []
  for (const re of PATTERNS) {
    re.lastIndex = 0
    for (const m of text.matchAll(re)) {
      found.push({ index: m.index ?? 0, raw: m[0], id: m[1] })
    }
  }
  found.sort((a, b) => a.index - b.index)

  const out: ParsedLink[] = []
  const seen = new Set<string>()
  for (const f of found) {
    let status: LinkStatus = "ok"
    if (existing.includes(f.id)) status = "exists"
    else if (seen.has(f.id)) status = "duplicate"
    seen.add(f.id)
    out.push({ raw: f.raw, youtubeId: f.id, start: startOf(f.raw), status })
  }

  const covered = found.map((f) => f.raw)
  for (const line of text.split(/\s+/)) {
    const l = line.trim()
    if (!l) continue
    const looksLikeUrl = /^(https?:\/\/|www\.)|\.(com|be|cn|net|org)\//i.test(l)
    if (looksLikeUrl && !covered.some((c) => c.includes(l) || l.includes(c))) {
      out.push({ raw: l, status: "invalid" })
    }
  }
  return out
}

export function watchUrl(youtubeId: string, at?: number): string {
  const t = at && at > 0 ? `&t=${Math.floor(at)}s` : ""
  return `https://www.youtube.com/watch?v=${youtubeId}${t}`
}
