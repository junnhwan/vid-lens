import { memo, type ReactNode } from "react"
import type { FrameSpec, FrameStyle } from "../domain/types"

interface Theme {
  bg: string
  fg: string
  mute: string
  grid: string
  a1: string
  a2: string
  a3: string
  a4: string
  font: string
}

const THEMES: Record<FrameStyle, Theme> = {
  manim: {
    bg: "#0E1424",
    fg: "#E9EDF6",
    mute: "#71809F",
    grid: "#1B2440",
    a1: "#58C4DD",
    a2: "#FFD866",
    a3: "#FC6255",
    a4: "#83C167",
    font: '"Noto Serif SC Variable", Georgia, serif',
  },
  code: {
    bg: "#1C1D20",
    fg: "#D4D4D0",
    mute: "#6A6D75",
    grid: "#2A2C31",
    a1: "#DCDCAA",
    a2: "#C586C0",
    a3: "#CE9178",
    a4: "#4FC1FF",
    font: '"Geist Mono Variable", Consolas, monospace',
  },
  whiteboard: {
    bg: "#FFFFFF",
    fg: "#1A1A1A",
    mute: "#8A8A8A",
    grid: "#EEEEEE",
    a1: "#2F7DF6",
    a2: "#F2B705",
    a3: "#E4572E",
    a4: "#2BA84A",
    font: '"LXGW WenKai", "Kaiti SC", KaiTi, serif',
  },
  slides: {
    bg: "#FFFFFF",
    fg: "#1E2633",
    mute: "#8792A2",
    grid: "#E8ECF2",
    a1: "#1F4E99",
    a2: "#C0392B",
    a3: "#2E8B57",
    a4: "#B7791F",
    font: '"Geist Variable", "Microsoft YaHei", "PingFang SC", sans-serif',
  },
  paper: {
    bg: "#F7F3E8",
    fg: "#25221C",
    mute: "#8D8676",
    grid: "#E7E0CF",
    a1: "#B4232A",
    a2: "#1D4E89",
    a3: "#2F7D4F",
    a4: "#9C6B00",
    font: '"Noto Serif SC Variable", Georgia, serif',
  },
}

const W = 320
const H = 180

function hash(s: string): number {
  let h = 2166136261
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i)
    h = Math.imul(h, 16777619)
  }
  return h >>> 0
}

function rand(seed: string, i: number, j: number): number {
  const x = Math.sin(hash(seed) * 0.0001 + i * 12.9898 + j * 78.233) * 43758.5453
  return x - Math.floor(x)
}

function textWidth(s: string, size: number): number {
  let w = 0
  for (const ch of s) w += /[\u2E80-\uFFFF]/.test(ch) ? size : size * 0.56
  return w
}

function Caption({ t, text, y = H - 12 }: { t: Theme; text?: string; y?: number }) {
  if (!text) return null
  return (
    <text className="fr-cap" x={W / 2} y={y} textAnchor="middle" fontSize={10.5} fill={t.mute}>
      {text}
    </text>
  )
}

function TitleFrame({ spec, t, style }: { spec: Extract<FrameSpec, { k: "title" }>; t: Theme; style: FrameStyle }) {
  const size = Math.min(30, 270 / Math.max(4, textWidth(spec.text, 1)))
  return (
    <g>
      {style === "manim" && (
        <circle cx={W / 2} cy={H / 2 - 6} r={58} fill="none" stroke={t.grid} strokeWidth={1.5} />
      )}
      <text
        x={W / 2}
        y={H / 2 + size * 0.2}
        textAnchor="middle"
        fontSize={size}
        fontWeight={style === "whiteboard" ? 700 : 600}
        fill={t.fg}
      >
        {spec.text}
      </text>
      {style === "whiteboard" && (
        <path
          d={`M ${W / 2 - 90} ${H / 2 + 18} q 45 -6 90 0 t 90 -2`}
          fill="none"
          stroke={t.a2}
          strokeWidth={5}
          strokeLinecap="round"
          opacity={0.75}
        />
      )}
      {spec.sub && (
        <text x={W / 2} y={H / 2 + 40} textAnchor="middle" fontSize={12} fill={style === "whiteboard" ? t.a1 : t.mute}>
          {spec.sub}
        </text>
      )}
    </g>
  )
}

function WordsFrame({ spec, t }: { spec: Extract<FrameSpec, { k: "words" }>; t: Theme }) {
  let size = 15
  const gap = 9
  const total = () => spec.words.reduce((a, w) => a + textWidth(w, size), 0) + gap * (spec.words.length - 1)
  while (total() > 290 && size > 9) size -= 0.5
  let x = (W - total()) / 2
  const y = 112
  const pos = spec.words.map((w) => {
    const width = textWidth(w, size)
    const p = { x, cx: x + width / 2, width }
    x += width + gap
    return p
  })
  return (
    <g>
      {(spec.links ?? []).map(([a, b], i) => {
        const pa = pos[a]
        const pb = pos[b]
        if (!pa || !pb) return null
        const h = 26 + Math.abs(b - a) * 9
        const d = `M ${pa.cx} ${y - size - 2} Q ${(pa.cx + pb.cx) / 2} ${y - size - 2 - h} ${pb.cx} ${y - size - 4}`
        return (
          <g key={i}>
            <path d={d} fill="none" stroke={t.a1} strokeWidth={1.8} opacity={0.9} />
            <circle cx={pb.cx} cy={y - size - 4} r={2.6} fill={t.a1} />
          </g>
        )
      })}
      {spec.words.map((w, i) => {
        const hl = spec.hl?.includes(i)
        return (
          <g key={i}>
            <text x={pos[i].x} y={y} fontSize={size} fill={hl ? t.a2 : t.fg} fontWeight={hl ? 700 : 400}>
              {w}
            </text>
            {hl && (
              <line
                x1={pos[i].x}
                x2={pos[i].x + pos[i].width}
                y1={y + 6}
                y2={y + 6}
                stroke={t.a2}
                strokeWidth={2}
                strokeLinecap="round"
              />
            )}
          </g>
        )
      })}
      <Caption t={t} text={spec.caption} y={H - 18} />
    </g>
  )
}

function VectorsFrame({ spec, t, style }: { spec: Extract<FrameSpec, { k: "vectors" }>; t: Theme; style: FrameStyle }) {
  const ox = W / 2 - 10
  const oy = 112
  const R = 84
  const colors = [t.a1, t.a4, t.a3, t.a2]
  return (
    <g>
      {style === "manim" &&
        Array.from({ length: 9 }).map((_, i) => (
          <line key={`v${i}`} x1={ox - 160 + i * 40} x2={ox - 160 + i * 40} y1={0} y2={H} stroke={t.grid} strokeWidth={1} />
        ))}
      {style === "manim" &&
        Array.from({ length: 5 }).map((_, i) => (
          <line key={`h${i}`} x1={0} x2={W} y1={oy - 80 + i * 40} y2={oy - 80 + i * 40} stroke={t.grid} strokeWidth={1} />
        ))}
      <line x1={ox - 120} x2={ox + 130} y1={oy} y2={oy} stroke={t.mute} strokeWidth={1} opacity={0.6} />
      <line x1={ox} x2={ox} y1={oy + 40} y2={14} stroke={t.mute} strokeWidth={1} opacity={0.6} />
      {spec.arrows.map((a, i) => {
        const rad = (a.a * Math.PI) / 180
        const x2 = ox + Math.cos(rad) * R * a.len
        const y2 = oy - Math.sin(rad) * R * a.len
        const c = a.hl ? t.a2 : colors[i % colors.length]
        const head = 7
        const hx1 = x2 - head * Math.cos(rad - 0.45)
        const hy1 = y2 + head * Math.sin(rad - 0.45)
        const hx2 = x2 - head * Math.cos(rad + 0.45)
        const hy2 = y2 + head * Math.sin(rad + 0.45)
        const lx = x2 + Math.cos(rad) * 8
        const ly = y2 - Math.sin(rad) * 8
        const anchor = Math.cos(rad) > 0.3 ? "start" : Math.cos(rad) < -0.3 ? "end" : "middle"
        return (
          <g key={i}>
            <line x1={ox} y1={oy} x2={x2} y2={y2} stroke={c} strokeWidth={a.hl ? 3 : 2.2} strokeLinecap="round" />
            <polygon points={`${x2},${y2} ${hx1},${hy1} ${hx2},${hy2}`} fill={c} />
            {a.label && (
              <text x={lx} y={ly + 4} fontSize={11.5} fill={c} textAnchor={anchor} fontWeight={a.hl ? 700 : 500}>
                {a.label}
              </text>
            )}
          </g>
        )
      })}
      <circle cx={ox} cy={oy} r={2.5} fill={t.fg} />
      <Caption t={t} text={spec.caption} y={H - 10} />
    </g>
  )
}

function oneGrid(
  t: Theme,
  seed: string,
  n: number,
  x0: number,
  y0: number,
  cell: number,
  masked: boolean,
  focus?: number,
) {
  const cells: ReactNode[] = []
  for (let i = 0; i < n; i++) {
    for (let j = 0; j < n; j++) {
      const isMasked = masked && j > i
      let v = Math.pow(rand(seed, i, j), 2.2) * 0.75 + (i === j ? 0.22 : 0)
      if (focus !== undefined && i === focus && j < focus) v = Math.max(v, 0.35 + rand(seed, j, i) * 0.6)
      cells.push(
        <rect
          key={`${i}-${j}`}
          x={x0 + j * cell + 0.6}
          y={y0 + i * cell + 0.6}
          width={cell - 1.2}
          height={cell - 1.2}
          rx={Math.min(2, cell / 6)}
          fill={isMasked ? t.grid : focus !== undefined && i === focus ? t.a2 : t.a1}
          fillOpacity={isMasked ? 0.9 : Math.min(1, 0.08 + v)}
        />,
      )
    }
  }
  return cells
}

function GridFrame({ spec, t, seed }: { spec: Extract<FrameSpec, { k: "grid" }>; t: Theme; seed: string }) {
  const n = spec.labels.length
  if (spec.heads && spec.heads > 1) {
    const cell = 7
    const size = cell * n
    const gap = 14
    const total = spec.heads * size + (spec.heads - 1) * gap
    const x0 = (W - total) / 2
    return (
      <g>
        {Array.from({ length: spec.heads }).map((_, h) => (
          <g key={h}>
            {oneGrid(t, `${seed}-${h}`, n, x0 + h * (size + gap), 48, cell, false)}
            <text x={x0 + h * (size + gap) + size / 2} y={48 + size + 14} fontSize={9.5} textAnchor="middle" fill={t.mute}>
              head {h + 1}
            </text>
          </g>
        ))}
        <Caption t={t} text={spec.caption} y={H - 14} />
      </g>
    )
  }
  const cell = Math.floor(Math.min(15, 118 / n))
  const size = cell * n
  const labelW = n > 9 ? 16 : 54
  const x0 = (W - size - labelW) / 2 + labelW
  const y0 = (H - size) / 2 + 6
  return (
    <g>
      {spec.labels.map((l, i) => (
        <text key={`r${i}`} x={x0 - 6} y={y0 + i * cell + cell * 0.72} fontSize={Math.min(9.5, cell * 0.8)} textAnchor="end" fill={spec.focus === i ? t.a2 : t.mute}>
          {l}
        </text>
      ))}
      {oneGrid(t, seed, n, x0, y0, cell, Boolean(spec.masked), spec.focus)}
      {spec.masked && (
        <text x={x0 + size - 4} y={y0 + 12} fontSize={10} textAnchor="end" fill={t.mute}>
          −∞
        </text>
      )}
      <Caption t={t} text={spec.caption} y={y0 - 8 > 14 ? y0 - 8 : H - 6} />
    </g>
  )
}

const KEYWORDS = new Set(["def", "class", "for", "in", "return", "import", "from", "lambda", "self", "super", "True", "False", "None"])

function codeTokens(line: string, t: Theme): ReactNode[] {
  const out: ReactNode[] = []
  const re = /(#.*$)|('[^']*'|"[^"]*")|(\b\d+(?:\.\d+)?\b)|([A-Za-z_][A-Za-z0-9_]*)(\s*\()?|(\s+)|(.)/g
  let m: RegExpExecArray | null
  let k = 0
  while ((m = re.exec(line))) {
    if (m[1]) out.push(<tspan key={k++} fill={t.mute}>{m[1]}</tspan>)
    else if (m[2]) out.push(<tspan key={k++} fill={t.a3}>{m[2]}</tspan>)
    else if (m[3]) out.push(<tspan key={k++} fill="#B5CEA8">{m[3]}</tspan>)
    else if (m[4]) {
      const fill = KEYWORDS.has(m[4]) ? t.a2 : m[5] ? t.a1 : t.fg
      out.push(<tspan key={k++} fill={fill}>{m[4]}</tspan>)
      if (m[5]) out.push(<tspan key={k++} fill={t.fg}>{m[5]}</tspan>)
    } else if (m[6]) out.push(<tspan key={k++}>{m[6].replace(/ /g, "\u00a0")}</tspan>)
    else if (m[7]) out.push(<tspan key={k++} fill={t.fg}>{m[7]}</tspan>)
  }
  return out
}

function CodeFrame({ spec, t }: { spec: Extract<FrameSpec, { k: "code" }>; t: Theme }) {
  const lh = 13.5
  const rows = spec.lines.length + (spec.out ? spec.out.length + 1 : 0)
  const size = rows > 9 ? 8.4 : 9.4
  const top = 34
  return (
    <g>
      <rect x={0} y={0} width={W} height={22} fill="#26282C" />
      <circle cx={12} cy={11} r={3.5} fill="#FF5F57" />
      <circle cx={24} cy={11} r={3.5} fill="#FEBC2E" />
      <circle cx={36} cy={11} r={3.5} fill="#28C840" />
      <rect x={52} y={4} width={textWidth(spec.file ?? "main.py", 9.5) + 18} height={18} rx={3} fill={t.bg} />
      <text x={61} y={16.5} fontSize={9.5} fill={t.fg}>
        {spec.file ?? "main.py"}
      </text>
      <rect x={0} y={22} width={26} height={H - 22} fill="#202125" />
      {spec.lines.map((line, i) => {
        const y = top + i * lh
        const hl = spec.hl?.includes(i)
        return (
          <g key={i}>
            {hl && <rect x={26} y={y - 9.5} width={W - 26} height={lh} fill="#FFD866" fillOpacity={0.1} />}
            {hl && <rect x={26} y={y - 9.5} width={2} height={lh} fill="#FFD866" />}
            <text x={18} y={y} fontSize={8} textAnchor="end" fill={t.mute}>
              {i + 1}
            </text>
            <text x={34} y={y} fontSize={size} xmlSpace="preserve">
              {codeTokens(line, t)}
            </text>
          </g>
        )
      })}
      {spec.out && (
        <g>
          <line x1={26} x2={W} y1={top + spec.lines.length * lh - 4} y2={top + spec.lines.length * lh - 4} stroke={t.grid} />
          {spec.out.map((o, i) => (
            <text key={i} x={34} y={top + (spec.lines.length + i + 0.7) * lh} fontSize={size} fill={t.a4}>
              {"› "}
              {o}
            </text>
          ))}
        </g>
      )}
    </g>
  )
}

function NumbersFrame({ spec, t }: { spec: Extract<FrameSpec, { k: "numbers" }>; t: Theme }) {
  const rowH = 38
  const y0 = 62
  const boxW = 50
  return (
    <g>
      {spec.op && (
        <text x={W / 2} y={34} textAnchor="middle" fontSize={15} fill={t.a3} fontWeight={700}>
          {spec.op}
        </text>
      )}
      {spec.rows.map((r, i) => {
        const y = y0 + i * rowH
        const startX = W - 40 - r.vals.length * (boxW + 8)
        return (
          <g key={i}>
            <text x={30} y={y + 17} fontSize={14} fill={t.fg} fontWeight={700}>
              {r.label}
            </text>
            <path d={`M ${30 + textWidth(r.label, 14) + 8} ${y + 12} L ${startX - 8} ${y + 12}`} stroke={t.mute} strokeWidth={1.4} strokeDasharray="3 4" />
            {r.vals.map((v, j) => (
              <g key={j}>
                <rect x={startX + j * (boxW + 8)} y={y} width={boxW} height={24} rx={6} fill={j % 2 ? t.a4 : t.a1} fillOpacity={0.14} stroke={t.fg} strokeWidth={1.4} />
                <text x={startX + j * (boxW + 8) + boxW / 2} y={y + 16.5} textAnchor="middle" fontSize={13} fill={t.fg}>
                  {v}
                </text>
              </g>
            ))}
          </g>
        )
      })}
      {spec.bam && (
        <g transform={`translate(${W - 46} 36) rotate(-12)`}>
          <polygon
            points={Array.from({ length: 16 })
              .map((_, i) => {
                const r = i % 2 ? 13 : 24
                const a = (i / 16) * Math.PI * 2
                return `${Math.cos(a) * r},${Math.sin(a) * r}`
              })
              .join(" ")}
            fill={t.a2}
          />
          <text textAnchor="middle" y={4.5} fontSize={11} fontWeight={800} fill={t.fg}>
            BAM!
          </text>
        </g>
      )}
      <Caption t={t} text={spec.caption} />
    </g>
  )
}

function WavesFrame({ spec, t }: { spec: Extract<FrameSpec, { k: "waves" }>; t: Theme }) {
  const rows = [
    { f: 0.11, c: t.a1, fn: Math.sin },
    { f: 0.06, c: t.a3, fn: Math.cos },
    { f: 0.033, c: t.a4, fn: Math.sin },
    { f: 0.018, c: t.a2, fn: Math.cos },
  ]
  const x0 = 24
  const x1 = W - 20
  const marks = spec.marks ?? []
  return (
    <g>
      {rows.map((r, i) => {
        const base = 36 + i * 32
        let d = ""
        for (let x = x0; x <= x1; x += 3) d += `${x === x0 ? "M" : "L"} ${x} ${base - 10 * r.fn((x - x0) * r.f)} `
        return (
          <g key={i}>
            <line x1={x0} x2={x1} y1={base} y2={base} stroke={t.grid} />
            <path d={d} fill="none" stroke={r.c} strokeWidth={2} strokeLinecap="round" />
            {marks.map((m) => {
              const x = x0 + m * 46
              return <circle key={m} cx={x} cy={base - 10 * r.fn((x - x0) * r.f)} r={3.2} fill={t.fg} />
            })}
          </g>
        )
      })}
      {marks.map((m) => (
        <g key={`m${m}`}>
          <line x1={x0 + m * 46} x2={x0 + m * 46} y1={18} y2={H - 26} stroke={t.fg} strokeDasharray="2 3" opacity={0.45} />
          <text x={x0 + m * 46} y={H - 16} fontSize={9.5} textAnchor="middle" fill={t.mute}>
            位置 {m}
          </text>
        </g>
      ))}
      <Caption t={t} text={spec.caption} y={13} />
    </g>
  )
}

function SlideFrame({ spec, t, style }: { spec: Extract<FrameSpec, { k: "slide" }>; t: Theme; style: FrameStyle }) {
  const lines = spec.lines ?? []
  return (
    <g>
      {style === "slides" && <rect x={0} y={0} width={W} height={6} fill={t.a1} />}
      <text x={22} y={36} fontSize={16} fontWeight={700} fill={t.a1}>
        {spec.title}
      </text>
      <line x1={22} x2={W - 22} y1={46} y2={46} stroke={t.grid} strokeWidth={1.5} />
      {lines.map((l, i) => (
        <text key={i} x={26} y={70 + i * 19} fontSize={11.5} fill={t.fg}>
          {l}
        </text>
      ))}
      {spec.formula && (
        <g>
          <rect
            x={24}
            y={lines.length ? 70 + lines.length * 19 - 4 : 72}
            width={W - 48}
            height={38}
            rx={6}
            fill={t.a2}
            fillOpacity={0.07}
            stroke={t.a2}
            strokeOpacity={0.35}
          />
          <text
            x={W / 2}
            y={(lines.length ? 70 + lines.length * 19 - 4 : 72) + 24}
            textAnchor="middle"
            fontSize={Math.min(15, 560 / Math.max(10, spec.formula.length))}
            fontStyle="italic"
            fontFamily='"Noto Serif SC Variable", Georgia, serif'
            fill={t.a2}
          >
            {spec.formula}
          </text>
        </g>
      )}
    </g>
  )
}

function BlocksFrame({ spec, t }: { spec: Extract<FrameSpec, { k: "blocks" }>; t: Theme }) {
  const n = spec.layers.length
  const gap = 7
  const avail = spec.caption ? 128 : 146
  const h = Math.min(26, (avail - gap * (n - 1)) / n)
  const total = n * h + (n - 1) * gap
  const y0 = (spec.caption ? 82 : 90) - total / 2 + 4
  const w = 196
  return (
    <g>
      {spec.layers.map((l, i) => {
        const hl = spec.hl?.includes(i)
        const y = y0 + i * (h + gap)
        return (
          <g key={i}>
            <rect
              x={(W - w) / 2}
              y={y}
              width={w}
              height={h}
              rx={6}
              fill={hl ? t.a1 : t.fg}
              fillOpacity={hl ? 0.2 : 0.05}
              stroke={hl ? t.a1 : t.mute}
              strokeWidth={hl ? 1.6 : 1}
            />
            <text x={W / 2} y={y + h / 2 + 4} textAnchor="middle" fontSize={Math.min(11.5, h * 0.5)} fill={t.fg} fontWeight={hl ? 700 : 500}>
              {l}
            </text>
          </g>
        )
      })}
      <Caption t={t} text={spec.caption} />
    </g>
  )
}

function BarsFrame({ spec, t }: { spec: Extract<FrameSpec, { k: "bars" }>; t: Theme }) {
  const n = spec.labels.length
  const max = Math.max(...spec.vals)
  const rowH = Math.min(26, 120 / n)
  const y0 = (H - rowH * n) / 2 - (spec.caption ? 4 : 0)
  return (
    <g>
      {spec.labels.map((l, i) => {
        const v = spec.vals[i]
        const w = (v / max) * 170
        const top = v === max
        return (
          <g key={i}>
            <text x={84} y={y0 + i * rowH + rowH * 0.66} textAnchor="end" fontSize={11} fill={t.fg}>
              {l}
            </text>
            <rect x={94} y={y0 + i * rowH + 3} width={Math.max(2, w)} height={rowH - 6} rx={3} fill={top ? t.a2 : t.a1} fillOpacity={top ? 0.95 : 0.75} />
            <text x={100 + w} y={y0 + i * rowH + rowH * 0.66} fontSize={10} fill={t.mute}>
              {v < 1 ? `${Math.round(v * 100)}%` : `${v}M`}
            </text>
          </g>
        )
      })}
      <Caption t={t} text={spec.caption} />
    </g>
  )
}

interface FrameProps {
  spec: FrameSpec
  style: FrameStyle
  seed?: string
  className?: string
  title?: string
}

export const Frame = memo(function Frame({ spec, style, seed = "x", className, title }: FrameProps) {
  const t = THEMES[style]
  let body: ReactNode
  switch (spec.k) {
    case "title":
      body = <TitleFrame spec={spec} t={t} style={style} />
      break
    case "words":
      body = <WordsFrame spec={spec} t={t} />
      break
    case "vectors":
      body = <VectorsFrame spec={spec} t={t} style={style} />
      break
    case "grid":
      body = <GridFrame spec={spec} t={t} seed={seed} />
      break
    case "code":
      body = <CodeFrame spec={spec} t={t} />
      break
    case "numbers":
      body = <NumbersFrame spec={spec} t={t} />
      break
    case "waves":
      body = <WavesFrame spec={spec} t={t} />
      break
    case "slide":
      body = <SlideFrame spec={spec} t={t} style={style} />
      break
    case "blocks":
      body = <BlocksFrame spec={spec} t={t} />
      break
    case "bars":
      body = <BarsFrame spec={spec} t={t} />
      break
  }
  return (
    <svg
      className={className}
      viewBox={`0 0 ${W} ${H}`}
      preserveAspectRatio="xMidYMid slice"
      role="img"
      aria-label={title ?? "示意画面"}
      style={{ fontFamily: t.font, background: t.bg, display: "block" }}
    >
      <rect width={W} height={H} fill={t.bg} />
      {body}
    </svg>
  )
})

/** Cover for a video that has not been prepared: only public metadata is known. */
export function NeutralCover({ title, className }: { title?: string; className?: string }) {
  return (
    <svg className={className} viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="xMidYMid slice" aria-hidden style={{ display: "block" }}>
      <defs>
        <pattern id="nc-hatch" width="10" height="10" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
          <line x1="0" y1="0" x2="0" y2="10" stroke="#E2DED4" strokeWidth="4" />
        </pattern>
      </defs>
      <rect width={W} height={H} fill="#EFECE5" />
      <rect width={W} height={H} fill="url(#nc-hatch)" opacity={0.6} />
      <circle cx={W / 2} cy={H / 2 - 8} r={26} fill="#FFFFFF" stroke="#CFC9BC" strokeWidth={2} />
      <path d={`M ${W / 2 - 7} ${H / 2 - 20} L ${W / 2 + 12} ${H / 2 - 8} L ${W / 2 - 7} ${H / 2 + 4} Z`} fill="#B3AC9D" />
      {title && (
        <text x={W / 2} y={H / 2 + 44} textAnchor="middle" fontSize={12} fill="#8C867A" fontFamily='"Geist Variable", sans-serif'>
          {title.length > 34 ? `${title.slice(0, 33)}…` : title}
        </text>
      )}
    </svg>
  )
}
