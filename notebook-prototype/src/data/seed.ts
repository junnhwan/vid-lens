import { ask } from "../domain/engine"
import { parseMarkup } from "../domain/markup"
import type { Notebook, SourceEntry, Thread } from "../domain/types"
import { VIDEO_BY_ID } from "./catalog"
import { MAIN_GOAL, MAIN_GOAL_CONCEPTS, MAIN_NOTEBOOK_ID } from "./curated"
import { tsec } from "./build"

export interface AppData {
  version: number
  notebooks: Notebook[]
  speed: number
}

export const DATA_VERSION = 3

const MIN = 60_000
const HOUR = 60 * MIN
const DAY = 24 * HOUR

function ready(videoId: string, hue: SourceEntry["hue"], addedAt: number): SourceEntry {
  return {
    videoId,
    youtubeId: VIDEO_BY_ID[videoId].youtubeId,
    hue,
    status: "ready",
    progress: 1,
    addedAt,
    readyAt: addedAt + 2 * MIN,
  }
}

export function createSeed(now = Date.now()): AppData {
  const base = ["v-3b1b-attn", "v-karpathy-gpt", "v-statquest", "v-hungyi-sa1"]
  const nb: Notebook = {
    id: MAIN_NOTEBOOK_ID,
    title: "弄懂 Transformer 注意力机制",
    goal: MAIN_GOAL,
    goalConcepts: MAIN_GOAL_CONCEPTS,
    createdAt: now - 6 * DAY,
    updatedAt: now - 2 * HOUR,
    sources: [
      ready("v-3b1b-attn", "cobalt", now - 6 * DAY),
      ready("v-karpathy-gpt", "amber", now - 6 * DAY + 3 * MIN),
      ready("v-statquest", "jade", now - 5 * DAY),
      ready("v-hungyi-sa1", "rose", now - 2 * DAY),
      {
        videoId: "v-3b1b-gpt",
        youtubeId: VIDEO_BY_ID["v-3b1b-gpt"].youtubeId,
        hue: "violet",
        status: "transcript",
        progress: 0.2,
        addedAt: now - 1 * MIN,
        pace: 0.55,
      },
    ],
    selected: [...base],
    merged: [],
    threads: [],
    activeThread: null,
    notes: [],
    activeNote: "note-main",
    dismissed: [],
    marks: { why: "got", qkv: "got", score: "seen", scale: "seen", mask: "seen", multi: "confused", pos: "confused" },
    routeOverrides: {},
    curated: true,
  }

  const q1 = "Q、K、V 分别是什么？几位老师的讲法有什么不同？"
  const q2 = "为什么要除以 √dₖ？"
  const thread: Thread = {
    id: "th-qkv",
    title: "理解 Q/K/V",
    createdAt: now - 3 * HOUR,
    turns: [
      { id: "tu-1", question: q1, scope: base, mode: "compare", answer: ask(nb, { question: q1, scope: base, mode: "compare" }), createdAt: now - 3 * HOUR },
      { id: "tu-2", question: q2, scope: base, mode: "answer", answer: ask(nb, { question: q2, scope: base, mode: "answer" }), createdAt: now - 3 * HOUR + 4 * MIN },
    ],
  }
  nb.threads = [thread]
  nb.activeThread = thread.id

  nb.notes = [
    {
      id: "note-main",
      title: "我的注意力笔记",
      updatedAt: now - 2 * HOUR,
      blocks: [
        { id: "b1", kind: "h", text: "一句话版本" },
        {
          id: "b2",
          kind: "text",
          inl: parseMarkup(
            "注意力 = 每个词拿着自己的问题（Q）去和所有词的“标签”（K）对暗号，对得上多少，就从对方那里拿走多少内容（V）。",
          ),
        },
        {
          id: "b3",
          kind: "clip",
          seg: "gpt-08",
          start: tsec("1:03:10"),
          end: tsec("1:04:30"),
          quote: "每个 token 会发出两个向量：query 和 key。query 大致是“我在找什么”，key 是“我包含什么”。",
          comment: "这句最好记，和我的“对暗号”是一回事。",
        },
        { id: "b4", kind: "h", text: "为什么要除以 √dₖ" },
        {
          id: "b5",
          kind: "ai",
          question: q2,
          inl: parseMarkup(
            "点积的方差会随维度增长：q、k 为单位方差时，点积方差约等于 head_size [[gpt-10@1:17:35]]。除以 √dₖ 把方差拉回 1 左右 [[gpt-10@1:18:05]]，softmax 才不会变成 one-hot，每个位置仍能从多个位置汇总信息 [[gpt-10@1:18:35]]。",
          ),
          edited: true,
          original: parseMarkup(
            "**Karpathy 的实验最直接**：q、k 都是单位方差时，点积的方差约等于 head_size [[gpt-10@1:17:35]]；乘上 head_size 的 −1/2 次方之后，方差回到 1 左右 [[gpt-10@1:18:05]]。如果不缩放，softmax 会收敛成 one-hot，每个位置只从一个位置获取信息 [[gpt-10@1:18:35]]。",
          ),
        },
        {
          id: "b6",
          kind: "text",
          inl: parseMarkup(
            "StatQuest 的例子里 Let's 对自己的权重几乎是 1 [[sq-05@17:55]]——这算不算“softmax 太尖”？不过他没做缩放，维度也小，待核对。",
          ),
        },
        { id: "b7", kind: "h", text: "还没弄懂" },
        { id: "b8", kind: "question", text: "现代模型为什么不用正弦位置编码了？RoPE 好在哪？" },
        { id: "b9", kind: "question", text: "多头之间会不会学到重复的东西？" },
      ],
    },
    {
      id: "note-code",
      title: "代码速记",
      updatedAt: now - 1 * DAY,
      blocks: [
        {
          id: "c1",
          kind: "clip",
          seg: "gpt-06",
          start: tsec("54:46"),
          end: tsec("56:35"),
          quote: "先把权重初始化为 0，再用 masked_fill 把未来的位置填成负无穷。然后沿最后一维做 softmax：负无穷变成 0。",
          comment: "因果掩码三行：tril → masked_fill(−inf) → softmax",
        },
        {
          id: "c2",
          kind: "clip",
          seg: "gpt-12",
          start: tsec("1:22:03"),
          end: tsec("1:23:30"),
          quote: "多头注意力就是并行地运行多个注意力，然后把结果拼接起来。这里用 4 个头，每个 8 维，拼接后回到 32 维。",
        },
        { id: "c3", kind: "text", inl: parseMarkup("TODO：不看视频，自己写一遍 Head 和 MultiHeadAttention。") },
      ],
    },
  ]

  return { version: DATA_VERSION, notebooks: [nb], speed: 1 }
}
