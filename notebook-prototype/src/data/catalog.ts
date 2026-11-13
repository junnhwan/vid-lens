import type { Segment, Video } from "../domain/types"
import { hungyiSelfAttention1 } from "./videos/hungyi-self-attention"
import { karpathyGPT } from "./videos/karpathy-gpt"
import {
  efficientNLPRoPE,
  hungyiSelfAttention2,
  threeB1BMLP,
  umarLLaMA,
  yannicAIAYN,
} from "./videos/recommended"
import { statquestTransformer } from "./videos/statquest-transformer"
import { threeB1BAttention } from "./videos/threeb1b-attention"
import { threeB1BGPT } from "./videos/threeb1b-gpt"

/**
 * Demo catalog. Real VidLens would fetch public metadata from YouTube and
 * produce segments by preparing each video; here both are bundled.
 */
export const VIDEOS: Video[] = [
  threeB1BAttention,
  karpathyGPT,
  statquestTransformer,
  hungyiSelfAttention1,
  threeB1BGPT,
  hungyiSelfAttention2,
  umarLLaMA,
  efficientNLPRoPE,
  threeB1BMLP,
  yannicAIAYN,
]

export const VIDEO_BY_ID: Record<string, Video> = Object.fromEntries(VIDEOS.map((v) => [v.id, v]))
export const VIDEO_BY_YT: Record<string, Video> = Object.fromEntries(VIDEOS.map((v) => [v.youtubeId, v]))

export const SEG_BY_ID: Record<string, Segment> = Object.fromEntries(
  VIDEOS.flatMap((v) => v.segments.map((s) => [s.id, s] as const)),
)

export function videoOf(id: string): Video | undefined {
  return VIDEO_BY_ID[id]
}

export function segOf(id: string): Segment | undefined {
  return SEG_BY_ID[id]
}

export function unknownVideoId(youtubeId: string): string {
  return `yt-${youtubeId}`
}

export const SAMPLE_LINKS = [
  "https://www.youtube.com/watch?v=Mn_9W1nCFLo",
  "https://youtu.be/o29P0Kpobz0",
  "https://www.youtube.com/watch?v=gmsMY5kc-zw&t=120s",
]
