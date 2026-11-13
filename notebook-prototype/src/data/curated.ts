import type { RecDef, RouteStop } from "../domain/types"

/** Hand-written content for the showcase notebook. */

export const MAIN_NOTEBOOK_ID = "nb-attention"

export const MAIN_GOAL =
  "能用自己的话讲清自注意力为什么有效，手写一个多头因果自注意力层，并了解现代大模型对它做了哪些改进。"

export const MAIN_GOAL_CONCEPTS = ["why", "qkv", "score", "scale", "mask", "multi", "pos", "rope", "kv", "gqa"]

/** Overview paragraphs written from the four initially ready videos. */
export const MAIN_OVERVIEW_BASE = ["v-3b1b-attn", "v-karpathy-gpt", "v-statquest", "v-hungyi-sa1"]

export const MAIN_OVERVIEW = [
  "四条视频都在回答同一个问题：**一个词的含义取决于上下文，模型怎样让每个词“看到”其他词，并据此更新自己？** 3B1B 用 mole 在不同句子里的不同含义引出问题 [[att-02@1:42]]，李宏毅用 I saw a saw 说明全连接网络为什么做不到 [[hy1-03@10:05]]。",
  "答案是同一套机制——**Query · Key · Value**：每个词发出查询，与所有词的键做点积得到相关度，经 softmax 变成权重，再按权重汇总各词的值。四位作者的切入点不同：3B1B 画出“名词在找形容词”的几何过程 [[att-03@5:40]]，StatQuest 把 Let's go 的每个数字算出来 [[sq-04@16:00]]，李宏毅用 α 和 b 推出公式 [[hy1-07@22:30]]，Karpathy 则从“对过去求平均”一步步改写成可训练的代码 [[gpt-08@1:03:10]]。",
  "细节上它们互补：**只有 Karpathy 用实验讲清了为什么要除以 √dₖ** [[gpt-10@1:17:35]]，另外两条只是提到 [[att-04@10:38]] [[sq-11@34:55]]；因果掩码在 3B1B 里讲“为什么” [[att-05@11:40]]，在 Karpathy 里给出 tril 与 −∞ 的写法 [[gpt-06@54:46]]；位置编码则是 StatQuest 讲得最细 [[sq-03@8:30]]。",
]

export const MAIN_OVERVIEW_GAP =
  "资料里的位置编码都是 2017 年原论文的做法（正弦曲线或可学习的位置表），**还没有视频讲到现代大模型常用的 RoPE、KV Cache 与 GQA**——这是你的目标里尚未覆盖的部分。"

export const MAIN_ROUTE: RouteStop[] = [
  { label: "为什么需要注意力", conceptId: "why", seg: "att-02" },
  { label: "Q/K/V 的直觉", conceptId: "qkv", seg: "att-03" },
  { label: "一步步算一遍", conceptId: "score", seg: "sq-04" },
  { label: "写成代码", conceptId: "qkv", seg: "gpt-08" },
  { label: "为什么除以 √dₖ", conceptId: "scale", seg: "gpt-10" },
  { label: "因果掩码", conceptId: "mask", seg: "gpt-06" },
  { label: "多头注意力", conceptId: "multi", seg: "att-10" },
  { label: "位置编码", conceptId: "pos", seg: "sq-03" },
]

export const MAIN_RECS: RecDef[] = [
  {
    id: "rec-llama",
    videoId: "v-umar-llama",
    group: "补空缺",
    match: "高",
    reason:
      "你的目标包括“现代大模型的改进”，但资料里的位置编码都是 2017 年的正弦方案，也没有视频讲 KV Cache。这条视频的标题和公开章节直接点名 RoPE、KV Cache 与 GQA。",
    basis: ["标题", "公开章节", "你的疑问"],
    expects: ["rope", "kv", "gqa"],
    chapterHits: ["Rotary Positional Embeddings", "KV Cache", "Grouped Multi-Query Attention"],
    questionHint: "现代模型为什么不用正弦位置编码了",
  },
  {
    id: "rec-rope",
    videoId: "v-enlp-rope",
    group: "补空缺",
    match: "高",
    reason:
      "如果只想先补 RoPE，这条只有 11 分钟。公开章节从“绝对位置编码”讲到“相对位置编码”再到 RoPE，正好接在 StatQuest 的正弦位置编码之后。",
    basis: ["标题", "公开章节", "时长"],
    expects: ["rope", "pos"],
    chapterHits: ["Absolute positional embeddings", "Rotary positional embeddings"],
    questionHint: "现代模型为什么不用正弦位置编码了",
  },
  {
    id: "rec-hy2",
    videoId: "v-hungyi-sa2",
    group: "接着看",
    match: "高",
    reason:
      "你已加入李宏毅的上集，上集结尾说“下一讲从矩阵乘法的角度再讲一次”。按课程公开简介，下集还包括多头注意力与位置编码——这两项在你的资料里只有两三条视频讲到。",
    basis: ["上/下集标题", "公开简介", "上集结尾预告"],
    expects: ["qkv", "multi", "pos"],
  },
  {
    id: "rec-mlp",
    videoId: "v-3b1b-mlp",
    group: "加深",
    match: "中",
    reason:
      "“前馈网络”目前只有 Karpathy 用两分钟讲到。这是你已有的 3B1B 第 5、6 章的下一章，标题和公开章节显示它专讲 Transformer 里的 MLP。",
    basis: ["同一系列", "公开章节"],
    expects: ["ffn"],
    chapterHits: ["Inside a multilayer perceptron"],
  },
  {
    id: "rec-aiayn",
    videoId: "v-yannic-aiayn",
    group: "换讲法",
    match: "中",
    reason:
      "你的目标要求“讲清为什么有效”。现有视频都是教学向的；这条标题就是论文名，公开简介说明它按论文原文逐段讲设计动机，适合核对原始出处。",
    basis: ["标题", "公开简介"],
    expects: ["why", "scale", "multi", "pos"],
  },
]
