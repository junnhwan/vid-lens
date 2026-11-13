export type Hue =
  | "cobalt"
  | "amber"
  | "jade"
  | "rose"
  | "violet"
  | "teal"
  | "olive"
  | "plum"

export type Stage = "基础" | "核心" | "组装" | "现代改进"
export type Approach = "直觉" | "代码" | "数值" | "推导" | "论文"
export type Relevance = "core" | "related" | "aside"
export type FrameStyle = "manim" | "code" | "whiteboard" | "slides" | "paper"

export interface Concept {
  id: string
  name: string
  short: string
  en: string
  stage: Stage
  /** General-knowledge gloss; never presented as coming from a video. */
  desc: string
  aliases: string[]
}

export interface Chapter {
  t: number
  title: string
}

export interface Line {
  t: number
  text: string
}

export type FrameSpec =
  | { k: "title"; text: string; sub?: string }
  | { k: "words"; words: string[]; hl?: number[]; links?: [number, number][]; caption?: string }
  | { k: "vectors"; arrows: { a: number; len: number; label?: string; hl?: boolean }[]; caption?: string }
  | { k: "grid"; labels: string[]; masked?: boolean; focus?: number; heads?: number; caption?: string }
  | { k: "code"; lines: string[]; hl?: number[]; file?: string; out?: string[] }
  | { k: "numbers"; rows: { label: string; vals: string[] }[]; op?: string; caption?: string; bam?: boolean }
  | { k: "waves"; marks?: number[]; caption?: string }
  | { k: "slide"; title: string; lines?: string[]; formula?: string }
  | { k: "blocks"; layers: string[]; hl?: number[]; caption?: string }
  | { k: "bars"; labels: string[]; vals: number[]; caption?: string }

export interface Segment {
  id: string
  videoId: string
  start: number
  end: number
  title: string
  gist: string
  concepts: string[]
  relevance: Relevance
  approach?: Approach
  depth: 1 | 2 | 3
  analogy?: string
  frame: FrameSpec
  lines: Line[]
}

/**
 * Public metadata (title, channel, description, chapters) is available before
 * a video is prepared. Everything under "parsed" only becomes visible once the
 * notebook entry for the video reaches the ready state.
 */
export interface Video {
  id: string
  youtubeId: string
  title: string
  titleZh: string
  channel: string
  short: string
  duration: number
  lang: "en" | "zh"
  published: string
  description: string
  chapters: Chapter[]
  preferredHue: Hue
  style: FrameStyle
  cover: FrameSpec
  angle: string
  angleDesc: string
  fitFor: string
  gist: string
  contribution: string
  segments: Segment[]
}

export type SourceStatus =
  | "queued"
  | "meta"
  | "transcript"
  | "frames"
  | "concepts"
  | "ready"
  | "failed"

export interface SourceEntry {
  videoId: string
  youtubeId: string
  hue: Hue
  status: SourceStatus
  /** 0..1 progress inside the current stage. */
  progress: number
  addedAt: number
  readyAt?: number
  failReason?: string
  fromRec?: string
  /** Demo pacing multiplier; lets the seeded video stay visibly in progress. */
  pace?: number
}

export type Mark = "seen" | "got" | "confused"

export type Inline =
  | { t: "text"; v: string }
  | { t: "b"; v: string }
  | { t: "cite"; seg: string; at: number }

export type AnswerBlock =
  | { kind: "p"; inl: Inline[] }
  | { kind: "list"; items: Inline[][] }
  | { kind: "compare"; conceptId: string; cols: string[]; rows: CompareRow[] }
  | { kind: "note"; inl: Inline[]; action?: "discover" | "scope"; videoId?: string }

export interface CompareRow {
  label: string
  cells: Record<string, Inline[]>
}

export interface Answer {
  steps: string[]
  blocks: AnswerBlock[]
  followups: string[]
  conceptIds: string[]
}

export type AskMode = "answer" | "compare"

export interface Turn {
  id: string
  question: string
  scope: string[]
  mode: AskMode
  answer: Answer
  createdAt: number
  fresh?: boolean
}

export interface Thread {
  id: string
  title: string
  turns: Turn[]
  createdAt: number
}

export type Block =
  | { id: string; kind: "h"; text: string }
  | { id: string; kind: "text"; inl: Inline[] }
  | {
      id: string
      kind: "ai"
      inl: Inline[]
      question?: string
      edited?: boolean
      original?: Inline[]
    }
  | {
      id: string
      kind: "clip"
      seg: string
      start: number
      end: number
      quote: string
      comment?: string
    }
  | { id: string; kind: "question"; text: string; resolved?: boolean }
  | {
      id: string
      kind: "compare"
      conceptId: string
      cols: string[]
      rows: CompareRow[]
    }

export interface Note {
  id: string
  title: string
  blocks: Block[]
  updatedAt: number
}

export type RecGroup = "补空缺" | "加深" | "接着看" | "换讲法"

export interface RecDef {
  id: string
  videoId: string
  group: RecGroup
  match: "高" | "中"
  reason: string
  basis: string[]
  expects: string[]
  chapterHits?: string[]
  questionHint?: string
}

export interface RouteStop {
  label: string
  conceptId: string
  seg: string
}

export interface Notebook {
  id: string
  title: string
  goal: string
  goalConcepts: string[]
  createdAt: number
  updatedAt: number
  sources: SourceEntry[]
  selected: string[]
  merged: string[]
  threads: Thread[]
  activeThread: string | null
  notes: Note[]
  activeNote: string
  dismissed: string[]
  marks: Record<string, Mark>
  /** Keyed by the stop's default segment id. */
  routeOverrides: Record<string, string>
  curated: boolean
}
