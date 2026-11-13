import { S, chapters, video } from "../build"

export const hungyiSelfAttention2 = video({
  id: "v-hungyi-sa2",
  youtubeId: "gmsMY5kc-zw",
  title: "【機器學習2021】自注意力機制 (Self-attention) (下)",
  titleZh: "自注意力机制（下）",
  channel: "Hung-yi Lee",
  short: "李宏毅·下",
  duration: "45:43",
  lang: "zh",
  published: "2021-03-12",
  description:
    "接续上集：从矩阵运算的角度说明 self-attention，介绍 Multi-head Self-attention 与 Positional Encoding，并比较 self-attention 与 CNN、RNN、GNN。",
  chapters: [],
  preferredHue: "teal",
  style: "slides",
  cover: { k: "slide", title: "Self-attention (下)", formula: "O = V A′" },
  angle: "矩阵视角",
  angleDesc: "把上集的 α、b 改写成矩阵运算，再补上多头、位置编码与架构比较。",
  fitFor: "上集看完、想看矩阵形式",
  gist: "用矩阵乘法重写 self-attention，讲解多头与位置编码，并与 CNN、RNN 比较。",
  contribution:
    "李宏毅下集把上集的 α、b 改写成矩阵运算 [[hy2-01@5:10]]，并补上多头 [[hy2-02@8:45]] 与位置编码 [[hy2-03@14:35]]。",
  segments: [
    S(
      "hy2-01",
      "0:00",
      "8:40",
      {
        title: "从矩阵的角度看 self-attention",
        gist: "把 a 拼成矩阵 I：Q=WqI、K=WkI、V=WvI，A=KᵀQ，A′=softmax(A)，O=VA′；只有 Wq、Wk、Wv 需要学习。",
        concepts: ["qkv", "score"],
        relevance: "core",
        approach: "推导",
        depth: 3,
        frame: { k: "slide", title: "矩阵运算", lines: ["Q = Wq I   K = Wk I   V = Wv I", "A′ = soft-max(Kᵀ Q)"], formula: "O = V A′" },
      },
      `
      0:30 上次讲了 b¹ 是怎么算出来的，今天从矩阵乘法的角度再讲一次。
      2:40 把 a¹ 到 a⁴ 拼成矩阵 I，乘上 Wq 就得到 Q，同理得到 K 和 V。
      5:10 Kᵀ 乘 Q 就得到所有的 attention score，A 经过 soft-max 变成 A′。
      7:30 整个 self-attention 里，唯一需要学的参数只有 Wq、Wk、Wv。
      `,
    ),
    S(
      "hy2-02",
      "8:40",
      "14:30",
      {
        title: "Multi-head self-attention",
        gist: "相关性有不同种类，于是用多组 q、k、v，各头独立计算后拼接，再乘一个矩阵得到输出。",
        concepts: ["multi"],
        relevance: "core",
        approach: "推导",
        depth: 3,
        analogy: "“相关”有很多种，用不同的 q 负责不同种类的相关性",
        frame: { k: "slide", title: "Multi-head", lines: ["qⁱ,¹ = Wq,¹ qⁱ", "qⁱ,² = Wq,² qⁱ"], formula: "bⁱ = Wᴼ [bⁱ,¹ ; bⁱ,²]" },
      },
      `
      8:45 “相关”这件事情有很多种不同的形式，也许需要多个 q，负责不同种类的相关性。
      10:30 qⁱ 乘上两个矩阵得到 qⁱ,¹ 和 qⁱ,²，第一类只和第一类做运算。
      13:20 把各个 head 得到的 b 接起来，再乘一个矩阵，得到最终的输出。
      `,
    ),
    S(
      "hy2-03",
      "14:30",
      "19:20",
      {
        title: "Positional encoding",
        gist: "self-attention 没有位置信息：为每个位置加上位置向量 eⁱ，可以人工设计（sin/cos），也可以学习。",
        concepts: ["pos"],
        relevance: "core",
        approach: "推导",
        depth: 2,
        analogy: "对 self-attention 来说，天涯若比邻",
        frame: { k: "waves", marks: [1, 4], caption: "eⁱ + aⁱ" },
      },
      `
      14:35 self-attention 里面没有位置的信息，对它来说，天涯若比邻。
      16:10 为每一个位置设定一个向量 eⁱ，把它加到 aⁱ 上面。
      17:50 Transformer 论文里的 eⁱ 是用 sin、cos 人工设定的，也可以从资料中学出来，这仍是尚待研究的问题。
      `,
    ),
    S(
      "hy2-04",
      "19:20",
      "27:00",
      {
        title: "语音与图像上的 self-attention",
        gist: "语音序列很长、注意力矩阵太大，可用 truncated self-attention 只看一小段；图片也可以看成一组向量。",
        concepts: ["why"],
        relevance: "related",
        approach: "推导",
        depth: 1,
        frame: { k: "grid", labels: ["1", "2", "3", "4", "5", "6", "7", "8"], caption: "truncated self-attention" },
      },
      `
      19:30 语音的向量序列非常长，attention matrix 会非常大，于是有 truncated self-attention，只看一小个范围。
      23:40 一张图片也可以看成一组向量：每个像素位置就是一个向量。
      `,
    ),
    S(
      "hy2-05",
      "27:00",
      "38:00",
      {
        title: "Self-attention vs. CNN vs. RNN",
        gist: "CNN 是简化版的 self-attention；与 RNN 相比，self-attention 可以平行运算，远处的信息也不易遗忘。",
        concepts: ["why"],
        relevance: "core",
        approach: "推导",
        depth: 2,
        frame: { k: "slide", title: "vs. CNN / RNN", lines: ["CNN：简化版 self-attention", "RNN：无法平行，远处信息难保留"] },
      },
      `
      27:10 CNN 可以看作简化版的 self-attention，只考虑感受野里的信息。
      31:00 资料少的时候 CNN 比较好，资料多的时候 self-attention 比较好。
      34:20 和 RNN 比，self-attention 可以平行处理所有输出，而且最左边的信息不需要一路传到最右边。
      `,
    ),
    S(
      "hy2-06",
      "38:00",
      "45:43",
      {
        title: "图上的 self-attention 与更多变体",
        gist: "在图上只计算有边相连节点间的注意力（一种 GNN）；最大的问题是运算量，很多工作在让它更快。",
        concepts: [],
        relevance: "aside",
        approach: "推导",
        depth: 1,
        frame: { k: "slide", title: "Self-attention for Graph", lines: ["只考虑有 edge 相连的 node"] },
      },
      `
      38:20 在图上，可以只计算有边相连的节点之间的 attention，这其实就是一种 GNN。
      42:30 self-attention 有很多变体，最大的问题是运算量，后续很多工作都在想办法让它更快。
      `,
    ),
  ],
})

export const umarLLaMA = video({
  id: "v-umar-llama",
  youtubeId: "Mn_9W1nCFLo",
  title: "LLaMA explained: KV-Cache, Rotary Positional Embedding, RMS Norm, Grouped Query Attention, SwiGLU",
  titleZh: "LLaMA 架构详解：KV Cache、RoPE、RMSNorm、GQA、SwiGLU",
  channel: "Umar Jamil",
  short: "Umar",
  duration: "1:10:43",
  lang: "en",
  published: "2023-08-28",
  description:
    "讲解 LLaMA 相对原始 Transformer 的架构改动：RMSNorm、旋转位置编码、KV Cache、分组查询注意力与 SwiGLU。",
  chapters: chapters(`
    0:00 Introduction
    1:20 Transformer vs LLaMA
    5:20 LLaMA 1
    6:05 LLaMA 2
    7:00 Input Embeddings
    8:52 Normalization & RMSNorm
    24:31 Rotary Positional Embeddings
    37:19 Review of Self-Attention
    40:22 KV Cache
    54:00 Grouped Multi-Query Attention
    1:04:07 SwiGLU Activation function
  `),
  preferredHue: "olive",
  style: "paper",
  cover: { k: "blocks", layers: ["RMSNorm", "Self-Attention · RoPE · KV Cache", "RMSNorm", "SwiGLU FFN"], hl: [1] },
  angle: "架构演进",
  angleDesc: "逐项对照原始 Transformer 与 LLaMA，配合公式推导每个改动的动机。",
  fitFor: "想知道现代 LLM 改了什么",
  gist: "对照原始 Transformer，逐一推导 LLaMA 采用的 RMSNorm、RoPE、KV Cache、GQA 与 SwiGLU。",
  contribution:
    "Umar Jamil 的 LLaMA 讲解补上了现代改进：RoPE 让点积只依赖相对位置 [[llama-03@28:10]]，KV Cache 把每步计算降为线性 [[llama-05@48:00]]，GQA 进一步压缩缓存 [[llama-06@1:01:40]]。",
  segments: [
    S(
      "llama-01",
      "0:00",
      "8:52",
      {
        title: "Transformer 与 LLaMA 的差异",
        gist: "LLaMA 只有解码器；归一化前置并改为 RMSNorm，位置编码改为在注意力里使用 RoPE，并引入 KV Cache 与 GQA。",
        concepts: ["resid", "rope", "kv"],
        relevance: "related",
        approach: "推导",
        depth: 1,
        frame: { k: "blocks", layers: ["Embeddings", "RMSNorm", "Self-Attention (RoPE, KV Cache, GQA)", "RMSNorm", "FFN (SwiGLU)"], hl: [2] },
      },
      `
      1:30 左边是原始的 Transformer，右边是 LLaMA：它只保留了解码器部分。
      3:10 归一化挪到了每个块之前，换成 RMSNorm；位置编码不再加在输入上，而是在注意力里使用旋转位置编码。
      `,
    ),
    S(
      "llama-02",
      "8:52",
      "24:31",
      {
        title: "RMSNorm",
        gist: "LayerNorm 的好处主要来自重新缩放而非重新居中；RMSNorm 只除以均方根，计算更省。",
        concepts: ["resid"],
        relevance: "core",
        approach: "推导",
        depth: 3,
        frame: { k: "slide", title: "RMSNorm", lines: ["只做 re-scaling，不做 re-centering"], formula: "ā = a / RMS(a) · g" },
      },
      `
      9:30 先回顾为什么需要归一化：内部协变量偏移。
      18:40 RMSNorm 的论文认为，LayerNorm 的好处主要来自重新缩放，而不是重新居中。
      21:30 所以 RMSNorm 只计算均方根，不需要算均值，计算量更小。
      `,
    ),
    S(
      "llama-03",
      "24:31",
      "37:19",
      {
        title: "旋转位置编码 RoPE",
        gist: "绝对位置编码加在输入上；RoPE 在 Q、K 上按位置旋转，使内积只依赖相对距离，并随距离衰减。",
        concepts: ["rope", "pos"],
        relevance: "core",
        approach: "推导",
        depth: 3,
        analogy: "把向量在平面里旋转一个与位置成正比的角度",
        frame: {
          k: "vectors",
          arrows: [
            { a: 20, len: 0.8, label: "q · 位置 m" },
            { a: 70, len: 0.8, label: "旋转 mθ", hl: true },
            { a: 140, len: 0.7, label: "k · 位置 n" },
          ],
          caption: "⟨f(q,m), f(k,n)⟩ = g(q, k, m − n)",
        },
      },
      `
      24:40 绝对位置编码给每个位置一个固定向量；相对位置编码关心的是两个 token 之间的距离。
      28:10 RoPE 的想法：找一种内积，使 q 和 k 的内积只依赖它们的相对位置 m − n。
      31:20 在二维情况下，这就是把向量旋转 mθ 的角度——这正是“旋转”这个名字的由来。
      34:50 RoPE 只作用在 Q 和 K 上，在计算注意力之前施加，而不是加到嵌入上。
      `,
    ),
    S(
      "llama-04",
      "37:19",
      "40:22",
      {
        title: "自注意力回顾",
        gist: "快速回顾 softmax(QKᵀ/√dₖ)V 与因果掩码，为 KV Cache 做铺垫。",
        concepts: ["qkv", "score", "scale"],
        relevance: "related",
        approach: "推导",
        depth: 1,
        frame: { k: "slide", title: "Self-Attention", formula: "softmax(QKᵀ / √dₖ) V" },
      },
      `
      37:30 回顾一下：注意力就是 softmax(QKᵀ/√dₖ) 再乘 V，推理时使用因果掩码。
      `,
    ),
    S(
      "llama-05",
      "40:22",
      "54:00",
      {
        title: "KV Cache",
        gist: "推理时每步只需要最新 token 的输出：缓存之前所有 token 的 K 与 V，避免重复计算点积。",
        concepts: ["kv", "mask"],
        relevance: "core",
        approach: "推导",
        depth: 3,
        analogy: "只为最新的 token 算查询，旧 token 的 K、V 直接从缓存里取",
        frame: { k: "grid", labels: ["1", "2", "3", "4", "5", "6"], masked: true, focus: 5, caption: "只算最后一行" },
      },
      `
      40:30 推理时，我们每一步只关心最后一个 token 的输出。
      44:15 没有缓存时，每生成一个 token 都要重新计算之前所有 token 的注意力，有大量重复。
      48:00 KV Cache：把之前的 K 和 V 存起来，新 token 只算自己的 q、k、v，再和缓存拼接。
      52:10 这样每一步需要计算的点积数量，从与序列长度的平方相关，降到线性。
      `,
    ),
    S(
      "llama-06",
      "54:00",
      "1:04:07",
      {
        title: "分组查询注意力 GQA",
        gist: "推理瓶颈常在显存带宽；多查询注意力让所有头共享 K/V，GQA 折中为分组共享，几乎不损质量。",
        concepts: ["gqa", "multi", "kv"],
        relevance: "core",
        approach: "推导",
        depth: 3,
        frame: { k: "blocks", layers: ["Multi-Head：每头一组 K/V", "Grouped：每组共享 K/V", "Multi-Query：全部共享"], hl: [1] },
      },
      `
      54:20 GPU 的计算很快，但内存传输是瓶颈。KV Cache 越大，搬运越慢。
      58:30 多查询注意力让所有头共享同一组 K 和 V，但会损失一些质量。
      1:01:40 分组查询注意力是折中：把查询头分组，每组共享一组 K 和 V。
      `,
    ),
    S(
      "llama-07",
      "1:04:07",
      "1:10:43",
      {
        title: "SwiGLU 激活函数",
        gist: "前馈网络换成 SwiGLU；论文坦言无法解释为什么有效，“归功于神的仁慈”。",
        concepts: ["ffn"],
        relevance: "core",
        approach: "推导",
        depth: 2,
        frame: { k: "slide", title: "SwiGLU", formula: "FFN = (Swish(xW) ⊙ xV) W₂" },
      },
      `
      1:04:20 LLaMA 的前馈网络使用 SwiGLU 激活函数。
      1:08:40 论文作者说，他们无法解释为什么这样效果更好——“归功于神的仁慈”。
      `,
    ),
  ],
})

export const efficientNLPRoPE = video({
  id: "v-enlp-rope",
  youtubeId: "o29P0Kpobz0",
  title: "Rotary Positional Embeddings: Combining Absolute and Relative",
  titleZh: "旋转位置编码：结合绝对与相对位置",
  channel: "Efficient NLP",
  short: "ENLP",
  duration: "11:17",
  lang: "en",
  published: "2023-08-07",
  description: "介绍 RoPE 如何兼具绝对位置与相对位置编码的优点，以及它为何被 LLaMA、PaLM 等模型采用。",
  chapters: chapters(`
    0:00 Introduction
    1:03 Absolute positional embeddings
    3:15 Relative positional embeddings
    5:38 Rotary positional embeddings
    8:51 Matrix formulation
    10:30 Implementation
  `),
  preferredHue: "plum",
  style: "paper",
  cover: {
    k: "vectors",
    arrows: [
      { a: 25, len: 0.8, label: "pos 1" },
      { a: 65, len: 0.8, label: "pos 2", hl: true },
      { a: 105, len: 0.8, label: "pos 3" },
    ],
  },
  angle: "短讲直觉",
  angleDesc: "11 分钟讲清从绝对、相对位置编码到 RoPE 的演进。",
  fitFor: "只想快速补上 RoPE",
  gist: "对比绝对与相对位置编码的局限，用“整体平移时夹角不变”解释 RoPE。",
  contribution: "Efficient NLP 用“整体平移时夹角不变”讲清了 RoPE 的直觉 [[rope-03@6:50]]。",
  segments: [
    S(
      "rope-01",
      "0:00",
      "3:15",
      {
        title: "绝对位置编码的局限",
        gist: "正弦或可学习的绝对位置编码加在嵌入上，难以泛化到训练时没见过的长度。",
        concepts: ["pos"],
        relevance: "core",
        approach: "直觉",
        depth: 2,
        frame: { k: "waves", marks: [2], caption: "absolute" },
      },
      `
      1:10 原始 Transformer 把正弦位置向量加在词嵌入上，这是绝对位置编码。
      2:30 问题是模型很难泛化到比训练时更长的序列，而且它并不直接表达词与词之间的距离。
      `,
    ),
    S(
      "rope-02",
      "3:15",
      "5:38",
      {
        title: "相对位置编码",
        gist: "相对位置编码关注两词距离，但需要修改注意力计算，也不便配合 KV Cache。",
        concepts: ["pos", "kv"],
        relevance: "related",
        approach: "直觉",
        depth: 2,
        frame: { k: "grid", labels: ["1", "2", "3", "4", "5", "6"], caption: "relative bias" },
      },
      `
      3:20 相对位置编码直接建模两个词之间的距离。
      4:50 但它要在注意力矩阵上加额外的项，实现复杂，推理时也不方便缓存。
      `,
    ),
    S(
      "rope-03",
      "5:38",
      "8:51",
      {
        title: "RoPE：用旋转表达位置",
        gist: "把 q、k 按位置旋转对应角度：两个词一起平移时夹角不变，内积只取决于相对距离。",
        concepts: ["rope"],
        relevance: "core",
        approach: "直觉",
        depth: 3,
        analogy: "两个词无论出现在句子哪里，只要距离不变，夹角就不变",
        frame: {
          k: "vectors",
          arrows: [
            { a: 25, len: 0.8, label: "the · 2" },
            { a: 65, len: 0.8, label: "dog · 3", hl: true },
            { a: 125, len: 0.6, label: "整体平移" },
          ],
          caption: "夹角只取决于距离",
        },
      },
      `
      5:45 RoPE 的想法是：不再加位置向量，而是把词向量旋转一个与位置成正比的角度。
      6:50 如果两个词在句子里一起往后移动，它们各自多转了同样的角度，夹角保持不变。
      7:55 所以它们的点积只取决于相对位置——同时也保留了绝对位置的信息。
      `,
    ),
    S(
      "rope-04",
      "8:51",
      "11:17",
      {
        title: "矩阵形式与实现",
        gist: "高维向量两两分组，每组用不同频率旋转；实现上只需对 q、k 做逐元素运算。",
        concepts: ["rope"],
        relevance: "core",
        approach: "代码",
        depth: 2,
        frame: { k: "slide", title: "Implementation", formula: "q′ = q ⊙ cos(mθ) + rot(q) ⊙ sin(mθ)" },
      },
      `
      8:55 高维时，把向量的维度两两分组，每一组用不同的频率旋转。
      10:35 实现上并不需要真的构造旋转矩阵，只要对 q 和 k 做逐元素的乘加即可。
      `,
    ),
  ],
})

export const threeB1BMLP = video({
  id: "v-3b1b-mlp",
  youtubeId: "9-Jl0dxWQs8",
  title: "How might LLMs store facts | Deep Learning Chapter 7",
  titleZh: "大语言模型如何存储事实",
  channel: "3Blue1Brown",
  short: "3B1B·7",
  duration: "22:43",
  lang: "en",
  published: "2024-08-31",
  description: "深入 Transformer 中的多层感知机（MLP）模块，以“Michael Jordan 打篮球”为例，探讨事实可能如何存储在参数中。",
  chapters: chapters(`
    0:00 Where facts in LLMs live
    2:15 Quick refresher on transformers
    4:39 Assumptions for our toy example
    6:07 Inside a multilayer perceptron
    15:38 Counting parameters
    17:04 Superposition
    21:37 Up next
  `),
  preferredHue: "teal",
  style: "manim",
  cover: { k: "blocks", layers: ["Up-projection", "ReLU", "Down-projection"], hl: [1] },
  angle: "MLP 直觉",
  angleDesc: "把 MLP 的上投影、非线性、下投影讲成“提问—回答—写回”。",
  fitFor: "想弄懂 MLP 在做什么",
  gist: "以 Michael Jordan 打篮球为例，解释 MLP 如何可能存储事实，以及高维空间的叠加现象。",
  contribution:
    "3B1B 第 7 章解释了 MLP 在做什么：上投影的每一行像在提问 [[mlp-02@8:30]]，让“注意力负责交流、MLP 负责加工”这句话更具体。",
  segments: [
    S(
      "mlp-01",
      "0:00",
      "4:39",
      {
        title: "事实存在哪里",
        gist: "以 Michael Jordan plays ___ 为例，研究表明这类事实很可能存储在 MLP 块中。",
        concepts: ["ffn"],
        relevance: "related",
        approach: "直觉",
        depth: 1,
        frame: { k: "words", words: ["Michael", "Jordan", "plays", "___"], hl: [3], links: [[1, 3]], caption: "basketball" },
      },
      `
      0:15 如果你让模型补全 Michael Jordan plays the sport of ___，它会说 basketball。
      1:20 研究者发现，这类事实似乎存储在网络中被称为多层感知机的部分。
      `,
    ),
    S(
      "mlp-02",
      "6:07",
      "15:38",
      {
        title: "MLP 内部：上投影、ReLU、下投影",
        gist: "每个向量独立经过上投影、非线性与下投影；上投影的行像在提问，下投影的列把答案写回向量。",
        concepts: ["ffn"],
        relevance: "core",
        approach: "直觉",
        depth: 3,
        analogy: "上投影的每一行像在问：“这是 Michael Jordan 吗？”",
        frame: { k: "blocks", layers: ["E", "W↑ · 提问", "ReLU", "W↓ · 写回", "E + ΔE"], hl: [1, 3] },
      },
      `
      6:20 MLP 对每个向量独立进行，向量之间在这里不交流。
      8:30 上投影矩阵的每一行可以看作一个问题，比如“这个向量编码的是 Michael Jordan 吗？”
      11:40 经过 ReLU，只有回答“是”的神经元会被激活。
      13:50 下投影矩阵把对应的列加回到向量上，比如“篮球”的方向。
      `,
    ),
    S(
      "mlp-03",
      "15:38",
      "17:04",
      {
        title: "MLP 的参数量",
        gist: "GPT-3 中 MLP 约占全部参数的三分之二。",
        concepts: ["ffn"],
        relevance: "related",
        approach: "直觉",
        depth: 2,
        frame: { k: "bars", labels: ["MLP", "Attention", "其他"], vals: [0.66, 0.33, 0.01], caption: "GPT-3 参数分布" },
      },
      `
      15:45 把所有层加起来，MLP 块大约贡献了 1160 亿个参数，约占总数的三分之二。
      `,
    ),
    S(
      "mlp-04",
      "17:04",
      "21:37",
      {
        title: "叠加：维度之外的容量",
        gist: "高维空间能容纳指数级多的“几乎正交”方向，这可能是模型能存下大量特征的原因。",
        concepts: ["embed", "ffn"],
        relevance: "core",
        approach: "直觉",
        depth: 3,
        frame: {
          k: "vectors",
          arrows: [
            { a: 10, len: 0.8, label: "特征 1" },
            { a: 95, len: 0.8, label: "特征 2" },
            { a: 50, len: 0.8, label: "几乎正交", hl: true },
          ],
          caption: "superposition",
        },
      },
      `
      17:10 一个有趣的想法叫叠加：特征不必占据彼此完全正交的方向。
      19:20 在高维空间里，可以放下指数级多的几乎正交的向量。
      `,
    ),
  ],
})

export const yannicAIAYN = video({
  id: "v-yannic-aiayn",
  youtubeId: "iDulhoQ2pro",
  title: "Attention Is All You Need",
  titleZh: "论文精读：Attention Is All You Need",
  channel: "Yannic Kilcher",
  short: "Yannic",
  duration: "27:07",
  lang: "en",
  published: "2017-11-28",
  description: "逐段讲解 2017 年的 Transformer 论文：为什么抛弃循环结构、注意力如何作为查询机制，以及多头与位置编码的设计。",
  chapters: [],
  preferredHue: "plum",
  style: "paper",
  cover: { k: "slide", title: "Attention Is All You Need", lines: ["Vaswani et al., 2017"] },
  angle: "论文精读",
  angleDesc: "对照论文原文讲每个设计的动机，适合核对原始出处。",
  fitFor: "想对照原论文",
  gist: "按论文顺序讲解：抛弃 RNN 的理由、注意力即软性字典查询、缩放与多头、正弦位置编码。",
  contribution:
    "Yannic 按论文原文把注意力解释为“软性的字典查询” [[aiayn-02@12:00]]，并给出论文自己对 √dₖ 的解释 [[aiayn-03@14:20]]。",
  segments: [
    S(
      "aiayn-01",
      "0:00",
      "6:00",
      {
        title: "为什么不用 RNN",
        gist: "RNN 需要把信息一步步传递，远距离依赖难学；论文完全用注意力替代循环。",
        concepts: ["why"],
        relevance: "core",
        approach: "论文",
        depth: 2,
        frame: { k: "slide", title: "Recurrent models", lines: ["信息需逐步传递", "远距离依赖难以学习"] },
      },
      `
      1:00 传统的序列模型用 RNN，信息要一步一步传下去，句子越长越难记住开头。
      4:10 这篇论文的主张是：完全去掉循环，只用注意力。
      `,
    ),
    S(
      "aiayn-02",
      "6:00",
      "14:00",
      {
        title: "注意力是软性的字典查询",
        gist: "把注意力看作可微的键值查询：query 与 keys 点积、softmax 选出最匹配的 key，再取回对应的 value。",
        concepts: ["qkv", "score"],
        relevance: "core",
        approach: "论文",
        depth: 3,
        analogy: "像查字典：用 query 去比对所有 key，取回对应的 value",
        frame: { k: "slide", title: "Scaled Dot-Product Attention", formula: "Attention(Q,K,V) = softmax(QKᵀ/√dₖ)V" },
      },
      `
      6:20 可以把注意力理解成一种查询：编码器给出一组 key 和 value，解码器提出 query。
      9:10 query 和每个 key 做点积，经过 softmax，基本上就是在“选出”最匹配的那个 key。
      12:00 然后取回与之对应的 value。这是一种软性的、可微的字典查找。
      `,
    ),
    S(
      "aiayn-03",
      "14:00",
      "18:30",
      {
        title: "缩放与多头",
        gist: "论文的解释：dₖ 大时点积变大，把 softmax 推到梯度极小的区域，因此除以 √dₖ；多头让模型同时关注不同子空间。",
        concepts: ["scale", "multi"],
        relevance: "core",
        approach: "论文",
        depth: 2,
        frame: { k: "slide", title: "Multi-Head Attention", formula: "MultiHead = Concat(head₁…headₕ)Wᴼ" },
      },
      `
      14:20 论文里说，dₖ 很大时点积的数值会变大，把 softmax 推到梯度极小的区域。
      16:40 多头注意力把 Q、K、V 投影到多个低维子空间，分别做注意力再拼接。
      `,
    ),
    S(
      "aiayn-04",
      "18:30",
      "23:00",
      {
        title: "位置编码",
        gist: "论文选用正弦位置编码，并猜测它能帮助模型泛化到更长序列、易于表达相对位置。",
        concepts: ["pos"],
        relevance: "core",
        approach: "论文",
        depth: 2,
        frame: { k: "waves", marks: [3], caption: "PE(pos, 2i) = sin(pos / 10000^(2i/d))" },
      },
      `
      18:40 因为既没有循环也没有卷积，必须额外注入位置信息。
      21:10 作者猜测，正弦函数能让模型更容易学到相对位置的关系。
      `,
    ),
    S(
      "aiayn-05",
      "23:00",
      "27:07",
      {
        title: "编码器–解码器与结果",
        gist: "解码器通过编码器–解码器注意力读取输入；在机器翻译上以更低的训练成本取得更好结果。",
        concepts: ["cross"],
        relevance: "related",
        approach: "论文",
        depth: 1,
        frame: { k: "blocks", layers: ["Encoder", "Encoder-Decoder Attention", "Decoder"], hl: [1] },
      },
      `
      23:10 解码器中间那层注意力，key 和 value 来自编码器，query 来自解码器。
      25:30 结果是在翻译任务上取得了更好的 BLEU 分数，训练成本还低得多。
      `,
    ),
  ],
})
