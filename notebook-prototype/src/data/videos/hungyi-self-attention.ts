import { S, video } from "../build"

export const hungyiSelfAttention1 = video({
  id: "v-hungyi-sa1",
  youtubeId: "hYdO9CscNes",
  title: "【機器學習2021】自注意力機制 (Self-attention) (上)",
  titleZh: "自注意力机制（上）",
  channel: "Hung-yi Lee",
  short: "李宏毅·上",
  duration: "28:18",
  lang: "zh",
  published: "2021-03-12",
  description: "机器学习 2021 课程：当输入是一组向量时，self-attention 如何考虑整个序列的信息。",
  chapters: [],
  preferredHue: "rose",
  style: "slides",
  cover: { k: "slide", title: "Self-attention (上)", formula: "α₁,ᵢ = q¹ · kⁱ" },
  angle: "中文推导",
  angleDesc: "从“输入是一组向量”的任务出发，用 α、b 等符号一步步推出计算过程。",
  fitFor: "用中文复盘、理清符号",
  gist: "从序列标注任务讲起，推导关联度 α 的计算、soft-max 归一化，以及 b¹ = Σα′v 的加权求和。",
  contribution: "",
  segments: [
    S(
      "hy1-01",
      "0:00",
      "6:10",
      {
        title: "输入是一组向量",
        gist: "文字、语音、图都可以看成长度不一的一组向量；one-hot 与 word embedding 的区别。",
        concepts: ["embed"],
        relevance: "related",
        approach: "推导",
        depth: 1,
        frame: {
          k: "slide",
          title: "Vector Set as Input",
          lines: ["• 文字：每个词汇一个向量", "• one-hot vs. word embedding", "• 声音讯号、图（graph）"],
        },
      },
      `
      0:40 到目前为止，我们的网络输入都是一个向量。如果输入是一排向量，而且长度会改变呢？
      2:10 比如文字：每个词汇用一个向量表示，一个句子就是长度不一的一组向量。
      3:30 最简单的表示是 one-hot，但它看不出词汇之间的关系，所以有了 word embedding。
      5:00 声音讯号、社交网络的图，也都可以看成一组向量。
      `,
    ),
    S(
      "hy1-02",
      "6:10",
      "9:20",
      {
        title: "输出的三种情况",
        gist: "每个向量一个标签、整个序列一个标签，或由模型自己决定输出长度（seq2seq）。",
        concepts: [],
        relevance: "aside",
        approach: "推导",
        depth: 1,
        frame: {
          k: "slide",
          title: "What is the output?",
          lines: ["• 每个向量一个 label（词性标注）", "• 整个序列一个 label（情感分析）", "• 机器自己决定（seq2seq）"],
        },
      },
      `
      6:20 输出有三种可能：每个向量都有一个标签，比如词性标注。
      7:40 或者整个序列只有一个标签，比如情感分析；又或者让机器自己决定输出几个标签。
      `,
    ),
    S(
      "hy1-03",
      "9:20",
      "13:10",
      {
        title: "I saw a saw：为什么要看上下文",
        gist: "全连接网络对两个 saw 的输出必然相同；开窗口受限于窗口长度，于是需要 self-attention。",
        concepts: ["why"],
        relevance: "core",
        approach: "推导",
        depth: 3,
        analogy: "两个 saw，一个是动词“看”，一个是名词“锯子”",
        frame: {
          k: "words",
          words: ["I", "saw", "a", "saw"],
          hl: [1, 3],
          links: [[1, 3]],
          caption: "动词 vs. 名词",
        },
      },
      `
      9:25 我们先看词性标注：I saw a saw。
      10:05 第一个 saw 是动词，第二个 saw 是名词。但对全连接网络来说，这两个输入一模一样。
      11:00 可以开一个窗口，把前后几个向量一起输入；但如果某个任务要考虑整个句子呢？
      12:20 窗口开到盖住整个句子，参数会非常多，还容易过拟合。所以我们需要 self-attention。
      `,
    ),
    S(
      "hy1-04",
      "13:10",
      "15:20",
      {
        title: "Self-attention 的架构",
        gist: "self-attention 读入整个序列、输出同样数量的向量，每个输出都考虑了全句；可与全连接层交替叠加。",
        concepts: ["why", "qkv"],
        relevance: "core",
        approach: "推导",
        depth: 2,
        frame: {
          k: "blocks",
          layers: ["a¹ a² a³ a⁴", "Self-attention", "FC", "Self-attention", "FC"],
          hl: [1, 3],
          caption: "可以交替使用很多次",
        },
      },
      `
      13:15 self-attention 会吃一整排向量，输出同样数量的向量，每一个都考虑了整个句子的信息。
      14:10 然后再把这些向量丢进全连接网络；self-attention 和全连接可以交替使用很多次。
      14:55 这个架构最知名的应用，就是 Transformer 这篇文章：Attention is all you need。
      `,
    ),
    S(
      "hy1-05",
      "15:20",
      "19:00",
      {
        title: "计算关联度 α",
        gist: "a¹ 乘 Wq 得到 q¹，其他向量乘 Wk 得到 kⁱ，q¹ 与 kⁱ 的内积就是关联度 α₁,ᵢ；也有加性等其他算法。",
        concepts: ["qkv", "score"],
        relevance: "core",
        approach: "推导",
        depth: 3,
        analogy: "每个向量拿着自己的 q，去和别人的 k 打分",
        frame: {
          k: "slide",
          title: "Dot-product",
          lines: ["q¹ = Wq a¹", "kⁱ = Wk aⁱ"],
          formula: "α₁,ᵢ = q¹ · kⁱ",
        },
      },
      `
      15:25 第一步，要找出这个序列里跟 a¹ 有关的向量。我们用一个数值 α 来表示关联的程度。
      16:20 最常用的方法是 dot-product：把 a¹ 乘上矩阵 Wq 得到 q，把 aⁱ 乘上 Wk 得到 k。
      17:15 q 叫 query，k 叫 key。q¹ 和 kⁱ 做内积，就得到 α₁,ᵢ，这个叫 attention score。
      18:20 也有其他算法，比如 additive；但今天的 Transformer 用的就是 dot-product。
      `,
    ),
    S(
      "hy1-06",
      "19:00",
      "21:30",
      {
        title: "Soft-max 归一化",
        gist: "q¹ 也和自己的 k¹ 算关联度；所有 α 经过 soft-max 得到 α′。不一定非要 soft-max，换成 ReLU 也可以。",
        concepts: ["score"],
        relevance: "core",
        approach: "推导",
        depth: 2,
        frame: {
          k: "slide",
          title: "Soft-max",
          lines: ["也可以用 ReLU，不一定要 soft-max"],
          formula: "α′₁,ᵢ = exp(α₁,ᵢ) / Σⱼ exp(α₁,ⱼ)",
        },
      },
      `
      19:05 q¹ 也要跟自己的 k¹ 算关联性，这一项其实也很重要。
      19:50 算出所有 α 之后，通过一个 soft-max，得到 α′。
      20:40 这里不一定要用 soft-max，有人用 ReLU，结果也不差。soft-max 只是最常见的选择。
      `,
    ),
    S(
      "hy1-07",
      "21:30",
      "25:40",
      {
        title: "根据 α′ 抽取信息：b¹",
        gist: "每个向量乘 Wv 得到 vⁱ，用 α′ 加权求和得到 b¹；关联度越大的向量，对 b¹ 的影响越大。",
        concepts: ["qkv", "score"],
        relevance: "core",
        approach: "推导",
        depth: 3,
        frame: {
          k: "slide",
          title: "Extract information",
          lines: ["vⁱ = Wv aⁱ", "α′ 越大，b¹ 越接近 vⁱ"],
          formula: "b¹ = Σᵢ α′₁,ᵢ vⁱ",
        },
      },
      `
      21:35 知道哪些向量跟 a¹ 最有关系之后，要根据 attention score 抽取重要的信息。
      22:30 把每个向量乘上 Wv 得到新的向量 vⁱ，然后用 α′ 当作权重做加权求和，就得到 b¹。
      23:45 如果某个向量跟 a¹ 的关联性很强，α′ 很大，b¹ 就会比较接近它的 v。
      `,
    ),
    S(
      "hy1-08",
      "25:40",
      "28:18",
      {
        title: "b¹ 到 bⁿ 可以同时算",
        gist: "b¹、b²…bⁿ 不需要依序产生，可以平行计算；下一讲从矩阵运算的角度再讲一次。",
        concepts: ["score"],
        relevance: "related",
        approach: "推导",
        depth: 2,
        frame: { k: "slide", title: "平行计算", lines: ["b¹ b² b³ b⁴ 同时被算出", "下一讲：矩阵的角度"] },
      },
      `
      25:45 b¹ 到 b⁴ 不需要一个一个依序产生，它们是同时被计算出来的。
      27:20 下一讲我们会从矩阵乘法的角度，再讲一次 self-attention 是怎么运作的。
      `,
    ),
  ],
})
