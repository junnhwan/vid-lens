import { S, chapters, video } from "../build"

const sentence = ["a", "fluffy", "blue", "creature", "roamed", "the", "verdant", "forest"]

export const threeB1BAttention = video({
  id: "v-3b1b-attn",
  youtubeId: "eMlx5fFNoYc",
  title: "Attention in transformers, step-by-step | Deep Learning Chapter 6",
  titleZh: "Transformer 中的注意力机制，一步步看懂",
  channel: "3Blue1Brown",
  short: "3B1B·6",
  duration: "26:10",
  lang: "en",
  published: "2024-04-07",
  description:
    "深度学习系列第 6 章：用可视化的方式拆解 Transformer 中的注意力模块，包括注意力图案、掩码、值向量与多头注意力。",
  chapters: chapters(`
    0:00 Recap on embeddings
    1:39 Motivating examples
    4:29 The attention pattern
    11:08 Masking
    12:42 Context size
    13:10 Values
    15:44 Counting parameters
    18:21 Cross-attention
    19:19 Multiple heads
    22:16 The output matrix
    23:19 Going deeper
    25:30 Ending
  `),
  preferredHue: "cobalt",
  style: "manim",
  cover: { k: "grid", labels: sentence.slice(0, 6), focus: 3 },
  angle: "几何直觉",
  angleDesc: "把注意力画成向量在空间里被“推动”，强在讲清为什么，弱在实现细节。",
  fitFor: "第一次接触注意力",
  gist: "用“形容词更新名词”的例子，把 Q/K/V、注意力图案、掩码和多头画成可见的几何过程。",
  contribution: "",
  segments: [
    S(
      "att-01",
      "0:00",
      "1:39",
      {
        title: "回顾：词嵌入与上下文",
        gist: "Transformer 先把每个 token 变成向量；注意力的任务是让这些向量逐步吸收上下文含义。",
        concepts: ["embed"],
        relevance: "related",
        approach: "直觉",
        depth: 1,
        frame: {
          k: "vectors",
          arrows: [
            { a: 18, len: 0.82, label: "man" },
            { a: 52, len: 0.78, label: "woman" },
            { a: 138, len: 0.62, label: "tower" },
            { a: -28, len: 0.7, label: "mole", hl: true },
          ],
          caption: "嵌入空间",
        },
      },
      `
      0:04 上一章我们看到，Transformer 的第一步是把每个 token 关联到一个高维向量，也就是它的嵌入。
      0:21 嵌入空间里的方向可以对应语义，比如从“男人”指向“女人”的方向。
      0:48 但在一开始，每个向量只编码了这个词本身，完全不知道它周围是什么。
      1:10 注意力模块要做的，就是让这些向量彼此交换信息，变成更丰富、依赖上下文的含义。
      `,
    ),
    S(
      "att-02",
      "1:39",
      "4:29",
      {
        title: "同一个词，不同含义：mole",
        gist: "用 mole 在三个句子里的不同含义说明：词义必须由上下文决定，嵌入需要被“推”向正确方向。",
        concepts: ["why"],
        relevance: "core",
        approach: "直觉",
        depth: 2,
        analogy: "同一个 mole，可以是鼹鼠、摩尔，也可以是痣",
        frame: {
          k: "vectors",
          arrows: [
            { a: 28, len: 0.8, label: "mole · 鼹鼠", hl: true },
            { a: 104, len: 0.78, label: "mole · 摩尔" },
            { a: 196, len: 0.74, label: "mole · 痣" },
          ],
          caption: "同一个词，三个方向",
        },
      },
      `
      1:42 看这三个句子：American shrew mole、one mole of carbon dioxide、take a biopsy of the mole。
      2:05 mole 在三处意思完全不同，但嵌入的第一步给它们的向量是一样的。
      2:31 只有看了周围的词，模型才能把这个向量推向正确的含义方向。
      3:12 再比如 tower：前面加上 Eiffel，它的含义就应该往巴黎、钢铁这些方向移动。
      3:50 注意力机制做的事，就是计算该往哪个方向、移动多少。
      `,
    ),
    S(
      "att-03",
      "4:29",
      "8:20",
      {
        title: "注意力图案：名词在找形容词",
        gist: "以 a fluffy blue creature… 为例：名词发出查询“我前面有形容词吗”，形容词的键与之对齐。",
        concepts: ["qkv", "why"],
        relevance: "core",
        approach: "直觉",
        depth: 3,
        analogy: "名词问“我前面有形容词吗？”，形容词的键举手回答",
        frame: {
          k: "words",
          words: sentence,
          hl: [3, 7],
          links: [
            [1, 3],
            [2, 3],
            [6, 7],
          ],
          caption: "名词的 Query · 形容词的 Key",
        },
      },
      `
      4:32 我们用一个简单的例子：a fluffy blue creature roamed the verdant forest。
      5:01 假设我们希望形容词去更新它修饰的名词，让 creature 的向量吸收 fluffy 和 blue 的含义。
      5:40 想象每个名词都在问：“我前面有没有形容词？”这个问题被编码成一个向量，叫作查询（query）。
      6:22 查询向量由嵌入乘上一个矩阵 W_Q 得到，它的维度比嵌入小得多。
      6:55 同时，每个词还会乘上另一个矩阵 W_K 得到键（key），可以把键看作对查询的“回答”。
      7:38 当某个键和某个查询方向接近，点积就大——我们说 fluffy 和 blue 的嵌入“注意到”了 creature。
      `,
    ),
    S(
      "att-04",
      "8:20",
      "11:08",
      {
        title: "打分网格与 softmax",
        gist: "所有查询与键两两点积排成网格，逐列做 softmax 得到注意力权重；写出公式时顺带提到除以 √dₖ。",
        concepts: ["score", "scale"],
        relevance: "core",
        approach: "直觉",
        depth: 2,
        frame: { k: "grid", labels: sentence, focus: 3, caption: "softmax(QKᵀ / √dₖ)" },
      },
      `
      8:24 把每个键和每个查询都做点积，就得到一张网格，格子越亮代表越相关。
      9:02 这些分数可以是任意实数，我们需要把每一列变成加起来为 1 的权重，所以对每一列做 softmax。
      9:46 做完之后，这张网格就叫注意力图案（attention pattern）。
      10:15 原论文把它写成一行公式：softmax(QKᵀ/√dₖ)V。
      10:38 其中除以键–查询空间维度的平方根，是为了数值稳定。
      `,
    ),
    S(
      "att-05",
      "11:08",
      "12:42",
      {
        title: "掩码：不让后面的词影响前面",
        gist: "训练时每个前缀都在预测下一个词，所以后面的词不能影响前面：softmax 前把这些格子设为 −∞。",
        concepts: ["mask"],
        relevance: "core",
        approach: "直觉",
        depth: 2,
        analogy: "如果后面的词能影响前面，就等于提前看到了答案",
        frame: { k: "grid", labels: sentence, masked: true, caption: "−∞ → 0" },
      },
      `
      11:11 训练时，模型会同时用每一个前缀去预测下一个词，这样一个样本能提供很多训练信号。
      11:40 但这意味着，后面的词绝不能影响前面的词，否则就等于泄露了答案。
      12:02 做法是在 softmax 之前，把网格里这些位置设为负无穷。
      12:20 softmax 之后它们就变成 0，同时每一列仍然归一化。这叫掩码（masking）。
      `,
    ),
    S(
      "att-06",
      "12:42",
      "13:10",
      {
        title: "上下文长度的代价",
        gist: "注意力网格的大小是上下文长度的平方，这是扩大上下文窗口的瓶颈。",
        concepts: ["score"],
        relevance: "related",
        approach: "直觉",
        depth: 1,
        frame: {
          k: "grid",
          labels: ["1", "2", "3", "4", "5", "6", "7", "8", "9", "10", "11", "12"],
          caption: "n² 个格子",
        },
      },
      `
      12:45 注意力图案的大小等于上下文长度的平方。
      12:58 这就是为什么扩大上下文窗口并不简单，也催生了很多注意力的变体。
      `,
    ),
    S(
      "att-07",
      "13:10",
      "15:44",
      {
        title: "值向量：把信息加回去",
        gist: "每个词再乘 W_V 得到值向量；按注意力权重加权求和得到变化量 Δ，加回原嵌入完成更新。",
        concepts: ["qkv", "score"],
        relevance: "core",
        approach: "直觉",
        depth: 3,
        analogy: "值向量是“如果你和我相关，就把这个加到我身上”",
        frame: {
          k: "vectors",
          arrows: [
            { a: 30, len: 0.55, label: "creature" },
            { a: 58, len: 0.9, label: "creature + Δ", hl: true },
            { a: 112, len: 0.42, label: "fluffy" },
            { a: 152, len: 0.36, label: "blue" },
          ],
          caption: "E + ΔE",
        },
      },
      `
      13:13 知道了谁和谁相关，下一步是真正更新嵌入：让 fluffy 的信息流进 creature。
      13:44 为此用第三个矩阵 W_V，把每个词的嵌入变成值向量（value）。
      14:20 对每一列，用注意力权重给值向量加权求和，得到的变化量 Δ 加到原来的嵌入上。
      15:02 结果就是一个更精炼的向量，编码了“一个毛茸茸的蓝色生物”这样更丰富的含义。
      `,
    ),
    S(
      "att-08",
      "15:44",
      "18:21",
      {
        title: "数一数参数",
        gist: "以 GPT-3 为例数出单个注意力头的参数；值矩阵被拆成 value-down 与 value-up 两个低秩矩阵。",
        concepts: ["qkv"],
        relevance: "related",
        approach: "直觉",
        depth: 1,
        frame: {
          k: "bars",
          labels: ["W_Q", "W_K", "V↓", "V↑"],
          vals: [1.57, 1.57, 1.57, 1.57],
          caption: "每个头 ≈ 6.3M 参数",
        },
      },
      `
      15:48 在 GPT-3 里，查询矩阵和键矩阵都是 12288 × 128，各约 157 万个参数。
      16:30 值矩阵如果是 12288 × 12288 的方阵就太大了，所以实践中把它拆成 value-down 和 value-up 两个低秩矩阵。
      17:25 这样算下来，每个注意力头约 630 万个参数。
      `,
    ),
    S(
      "att-09",
      "18:21",
      "19:19",
      {
        title: "交叉注意力（一笔带过）",
        gist: "交叉注意力的键和查询来自两种不同的数据，比如翻译里的原文与译文；通常不需要掩码。",
        concepts: ["cross"],
        relevance: "related",
        approach: "直觉",
        depth: 1,
        frame: {
          k: "words",
          words: ["the", "cat", "sat", "→", "le", "chat"],
          hl: [4, 5],
          links: [
            [0, 4],
            [1, 5],
          ],
          caption: "K 来自原文 · Q 来自译文",
        },
      },
      `
      18:24 顺带一提，你可能听说过交叉注意力：键和查询来自不同的数据集。
      18:50 比如翻译模型里，一边是原文，一边是正在生成的译文；这种情况一般不需要掩码。
      `,
    ),
    S(
      "att-10",
      "19:19",
      "22:16",
      {
        title: "多头：并行的许多种“注意”",
        gist: "GPT-3 每个块有 96 个头，各有独立的 Q/K/V，捕捉不同的上下文关系，所有头的变化量加在一起。",
        concepts: ["multi"],
        relevance: "core",
        approach: "直觉",
        depth: 3,
        analogy: "每个头问一个不同的问题：形容词在哪？代词指谁？",
        frame: { k: "grid", labels: sentence.slice(0, 6), heads: 4, caption: "96 个头 · 各看各的" },
      },
      `
      19:22 刚才描述的是单个注意力头。完整的注意力模块里有许多个头并行运行。
      19:55 GPT-3 的每个块里有 96 个头，每个都有自己独立的键、查询和值矩阵。
      20:40 每个头学到不同的“注意”方式：有的看形容词，有的找代词指代的对象。
      21:30 每个头都给出一个建议的变化量，把它们全部加起来，就是这个位置最终的更新。
      `,
    ),
    S(
      "att-11",
      "22:16",
      "23:19",
      {
        title: "输出矩阵",
        gist: "论文里的输出矩阵其实是把所有头的 value-up 拼在一起；整个模型的注意力约有 580 亿参数。",
        concepts: ["multi"],
        relevance: "related",
        approach: "直觉",
        depth: 1,
        frame: {
          k: "blocks",
          layers: ["head 1", "head 2", "…", "head 96", "W_O"],
          hl: [4],
          caption: "输出矩阵 = 拼起来的 value-up",
        },
      },
      `
      22:19 如果你读论文，会看到一个输出矩阵——它其实是把所有头的 value-up 矩阵拼在了一起。
      22:58 96 层、每层 96 个头，注意力部分总共约 580 亿个参数。
      `,
    ),
    S(
      "att-12",
      "23:19",
      "26:10",
      {
        title: "叠很多层，以及并行的意义",
        gist: "数据会流过注意力与 MLP 交替的许多层；注意力能在 GPU 上高度并行，是规模化成功的关键。",
        concepts: ["resid", "ffn"],
        relevance: "related",
        approach: "直觉",
        depth: 1,
        frame: {
          k: "blocks",
          layers: ["Attention", "MLP", "Attention", "MLP", "…"],
          caption: "一层又一层",
        },
      },
      `
      23:22 在真实网络里，数据还会流过 MLP，然后又是注意力，如此重复很多层。
      24:10 越往深处，嵌入能编码越抽象的含义，比如情绪和语气。
      24:55 注意力的一大优势是可以在 GPU 上大规模并行，这是规模化取得成功的关键。
      `,
    ),
  ],
})
