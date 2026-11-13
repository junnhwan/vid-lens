/**
 * Hand-written answer fragments. Each part names the videos it relies on; the
 * engine drops parts whose videos are not ready or not in the asking scope, so
 * an answer never cites a source the user did not select.
 */

export interface AnswerPart {
  needs?: string[]
  text: string
}

export interface CuratedAnswer {
  id: string
  test: RegExp
  not?: RegExp
  concepts: string[]
  parts: AnswerPart[]
  missing?: Record<string, string>
  gap?: { unlessReady: string[]; text: string }
  followups: string[]
}

const ATT = "v-3b1b-attn"
const GPT = "v-karpathy-gpt"
const SQ = "v-statquest"
const HY1 = "v-hungyi-sa1"
const G5 = "v-3b1b-gpt"
const HY2 = "v-hungyi-sa2"
const LLAMA = "v-umar-llama"
const ROPE = "v-enlp-rope"
const AIAYN = "v-yannic-aiayn"

export const CURATED_ANSWERS: CuratedAnswer[] = [
  {
    id: "temperature",
    test: /温度/,
    concepts: ["scale", "score"],
    parts: [
      {
        needs: [G5],
        text: "**可以这样类比**：3B1B 第 5 章说，softmax 里除以温度 T，T 大时分布更平，T 小时更接近只选最大值 [[g5-07@24:40]]。",
      },
      {
        needs: [GPT],
        text: "除以 √dₖ 在形式上就像把温度固定为 √dₖ：它抵消了点积方差随维度增长的效应 [[gpt-10@1:18:05]]。",
      },
      {
        needs: [G5, GPT],
        text: "不过两者的用途不同：温度常用来在采样时调节随机性，√dₖ 是注意力里固定的缩放。这一层对比是根据两段讲解推断的，视频里并没有直接比较。",
      },
    ],
    gap: {
      unlessReady: [G5],
      text: "讲 softmax 温度的 3B1B 第 5 章还没准备好或未选入提问范围，暂时只能从缩放这一侧回答。",
    },
    followups: ["因果掩码是怎么实现的？", "多头注意力比单头好在哪里？"],
  },
  {
    id: "no-scale",
    test: /不缩放|不除|会变成什么|one-?hot|太尖|饱和/i,
    concepts: ["scale", "score"],
    parts: [
      {
        needs: [GPT],
        text: "会变得**很尖**：Karpathy 演示了不缩放时点积的方差约为 head_size [[gpt-10@1:17:35]]，这些较大的数送进 softmax 后会收敛成 one-hot——每个位置几乎只从一个位置获取信息。他特别强调，尤其在初始化时，权重需要保持比较分散 [[gpt-10@1:18:35]]。",
      },
      {
        needs: [G5],
        text: "3B1B 第 5 章的温度是同一现象的另一面：T 越小，分布越接近只选最大值 [[g5-07@24:40]]。",
      },
      {
        needs: [SQ],
        text: "StatQuest 的例子里，Let's 对自己的权重几乎是 100%、对 go 几乎是 0 [[sq-05@17:55]]，能直观感受到 softmax 放大差距的效果——不过那个例子维度很小，并没有讨论缩放。",
      },
    ],
    followups: ["缩放和 softmax 的温度是一回事吗？", "因果掩码是怎么实现的？"],
  },
  {
    id: "value",
    test: /value|值向量|wv|w_v|单独一个矩阵/i,
    not: /对比|比较|讲法|分别是什么/,
    concepts: ["qkv"],
    parts: [
      {
        needs: [GPT],
        text: "Karpathy 的说法最直接：x 可以看作 token 的**私有信息**，value 才是它**对外交流的内容** [[gpt-08@1:09:50]]。单独一个矩阵，让模型自己学“被关注时交出什么”，而不是原样交出自己。",
      },
      {
        needs: [ATT],
        text: "3B1B 的角度：值向量是要加到别的词上的**变化量** [[att-07@14:20]]。它和负责“匹配”的键分开——匹配得上，不等于要传的内容也一样。实践中这个矩阵还被拆成两个低秩矩阵来节省参数 [[att-08@16:30]]。",
      },
      { needs: [HY1], text: "李宏毅的推导里，vⁱ = Wv aⁱ 与 q、k 并列，三组参数各自学习 [[hy1-07@22:30]]。" },
      { needs: [SQ], text: "StatQuest 用第三组权重算出 Value，再按 softmax 的百分比混合 [[sq-05@18:50]]。" },
    ],
    followups: ["多头注意力比单头好在哪里？", "因果掩码是怎么实现的？"],
  },
  {
    id: "scale",
    test: /√|根号|缩放|除以|sqrt|scale|d_?k/i,
    concepts: ["scale"],
    parts: [
      { text: "**一句话**：点积的数值会随维度变大，除以 √dₖ 是为了让 softmax 的输入保持在合适的尺度。" },
      {
        needs: [GPT],
        text: "**Karpathy 的实验最直接**：q、k 都是单位方差时，点积的方差约等于 head_size [[gpt-10@1:17:35]]；乘上 head_size 的 −1/2 次方之后，方差回到 1 左右 [[gpt-10@1:18:05]]。如果不缩放，softmax 会收敛成 one-hot，每个位置只从一个位置获取信息 [[gpt-10@1:18:35]]。",
      },
      { needs: [ATT], text: "3B1B 在写出完整公式时一笔带过，给出的理由是“数值稳定” [[att-04@10:38]]。" },
      { needs: [SQ], text: "StatQuest 在片尾提到原论文会做这一步，但示例计算里并没有缩放 [[sq-11@34:55]]。" },
      {
        needs: [G5],
        text: "可以和 3B1B 第 5 章的 softmax 温度对照着看：温度越低，分布越接近只选最大值 [[g5-07@24:40]]；没有缩放的大分数，效果与此类似。",
      },
      { needs: [AIAYN], text: "论文原文给出的理由是：dₖ 很大时点积变大，会把 softmax 推到梯度极小的区域 [[aiayn-03@14:20]]。" },
    ],
    missing: { [GPT]: "未选入的 Karpathy 用实验讲清了这一点，建议把它加入提问范围。" },
    gap: {
      unlessReady: [AIAYN],
      text: "资料里没有视频讲原论文自己给出的理由。想核对原始出处，可以看看「发现」里的论文精读推荐。",
    },
    followups: ["不缩放的话 softmax 会变成什么样？", "缩放和 softmax 的温度是一回事吗？", "因果掩码是怎么实现的？"],
  },
  {
    id: "mask",
    test: /掩码|mask|因果|看不到后面|未来的词/i,
    concepts: ["mask"],
    parts: [
      { text: "**因果掩码保证“后面的词不能影响前面的词”。**" },
      {
        needs: [ATT],
        text: "3B1B 讲了为什么：训练时模型同时用每个前缀预测下一个词，如果后面的词能影响前面，就等于泄露了答案 [[att-05@11:40]]。做法是在 softmax 之前把这些格子设为负无穷，softmax 之后它们变成 0 [[att-05@12:02]]。",
      },
      {
        needs: [GPT],
        text: "Karpathy 给出了写法：用 torch.tril 构造下三角，把上三角 masked_fill 成 −inf，再做 softmax [[gpt-06@54:46]]——“负无穷就是在说：未来的 token 不允许和我交流” [[gpt-06@57:30]]。删掉这一行，就得到编码器块 [[gpt-09@1:14:20]]。",
      },
      { needs: [LLAMA], text: "推理时配合 KV Cache，每一步只需为最新的 token 计算注意力 [[llama-05@40:30]]。" },
    ],
    missing: {
      [GPT]: "未选入的 Karpathy 给出了 tril + masked_fill 的具体写法。",
      [ATT]: "未选入的 3B1B·6 解释了训练时为什么必须掩码。",
    },
    followups: ["编码器为什么不需要掩码？", "多头注意力比单头好在哪里？", "为什么要除以 √dₖ？"],
  },
  {
    id: "multi",
    test: /多头|multi.?head|注意力头/i,
    not: /重复|冗余|一样的东西/,
    concepts: ["multi"],
    parts: [
      {
        needs: [ATT],
        text: "**3B1B**：GPT-3 每个块有 96 个头，各有独立的 Q/K/V [[att-10@19:55]]，学到不同的“注意”方式——有的看形容词，有的找代词指代的对象 [[att-10@20:40]]；所有头的变化量加在一起 [[att-10@21:30]]。",
      },
      {
        needs: [GPT],
        text: "**Karpathy**：多头就是并行运行多个注意力再拼接 [[gpt-12@1:22:03]]；4 个 8 维的头让验证损失从 2.4 降到 2.28 [[gpt-12@1:24:05]]，因为 token 之间要交流的东西很多，独立的通道能分别收集 [[gpt-12@1:23:30]]。",
      },
      { needs: [SQ], text: "**StatQuest** 只用一组注意力权重做演示，并提到原论文用了 8 组 [[sq-06@23:05]]。" },
      { needs: [HY2], text: "**李宏毅（下）**：“相关”有很多种，于是用不同的 q 负责不同种类的相关性 [[hy2-02@8:45]]。" },
      { text: "共识是：**一个头只能学一种“相关”，多个头让模型同时关注多种关系。**" },
      {
        needs: [ATT, GPT],
        text: "一个容易困惑的细节：3B1B 说各头的结果“相加”，Karpathy 写的是“拼接再投影”。3B1B 在讲输出矩阵时说明了这只是写法不同 [[att-11@22:19]]。",
      },
    ],
    missing: { [ATT]: "未选入的 3B1B·6 解释了不同的头分别关注什么。" },
    gap: {
      unlessReady: [HY2],
      text: "李宏毅的下集（尚未加入）按公开简介会讲多头注意力，可以在「发现」中查看。",
    },
    followups: ["多头之间会学到重复的东西吗？", "位置编码为什么用正弦函数？", "Value 为什么要单独一个矩阵？"],
  },
  {
    id: "pos",
    test: /位置|positional|正弦|词序|顺序/i,
    not: /rope|旋转|rotary|相对位置/i,
    concepts: ["pos"],
    parts: [
      {
        needs: [GPT],
        text: "注意力本身没有空间的概念，它作用在一组向量上 [[gpt-09@1:12:50]]，所以必须额外把位置信息加进去。",
      },
      {
        needs: [SQ],
        text: "**正弦位置编码**（StatQuest）：每个维度对应一条频率不同的正弦或余弦曲线，按位置取值加到嵌入上 [[sq-03@8:30]]；因为频率各不相同，每个位置都得到独一无二的一组值 [[sq-03@12:20]]。",
      },
      {
        needs: [GPT],
        text: "**可学习的位置表**（Karpathy）：再加一张 position_embedding_table，x = tok_emb + pos_emb [[gpt-07@1:00:45]]。",
      },
      { needs: [HY2], text: "李宏毅（下）指出位置向量可以人工设计，也可以学出来，这仍是研究问题 [[hy2-03@17:50]]。" },
      { needs: [AIAYN], text: "论文作者猜测，正弦函数能让模型更容易学到相对位置的关系 [[aiayn-04@21:10]]。" },
      { needs: [LLAMA], text: "现代模型改用 RoPE：在 Q、K 上按位置旋转，使点积只依赖相对距离 [[llama-03@28:10]]。" },
      { needs: [ROPE], text: "Efficient NLP 的直观解释：两个词一起平移时夹角不变，所以点积只取决于距离 [[rope-03@6:50]]。" },
    ],
    gap: {
      unlessReady: [LLAMA, ROPE],
      text: "资料里还没有视频讲现代模型常用的旋转位置编码（RoPE）。你在笔记里也记下了这个疑问，「发现」里有两条推荐。",
    },
    followups: ["RoPE 和正弦位置编码有什么区别？", "残差连接起什么作用？", "多头注意力比单头好在哪里？"],
  },
]

/** Extra comparison rows and synthesis for the concept lens. */
export interface CuratedCompare {
  conceptId: string
  rows?: { label: string; cells: Record<string, string> }[]
  synthesis: AnswerPart[]
}

export const CURATED_COMPARE: CuratedCompare[] = [
  {
    conceptId: "qkv",
    rows: [
      {
        label: "Value 怎么讲",
        cells: {
          [ATT]: "值向量是要加到名词上的“变化量” [[att-07@14:20]]",
          [GPT]: "x 是私有信息，value 才是对外交流的内容 [[gpt-08@1:09:50]]",
          [SQ]: "按 softmax 的百分比缩放各词的 Value 再相加 [[sq-05@19:40]]",
          [HY1]: "b¹ = Σ α′₁,ᵢ vⁱ，关联越强越接近它的 v [[hy1-07@23:45]]",
          [HY2]: "O = V A′，一次矩阵乘法算完 [[hy2-01@5:10]]",
          [AIAYN]: "取回与最匹配的 key 对应的 value [[aiayn-02@12:00]]",
        },
      },
    ],
    synthesis: [
      {
        needs: [GPT, ATT],
        text: "**它们描述的是同一件事的不同侧面**：Q 和 K 决定“听谁的”，V 决定“听到什么”。Karpathy 那句“我在找什么 / 我有什么 / 我告诉你什么” [[gpt-08@1:03:40]] 配上 3B1B 的几何图景 [[att-03@7:38]] 最好记。",
      },
      { needs: [SQ], text: "想确认数字是怎么来的，就看 StatQuest 把一次点积和 softmax 完整算出来 [[sq-04@16:00]]。" },
      { needs: [HY1], text: "李宏毅的 α、α′、b 符号 [[hy1-07@22:30]] 与论文公式一一对应，适合最后用来统一记号。" },
    ],
  },
  {
    conceptId: "scale",
    synthesis: [
      {
        needs: [GPT],
        text: "**讲清“为什么”的只有 Karpathy**：他用随机张量演示点积方差随 head_size 增长 [[gpt-10@1:17:35]]，缩放之后回到 1 [[gpt-10@1:18:05]]。其余视频大多只在写公式时提到这一步。",
      },
      { needs: [AIAYN], text: "论文原文的解释落在梯度上 [[aiayn-03@14:20]]，可以和 Karpathy 的“one-hot”说法互相印证。" },
    ],
  },
  {
    conceptId: "mask",
    synthesis: [
      {
        needs: [ATT, GPT],
        text: "3B1B 解释了**为什么**要掩码（每个前缀都在预测下一个词，不能偷看答案）[[att-05@11:40]]，Karpathy 给出了**怎么写**（tril + masked_fill(−inf) + softmax）[[gpt-06@54:46]]。两段连着看，正好是一次完整的“为什么 → 怎么做”。",
      },
    ],
  },
  {
    conceptId: "multi",
    synthesis: [
      {
        needs: [ATT, GPT],
        text: "两种讲法互为补充：3B1B 强调**每个头关注不同的关系** [[att-10@20:40]]，Karpathy 用实验说明**多个小头胜过一个大头** [[gpt-12@1:24:05]]。两者对输出的写法不同——相加 vs. 拼接再投影——3B1B 在“输出矩阵”一节说明了二者等价 [[att-11@22:19]]。",
      },
    ],
  },
  {
    conceptId: "pos",
    synthesis: [
      {
        needs: [SQ, GPT],
        text: "资料里有两种做法：StatQuest 的**固定正弦曲线** [[sq-03@8:30]] 和 Karpathy 的**可学习位置表** [[gpt-07@1:00:45]]，二者都是把位置向量**加**到词嵌入上。",
      },
      { needs: [LLAMA], text: "RoPE 则不加在嵌入上，而是在注意力里旋转 Q 与 K [[llama-03@34:50]]。" },
    ],
  },
]
