import { S, chapters, video } from "../build"

export const statquestTransformer = video({
  id: "v-statquest",
  youtubeId: "zxQyTK8quyY",
  title: "Transformer Neural Networks, ChatGPT's foundation, Clearly Explained!!!",
  titleZh: "Transformer 神经网络，讲得明明白白",
  channel: "StatQuest with Josh Starmer",
  short: "StatQuest",
  duration: "36:15",
  lang: "en",
  published: "2023-07-23",
  description:
    "以把英文翻译成西班牙语为例，一步一步讲解 Transformer：词嵌入、位置编码、自注意力、编码器–解码器注意力与残差连接。",
  chapters: chapters(`
    0:00 Awesome song and introduction
    1:26 Word Embedding
    7:30 Positional Encoding
    12:55 Self-Attention
    23:37 Encoder and Decoder defined
    23:53 Decoder Word Embedding
    25:08 Decoder Positional Encoding
    25:50 Transformers were designed for parallel computing
    27:13 Decoder Self-Attention
    27:59 Encoder-Decoder Attention
    31:19 Decoding numbers into words
    32:23 Decoding the second token
    34:13 Extra stuff you can add to a Transformer
  `),
  preferredHue: "jade",
  style: "whiteboard",
  cover: { k: "title", text: "Transformers!!!", sub: "Clearly Explained" },
  angle: "数值走查",
  angleDesc: "用 “Let's go → Vamos” 把每一步都算出具体数字，节奏慢、零基础友好。",
  fitFor: "想确认每一步到底算了什么",
  gist: "以英译西为例，从词嵌入、位置编码到自注意力与编码器–解码器注意力，每一步都给出数字。",
  contribution: "",
  segments: [
    S(
      "sq-01",
      "0:00",
      "1:26",
      {
        title: "开场：Let's go → Vamos",
        gist: "用把 Let's go 翻译成西班牙语 Vamos 的任务贯穿全片。",
        concepts: ["why"],
        relevance: "related",
        approach: "数值",
        depth: 1,
        frame: { k: "title", text: "Let's go → Vamos", sub: "StatQuest!" },
      },
      `
      0:35 这期我们要讲 Transformer，并用它把英文 Let's go 翻译成西班牙语 Vamos。
      1:05 我们会一步一步，把所有数字都算出来。BAM！
      `,
    ),
    S(
      "sq-02",
      "1:26",
      "7:30",
      {
        title: "词嵌入：把词变成数字",
        gist: "用一个简单的小网络给每个词生成两个数字；同一套权重用于每一个词。",
        concepts: ["embed"],
        relevance: "core",
        approach: "数值",
        depth: 2,
        analogy: "一个简单的小网络，把每个词变成一组数字",
        frame: {
          k: "numbers",
          rows: [
            { label: "Let's", vals: ["1.87", "0.09"] },
            { label: "go", vals: ["−0.78", "0.27"] },
          ],
          op: "词 → 权重 → 数字",
          caption: "Word Embedding",
        },
      },
      `
      1:30 神经网络只处理数字，所以第一步是把词变成数字。
      2:40 词嵌入就是一个简单的网络：每个词对应一个输入，连到若干个激活函数上。
      4:15 Let's 经过这些权重，得到 1.87 和 0.09 这样一组数字。
      5:50 同一套权重会用在每个词上，这样不管句子多长都能处理。
      `,
    ),
    S(
      "sq-03",
      "7:30",
      "12:55",
      {
        title: "位置编码：正弦与余弦的波",
        gist: "从一组频率递减的正弦、余弦曲线上，按位置取值加到词嵌入上，让模型分辨词序。",
        concepts: ["pos"],
        relevance: "core",
        approach: "数值",
        depth: 3,
        analogy: "每个嵌入维度对应一条不同频率的波，位置就是在波上取值",
        frame: { k: "waves", marks: [1, 2, 3], caption: "Positional Encoding" },
      },
      `
      7:34 词序很重要：Squatch eats pizza 和 Pizza eats Squatch 的意思完全不同。
      8:30 位置编码用一组正弦和余弦曲线：第一维用频率最高的那条，后面的维度越来越平缓。
      9:45 第一个词取每条曲线在位置 1 的值，第二个词取位置 2 的值，以此类推。
      11:00 把这些位置值加到词嵌入上，同一个词放在不同位置，就有了不同的数字。
      12:20 因为曲线的频率各不相同，每个位置都会得到独一无二的一组值。
      `,
    ),
    S(
      "sq-04",
      "12:55",
      "17:50",
      {
        title: "自注意力：算出相似度",
        gist: "每个词由三组权重算出 Query、Key、Value；Query 与所有 Key 做点积得到相似度，再送进 softmax。",
        concepts: ["qkv", "score"],
        relevance: "core",
        approach: "数值",
        depth: 3,
        analogy: "it 指的是 pizza 还是 oven？用点积给相似度打分",
        frame: {
          k: "numbers",
          rows: [
            { label: "Q·K(Let's)", vals: ["11.7"] },
            { label: "Q·K(go)", vals: ["−2.6"] },
          ],
          op: "Query · Key",
          caption: "Self-Attention",
        },
      },
      `
      13:00 看这个句子：The pizza came out of the oven and it tasted good。这里的 it 指的是 pizza。
      14:20 自注意力先给每个词算一个 Query：用位置编码后的数字乘一组权重。
      15:10 再用另一组权重，给每个词算出 Key。
      16:00 把 Let's 的 Query 分别和每个词的 Key 做点积：得到 11.7 和 −2.6，数值越大越相似。
      17:10 然后把这些相似度送进 softmax，变成 0 到 1 之间、加起来为 1 的数。
      `,
    ),
    S(
      "sq-05",
      "17:50",
      "21:40",
      {
        title: "用 softmax 权重混合 Value",
        gist: "Let's 对自己的权重约为 1、对 go 约为 0；按权重缩放各词的 Value 再相加，就是自注意力的输出。",
        concepts: ["qkv", "score"],
        relevance: "core",
        approach: "数值",
        depth: 3,
        frame: {
          k: "numbers",
          rows: [
            { label: "softmax", vals: ["1.0", "0.0"] },
            { label: "× Value", vals: ["2.53", "−1.26"] },
          ],
          op: "Σ 权重 × Value",
          caption: "Self-Attention Values",
          bam: true,
        },
      },
      `
      17:55 softmax 的输出告诉我们：编码 Let's 时，应该用 100% 的 Let's 本身，0% 的 go。
      18:50 接着用第三组权重，算出每个词的 Value。
      19:40 按 softmax 给出的百分比缩放这些 Value，再加起来，就是 Let's 的自注意力值。
      20:50 所有词共用同一组 Query、Key、Value 权重，所以可以同时并行计算。
      `,
    ),
    S(
      "sq-06",
      "21:40",
      "23:37",
      {
        title: "残差连接，以及多组注意力",
        gist: "把位置编码后的值加到自注意力输出上（残差连接），让自注意力专注于词间关系；原论文用了 8 组注意力。",
        concepts: ["resid", "multi"],
        relevance: "related",
        approach: "数值",
        depth: 2,
        frame: {
          k: "blocks",
          layers: ["Word Embedding", "+ Positional Encoding", "Self-Attention", "+ Residual"],
          hl: [3],
          caption: "Encoder",
        },
      },
      `
      21:45 最后，把位置编码后的值加到自注意力的输出上，这叫残差连接。
      22:30 这样自注意力层就不必同时保留词嵌入和位置信息，只需要专注于建立词与词之间的关系。
      23:05 我们只用了一组自注意力权重；原论文堆了 8 组，称为多头注意力。
      `,
    ),
    S(
      "sq-07",
      "23:37",
      "27:13",
      {
        title: "解码器：同样的嵌入与位置编码",
        gist: "解码器从 <EOS> 开始，用自己的词嵌入和同样的位置编码；整套计算都可以并行。",
        concepts: ["embed", "pos"],
        relevance: "related",
        approach: "数值",
        depth: 1,
        frame: { k: "blocks", layers: ["<EOS>", "Embedding", "Positional Encoding"], caption: "Decoder" },
      },
      `
      23:40 编码器的部分完成了，接下来是解码器，它从 <EOS> 这个特殊 token 开始。
      25:55 Transformer 的设计让这些计算可以同时进行，非常适合在 GPU 上并行。
      `,
    ),
    S(
      "sq-08",
      "27:13",
      "27:59",
      {
        title: "解码器自注意力",
        gist: "解码器对已经生成的输出词做自注意力，算法和编码器一样。",
        concepts: ["qkv"],
        relevance: "related",
        approach: "数值",
        depth: 1,
        frame: { k: "words", words: ["<EOS>", "vamos"], hl: [1], links: [[0, 1]], caption: "Decoder Self-Attention" },
      },
      `
      27:16 解码器也有自注意力，用来记录输出句子里词与词之间的关系。
      `,
    ),
    S(
      "sq-09",
      "27:59",
      "31:19",
      {
        title: "编码器–解码器注意力",
        gist: "解码器用 Query 去和编码器各词的 Key 比较，按 softmax 权重取编码器的 Value，保证翻译时不丢掉关键输入词。",
        concepts: ["cross", "qkv"],
        relevance: "core",
        approach: "数值",
        depth: 3,
        analogy: "翻译时不能把 Don't 弄丢",
        frame: {
          k: "words",
          words: ["Let's", "go", "→", "<EOS>"],
          hl: [3],
          links: [
            [0, 3],
            [1, 3],
          ],
          caption: "Encoder-Decoder Attention",
        },
      },
      `
      28:02 翻译时最重要的是保持输入和输出之间的关系，比如不能把 Don't eat the delicious pizza 里的 Don't 弄丢。
      29:05 编码器–解码器注意力：用解码器的 Query 去和编码器每个词的 Key 求相似度。
      30:10 softmax 之后，按百分比给编码器各词的 Value 加权并相加。
      30:55 这里的 Query、Key、Value 权重和自注意力那组不同，但同样在所有位置共享。
      `,
    ),
    S(
      "sq-10",
      "31:19",
      "34:13",
      {
        title: "把数字解码成词",
        gist: "全连接层加 softmax 从西语词表里选出 vamos，再生成 <EOS> 结束。",
        concepts: [],
        relevance: "aside",
        approach: "数值",
        depth: 1,
        frame: { k: "bars", labels: ["ir", "vamos", "y", "<EOS>"], vals: [0.05, 0.86, 0.04, 0.05], caption: "softmax → vamos" },
      },
      `
      31:25 最后用一个全连接层和 softmax，从西班牙语词表中选出下一个词：vamos。BAM！
      `,
    ),
    S(
      "sq-11",
      "34:13",
      "36:15",
      {
        title: "还可以加的东西",
        gist: "真实 Transformer 还会做层归一化、点积缩放，并使用更多层与更多组注意力。",
        concepts: ["resid", "multi", "scale"],
        relevance: "related",
        approach: "数值",
        depth: 1,
        frame: {
          k: "slide",
          title: "Extra stuff",
          lines: ["• normalize values after each step", "• scale the dot products", "• more layers, more heads"],
        },
      },
      `
      34:20 为了让这个例子能算得清楚，我省略了一些东西。
      34:55 比如每一步之后归一化数值；原论文在点积之后，还会除以每个 token 嵌入维数的平方根。
      35:30 实际的 Transformer 会用更多层、更多组注意力权重，以及更大的嵌入。
      `,
    ),
  ],
})
