import { S, chapters, video } from "../build"

export const threeB1BGPT = video({
  id: "v-3b1b-gpt",
  youtubeId: "wjZofJX0v4M",
  title: "Transformers, the tech behind LLMs | Deep Learning Chapter 5",
  titleZh: "Transformer：大语言模型背后的技术",
  channel: "3Blue1Brown",
  short: "3B1B·5",
  duration: "27:14",
  lang: "en",
  published: "2024-04-01",
  description: "深度学习系列第 5 章：从“预测下一个词”开始，介绍 Transformer 的整体数据流、词嵌入与 softmax。",
  chapters: chapters(`
    0:00 Predict, sample, repeat
    3:03 Inside a transformer
    6:36 Chapter layout
    7:20 The premise of Deep Learning
    12:27 Word embeddings
    18:25 Embeddings beyond words
    20:22 Unembedding
    22:22 Softmax with temperature
    26:03 Up next
  `),
  preferredHue: "violet",
  style: "manim",
  cover: { k: "bars", labels: ["the", "a", "his", "my"], vals: [0.52, 0.21, 0.14, 0.13] },
  angle: "全景导览",
  angleDesc: "先看 GPT 如何“预测—采样—重复”，再细讲词嵌入空间与 softmax 温度。",
  fitFor: "想先看清全局",
  gist: "从“预测下一个词”讲起，介绍 Transformer 的数据流、嵌入空间的几何含义、反嵌入与 softmax 温度。",
  contribution:
    "3B1B 第 5 章补上了全局视角：嵌入空间里“方向即含义” [[g5-04@15:20]]，以及 softmax 的温度如何控制分布的尖锐程度 [[g5-07@24:40]]——后者正好帮助理解为什么分数过大时 softmax 会“饱和”。",
  segments: [
    S(
      "g5-01",
      "0:00",
      "3:03",
      {
        title: "预测、采样、重复",
        gist: "GPT 生成文本的方式：预测下一个 token 的概率分布，采样，追加到末尾，再重复。",
        concepts: ["why"],
        relevance: "related",
        approach: "直觉",
        depth: 1,
        frame: { k: "bars", labels: ["the", "a", "his", "my"], vals: [0.52, 0.21, 0.14, 0.13], caption: "下一个词的分布" },
      },
      `
      0:20 GPT 的全称是 Generative Pre-trained Transformer。
      1:30 生成文本的方式很简单：给一段文字，预测下一个词的概率分布，从中采样，追加到末尾，然后重复。
      `,
    ),
    S(
      "g5-02",
      "3:03",
      "7:20",
      {
        title: "Transformer 里的数据流",
        gist: "token 变成向量，经过注意力块与 MLP 块交替更新，最后用最后一个向量预测下一个词。",
        concepts: ["why", "ffn"],
        relevance: "core",
        approach: "直觉",
        depth: 2,
        frame: {
          k: "blocks",
          layers: ["Embedding", "Attention", "MLP", "Attention", "MLP", "Unembedding"],
          hl: [1, 2],
          caption: "数据流",
        },
      },
      `
      3:10 输入先被切成 token，每个 token 对应一个向量。
      4:20 这些向量经过注意力块：向量之间互相交流，更新彼此的含义。
      5:15 然后经过多层感知机块，每个向量各自并行地经过同样的运算。
      6:10 如此反复，最后用最后一个向量算出下一个 token 的概率分布。
      `,
    ),
    S(
      "g5-03",
      "7:20",
      "12:27",
      {
        title: "深度学习的前提",
        gist: "模型的行为由大量可调权重决定，几乎所有计算都是矩阵乘向量。",
        concepts: [],
        relevance: "aside",
        approach: "直觉",
        depth: 1,
        frame: { k: "title", text: "Weights", sub: "matrix × vector" },
      },
      `
      8:00 深度学习的核心是：用数据去调整大量参数，而这些参数大多以矩阵的形式出现。
      `,
    ),
    S(
      "g5-04",
      "12:27",
      "18:25",
      {
        title: "词嵌入：方向即含义",
        gist: "嵌入矩阵把每个 token 映射为 12288 维向量；方向编码语义，比如 king − man + woman ≈ queen。",
        concepts: ["embed"],
        relevance: "core",
        approach: "直觉",
        depth: 3,
        analogy: "king − man + woman ≈ queen：方向本身编码了语义",
        frame: {
          k: "vectors",
          arrows: [
            { a: 20, len: 0.86, label: "king" },
            { a: 48, len: 0.84, label: "queen", hl: true },
            { a: 128, len: 0.6, label: "man" },
            { a: 156, len: 0.58, label: "woman" },
          ],
          caption: "king − man + woman ≈ queen",
        },
      },
      `
      12:30 第一个矩阵是嵌入矩阵，词表里每个 token 都有一列。GPT-3 的词表约有 5 万个 token。
      13:40 每个嵌入是 12288 维的向量。训练中，模型会让空间里的方向带上语义。
      15:20 经典的例子：king 的向量减去 man，再加上 woman，最接近的向量是 queen。
      17:05 点积可以衡量两个向量是否对齐：方向相近时为正，垂直时为零。
      `,
    ),
    S(
      "g5-05",
      "18:25",
      "20:22",
      {
        title: "超越单词：吸收上下文",
        gist: "嵌入不只编码单个词，还会在网络中吸收上下文；上下文长度 2048 限制了能参考的文字。",
        concepts: ["why", "embed"],
        relevance: "core",
        approach: "直觉",
        depth: 2,
        frame: {
          k: "words",
          words: ["…", "the", "king", "of", "Scotland"],
          hl: [2],
          links: [[4, 2]],
          caption: "向量吸收上下文",
        },
      },
      `
      18:30 这些向量不只表示单个词，随着网络层层处理，它们会吸收上下文的含义。
      19:30 GPT-3 的上下文长度是 2048，这限制了预测下一个词时能参考多少文字。
      `,
    ),
    S(
      "g5-06",
      "20:22",
      "22:22",
      {
        title: "反嵌入",
        gist: "最后用反嵌入矩阵把最后一个向量映射成词表上每个 token 的分数（logits）。",
        concepts: ["embed"],
        relevance: "related",
        approach: "直觉",
        depth: 1,
        frame: { k: "blocks", layers: ["最后一个向量", "Unembedding", "logits"], hl: [1], caption: "反嵌入" },
      },
      `
      20:30 最后一步，用反嵌入矩阵把最后一个向量映射成词表里每个 token 的一个分数。
      `,
    ),
    S(
      "g5-07",
      "22:22",
      "26:03",
      {
        title: "Softmax 与温度",
        gist: "softmax 把任意分数变成概率分布；温度 T 控制分布的尖锐程度。",
        concepts: ["score"],
        relevance: "core",
        approach: "直觉",
        depth: 3,
        analogy: "温度越高分布越平，越低越接近只选最大值",
        frame: { k: "bars", labels: ["T=0.3", "T=1", "T=3"], vals: [0.92, 0.55, 0.3], caption: "最大项的概率随温度变化" },
      },
      `
      22:25 softmax 把一串任意的数变成合法的概率分布：每个值在 0 到 1 之间，总和为 1。
      23:30 最大的值会接近 1，其他值被压得很小，但它比直接取最大值更“柔和”。
      24:40 如果在指数里除以一个温度 T：T 大时分布更均匀，T 小时更接近只选最大值。
      `,
    ),
    S(
      "g5-08",
      "26:03",
      "27:14",
      {
        title: "下一章：注意力",
        gist: "预告下一章深入注意力模块。",
        concepts: [],
        relevance: "aside",
        approach: "直觉",
        depth: 1,
        frame: { k: "title", text: "Up next", sub: "Attention" },
      },
      `
      26:10 下一章我们会深入注意力模块，它是 Transformer 的核心。
      `,
    ),
  ],
})
