import { S, chapters, video } from "../build"

export const karpathyGPT = video({
  id: "v-karpathy-gpt",
  youtubeId: "kCc8FmEb1nY",
  title: "Let's build GPT: from scratch, in code, spelled out.",
  titleZh: "从零手写 GPT：代码逐行讲解",
  channel: "Andrej Karpathy",
  short: "Karpathy",
  duration: "1:56:20",
  lang: "en",
  published: "2023-01-17",
  description:
    "跟随论文 Attention is All You Need 与 OpenAI 的 GPT，在 tiny Shakespeare 数据集上从零构建一个生成式预训练 Transformer。",
  chapters: chapters(`
    0:00 intro: ChatGPT, Transformers, nanoGPT, Shakespeare
    7:52 reading and exploring the data
    9:28 tokenization, train/val split
    14:27 data loader: batches of chunks of data
    22:11 simplest baseline: bigram language model, loss, generation
    34:53 training the bigram model
    42:13 version 1: averaging past context with for loops
    47:11 the trick in self-attention: matrix multiply as weighted aggregation
    51:54 version 2: using matrix multiply
    54:42 version 3: adding softmax
    1:00:18 positional encoding
    1:02:00 THE CRUX OF THE VIDEO: version 4: self-attention
    1:11:38 note 1: attention as communication
    1:16:56 note 6: "scaled" self-attention. why divide by sqrt(head_size)
    1:19:11 inserting a single self-attention block to our network
    1:21:59 multi-headed self-attention
    1:24:25 feedforward layers of transformer block
    1:26:48 residual connections
    1:32:51 layernorm (and its relationship to our previous batchnorm)
    1:37:49 scaling up the model! creating a few variables. adding dropout
    1:42:39 encoder vs. decoder vs. both (?) Transformers
    1:46:22 super quick walkthrough of nanoGPT, batched multi-headed self-attention
    1:48:53 back to ChatGPT, GPT-3, pretraining vs. finetuning, RLHF
    1:54:32 conclusions
  `),
  preferredHue: "amber",
  style: "code",
  cover: {
    k: "code",
    file: "gpt.py",
    lines: [
      "wei = q @ k.transpose(-2, -1)",
      "wei = wei * head_size**-0.5",
      "wei = wei.masked_fill(tril == 0, -inf)",
      "wei = F.softmax(wei, dim=-1)",
      "out = wei @ v",
    ],
    hl: [0],
  },
  angle: "代码实现",
  angleDesc: "从“对过去求平均”一路改写到多头自注意力，每一步都能运行。",
  fitFor: "准备动手实现",
  gist: "用 PyTorch 在莎士比亚文本上从零训练小型 GPT，把自注意力拆成四个可运行的版本。",
  contribution: "",
  segments: [
    S("gpt-01", "0:00", "7:52", {
      title: "引言：ChatGPT 与 nanoGPT",
      gist: "介绍目标：在 tiny Shakespeare 上训练一个字符级的 GPT。",
      concepts: [],
      relevance: "aside",
      depth: 1,
      frame: { k: "title", text: "Let's build GPT", sub: "from scratch, in code" },
    }),
    S("gpt-02", "7:52", "22:11", {
      title: "数据、分词与批处理",
      gist: "读入文本、做字符级分词、切分训练/验证集，并按块组成 batch。",
      concepts: [],
      relevance: "aside",
      depth: 1,
      frame: {
        k: "code",
        file: "gpt.py",
        lines: [
          "chars = sorted(list(set(text)))",
          "stoi = { ch:i for i,ch in enumerate(chars) }",
          "encode = lambda s: [stoi[c] for c in s]",
          "data = torch.tensor(encode(text))",
        ],
        hl: [2],
      },
    }),
    S(
      "gpt-03",
      "22:11",
      "42:13",
      {
        title: "Bigram 基线模型",
        gist: "用 nn.Embedding 查表直接预测下一个字符：最简单的基线，token 之间完全不交流。",
        concepts: ["embed"],
        relevance: "related",
        approach: "代码",
        depth: 1,
        frame: {
          k: "code",
          file: "bigram.py",
          lines: [
            "class BigramLanguageModel(nn.Module):",
            "    def __init__(self, vocab_size):",
            "        self.token_embedding_table = \\",
            "            nn.Embedding(vocab_size, vocab_size)",
            "    def forward(self, idx):",
            "        logits = self.token_embedding_table(idx)",
          ],
          hl: [5],
        },
      },
      `
      22:30 我们从最简单的语言模型开始：bigram。
      23:40 token 嵌入表就是一个 nn.Embedding，每个 token 直接查出下一个 token 的 logits。
      33:10 这个模型的问题是：每个 token 完全不看上下文，只看它自己。
      `,
    ),
    S(
      "gpt-04",
      "42:13",
      "47:11",
      {
        title: "版本 1：对过去求平均",
        gist: "先用 for 循环让每个位置取前面所有位置的平均——最弱的一种“交流”。",
        concepts: ["why", "score"],
        relevance: "core",
        approach: "代码",
        depth: 2,
        analogy: "最弱的交流方式：把前面所有 token 平均一下",
        frame: {
          k: "code",
          file: "attention.ipynb",
          lines: [
            "xbow = torch.zeros((B, T, C))",
            "for b in range(B):",
            "    for t in range(T):",
            "        xprev = x[b, :t+1]  # (t, C)",
            "        xbow[b, t] = torch.mean(xprev, 0)",
          ],
          hl: [4],
        },
      },
      `
      42:20 现在我们希望 token 之间开始交流：第 5 个位置的 token 应该能看到第 1 到第 4 个。
      43:05 但信息只能从过去流向现在，不能从未来流过来，因为我们要预测的正是未来。
      44:12 最简单的交流方式，就是对前面所有 token 的向量求平均。
      45:30 这很弱，丢掉了大量空间排列的信息，不过先这样，之后我们会改进。
      `,
    ),
    S(
      "gpt-05",
      "47:11",
      "54:42",
      {
        title: "关键技巧：矩阵乘法即加权聚合",
        gist: "用下三角矩阵 tril 做一次矩阵乘法，就完成所有位置对过去的加权平均。",
        concepts: ["score", "mask"],
        relevance: "core",
        approach: "代码",
        depth: 3,
        frame: {
          k: "code",
          file: "attention.ipynb",
          lines: [
            "wei = torch.tril(torch.ones(T, T))",
            "wei = wei / wei.sum(1, keepdim=True)",
            "xbow2 = wei @ x  # (B,T,T) @ (B,T,C)",
            "torch.allclose(xbow, xbow2)",
          ],
          hl: [0, 2],
          out: ["True"],
        },
      },
      `
      47:15 自注意力里有一个数学技巧：可以用矩阵乘法高效地完成这种加权聚合。
      48:40 用 torch.tril 构造一个下三角的全 1 矩阵，再按行归一化。
      50:20 拿它去乘 x，每一行就是对过去位置的平均——不再需要循环。
      52:30 下三角的结构保证了每个位置只看得到自己和过去。
      `,
    ),
    S(
      "gpt-06",
      "54:42",
      "58:26",
      {
        title: "版本 3：加上 softmax 与掩码",
        gist: "把未来位置填成 −inf 再做 softmax，得到同样的下三角权重；这也是之后“数据决定权重”的接口。",
        concepts: ["mask", "score"],
        relevance: "core",
        approach: "代码",
        depth: 3,
        analogy: "−∞ 的位置等于“不允许和我交流”",
        frame: {
          k: "code",
          file: "attention.ipynb",
          lines: [
            "tril = torch.tril(torch.ones(T, T))",
            "wei = torch.zeros((T, T))",
            "wei = wei.masked_fill(tril == 0, float('-inf'))",
            "wei = F.softmax(wei, dim=-1)",
            "xbow3 = wei @ x",
          ],
          hl: [2, 3],
        },
      },
      `
      54:46 第三种写法：先把权重初始化为 0，再用 masked_fill 把未来的位置填成负无穷。
      55:40 然后沿最后一维做 softmax：负无穷变成 0，结果和刚才的平均矩阵完全一样。
      56:35 这样写的好处是，这些权重以后不再是常数，而是由数据决定的“亲和度”。
      57:30 负无穷就是在说：未来的 token 不允许和我交流。
      `,
    ),
    S(
      "gpt-07",
      "58:26",
      "1:02:00",
      {
        title: "位置嵌入表",
        gist: "除了 token 嵌入，再加一张可学习的位置嵌入表，两者相加作为输入。",
        concepts: ["pos", "embed"],
        relevance: "core",
        approach: "代码",
        depth: 2,
        frame: {
          k: "code",
          file: "gpt.py",
          lines: [
            "tok_emb = self.token_embedding_table(idx)  # (B,T,C)",
            "pos_emb = self.position_embedding_table(",
            "    torch.arange(T))  # (T,C)",
            "x = tok_emb + pos_emb  # (B,T,C)",
          ],
          hl: [3],
        },
      },
      `
      1:00:20 目前我们只编码了 token 是什么，还没有编码它在哪里。
      1:00:45 所以再加一张位置嵌入表 position_embedding_table：从 0 到 block_size−1 的每个位置都有一个向量。
      1:01:30 x = tok_emb + pos_emb，现在 x 同时包含了身份和位置的信息。
      `,
    ),
    S(
      "gpt-08",
      "1:02:00",
      "1:11:38",
      {
        title: "核心：版本 4 自注意力",
        gist: "每个 token 发出 query 和 key，点积得到由数据决定的亲和度，再对 value 加权聚合——一个注意力头就写好了。",
        concepts: ["qkv", "score", "mask"],
        relevance: "core",
        approach: "代码",
        depth: 3,
        analogy: "Query 是“我在找什么”，Key 是“我有什么”，Value 是“如果你对我感兴趣，我告诉你什么”",
        frame: {
          k: "code",
          file: "gpt.py",
          lines: [
            "key   = nn.Linear(C, head_size, bias=False)",
            "query = nn.Linear(C, head_size, bias=False)",
            "value = nn.Linear(C, head_size, bias=False)",
            "k, q = key(x), query(x)        # (B,T,16)",
            "wei = q @ k.transpose(-2, -1)  # (B,T,T)",
            "wei = wei.masked_fill(tril == 0, float('-inf'))",
            "wei = F.softmax(wei, dim=-1)",
            "out = wei @ value(x)",
          ],
          hl: [4, 7],
        },
      },
      `
      1:02:05 这是整个视频最关键的部分：我们要实现单个自注意力头。
      1:03:10 每个 token 会发出两个向量：query 和 key。
      1:03:40 query 大致是“我在找什么”，key 是“我包含什么”。
      1:04:30 亲和度就是 query 和 key 的点积：如果两者对齐，这两个 token 之间就会有很强的交互。
      1:07:20 然后我们不直接聚合 x，而是聚合 value：value 是“如果你觉得我有意思，我要告诉你的东西”。
      1:09:50 x 可以看作这个 token 的私有信息，value 才是它对外交流的内容。
      `,
    ),
    S(
      "gpt-09",
      "1:11:38",
      "1:16:56",
      {
        title: "几条笔记：交流、集合、编码器与解码器",
        gist: "注意力是有向图上的交流；它没有空间概念、作用在集合上；去掉掩码是编码器块，K/V 来自别处就是交叉注意力。",
        concepts: ["why", "pos", "mask", "cross"],
        relevance: "core",
        approach: "代码",
        depth: 2,
        analogy: "把 token 看成有向图里的节点，按权重彼此汇总信息",
        frame: {
          k: "code",
          file: "notes.md",
          lines: [
            "# 1. attention is a communication mechanism",
            "# 2. no notion of space -> positional encoding",
            "# 3. batches never talk to each other",
            "# 4. encoder block: delete the masked_fill line",
            "# 5. cross-attention: k, v come from elsewhere",
          ],
          hl: [0, 3],
        },
      },
      `
      1:11:42 第一点：注意力是一种交流机制。可以把它看成有向图里的节点，彼此按数据决定的权重汇总信息。
      1:12:50 第二点：注意力没有空间的概念，它作用在一组向量上，所以我们才需要位置编码。
      1:14:20 如果去掉掩码，让所有 token 彼此交流，那就是编码器块；保留掩码就是解码器块。
      1:15:45 自注意力的 key、value 和 query 来自同一个来源；交叉注意力里，key 和 value 来自另外的编码器。
      `,
    ),
    S(
      "gpt-10",
      "1:16:56",
      "1:19:11",
      {
        title: "为什么要除以 √head_size",
        gist: "实验：q、k 为单位方差时，点积方差约等于 head_size；乘以 head_size⁻⁰·⁵ 让方差回到 1，避免 softmax 收敛成 one-hot。",
        concepts: ["scale"],
        relevance: "core",
        approach: "代码",
        depth: 3,
        analogy: "不缩放，softmax 会变得“太尖”，几乎只从一个位置拿信息",
        frame: {
          k: "code",
          file: "attention.ipynb",
          lines: [
            "k = torch.randn(B, T, head_size)",
            "q = torch.randn(B, T, head_size)",
            "wei = q @ k.transpose(-2, -1) * head_size**-0.5",
            "k.var(), q.var(), wei.var()",
          ],
          hl: [2],
          out: ["(1.0449, 1.0700, 1.0918)"],
        },
      },
      `
      1:17:00 论文里还有一步：除以 head_size 的平方根。这叫“缩放”注意力，它很重要。
      1:17:35 如果 q 和 k 都是单位方差的高斯分布，它们点积的方差会是 head_size 的量级。
      1:18:05 乘上 head_size 的负二分之一次方之后，方差就回到 1 左右。
      1:18:35 这很重要，因为 wei 会进入 softmax，尤其在初始化时它需要相当分散。数值太大时 softmax 会收敛成 one-hot，每个节点只会从一个节点获取信息。
      `,
    ),
    S(
      "gpt-11",
      "1:19:11",
      "1:21:59",
      {
        title: "接入网络并训练",
        gist: "把单头自注意力接入模型，验证损失从约 2.5 降到约 2.4。",
        concepts: ["qkv"],
        relevance: "related",
        approach: "代码",
        depth: 1,
        frame: {
          k: "code",
          file: "train.log",
          lines: ["step 0: train loss 4.2000, val loss 4.2000", "step 4500: train loss 2.3911, val loss 2.4084"],
          hl: [1],
        },
      },
      `
      1:19:20 把这个自注意力头插进网络，block_size 范围内的 token 现在可以互相交流了。
      1:21:20 训练之后，验证损失从约 2.5 降到了约 2.4，有改进，但还有很长的路。
      `,
    ),
    S(
      "gpt-12",
      "1:21:59",
      "1:24:25",
      {
        title: "多头自注意力",
        gist: "并行运行多个头，输出在通道维拼接；4 个 8 维的头替代 1 个 32 维的头，验证损失降到约 2.28。",
        concepts: ["multi"],
        relevance: "core",
        approach: "代码",
        depth: 3,
        analogy: "多个独立的交流通道，各自收集不同的信息",
        frame: {
          k: "code",
          file: "gpt.py",
          lines: [
            "class MultiHeadAttention(nn.Module):",
            "    def __init__(self, num_heads, head_size):",
            "        self.heads = nn.ModuleList(",
            "            [Head(head_size) for _ in range(num_heads)])",
            "    def forward(self, x):",
            "        return torch.cat([h(x) for h in self.heads], dim=-1)",
          ],
          hl: [5],
        },
      },
      `
      1:22:03 多头注意力就是并行地运行多个注意力，然后把结果拼接起来。
      1:22:50 这里用 4 个头，每个 8 维，拼接后回到 32 维。
      1:23:30 它有帮助，因为 token 之间要交流的东西很多：元音、辅音、某种模式……多个独立的通道能分别收集。
      1:24:05 验证损失从 2.4 降到了 2.28。
      `,
    ),
    S(
      "gpt-13",
      "1:24:25",
      "1:26:48",
      {
        title: "前馈层：交流之后各自思考",
        gist: "在注意力后加一个逐 token 的 MLP：token 先交流，再各自加工收集来的信息。",
        concepts: ["ffn"],
        relevance: "core",
        approach: "代码",
        depth: 2,
        analogy: "注意力是交流，前馈层是每个 token 各自消化",
        frame: {
          k: "code",
          file: "gpt.py",
          lines: [
            "class FeedFoward(nn.Module):",
            "    def __init__(self, n_embd):",
            "        self.net = nn.Sequential(",
            "            nn.Linear(n_embd, 4 * n_embd),",
            "            nn.ReLU(),",
            "            nn.Linear(4 * n_embd, n_embd))",
          ],
          hl: [3, 4, 5],
        },
      },
      `
      1:24:30 之前 token 交流完就直接输出 logits，太快了，它们还没时间“思考”收集到的东西。
      1:25:10 所以加一个前馈层：一个简单的 MLP，对每个 token 独立作用。
      1:26:00 自注意力是交流，前馈层是计算——每个 token 各自处理自己的数据。
      `,
    ),
    S(
      "gpt-14",
      "1:26:48",
      "1:37:49",
      {
        title: "残差连接与 LayerNorm",
        gist: "网络变深后难以优化：残差连接提供梯度的“高速公路”，pre-norm 的 LayerNorm 稳定每个 token 的特征。",
        concepts: ["resid"],
        relevance: "core",
        approach: "代码",
        depth: 3,
        analogy: "残差是一条从输入直达输出的高速公路",
        frame: {
          k: "code",
          file: "gpt.py",
          lines: [
            "class Block(nn.Module):",
            "    def forward(self, x):",
            "        x = x + self.sa(self.ln1(x))",
            "        x = x + self.ffwd(self.ln2(x))",
            "        return x",
          ],
          hl: [2, 3],
        },
      },
      `
      1:26:55 网络变深之后开始难以优化。论文里有两个关键办法，第一个是残差连接。
      1:28:10 可以把它想成一条从上到下的残差通路，计算块从旁边分叉出去，再加回来。
      1:29:30 加法在反向传播时把梯度均等地传给两个分支，所以梯度能沿着这条高速公路直达输入。
      1:33:00 第二个是 LayerNorm，和 BatchNorm 很像，只是在每个 token 的特征维上做归一化。
      1:35:40 和原论文不同，现在更常见的是 pre-norm：在进入自注意力和前馈层之前先做 LayerNorm。
      `,
    ),
    S(
      "gpt-15",
      "1:37:49",
      "1:46:22",
      {
        title: "放大模型；编码器 vs 解码器",
        gist: "放大到 6 层、6 个头、384 维并加入 dropout，验证损失约 1.48；我们写的是只有解码器的 Transformer。",
        concepts: ["cross", "mask"],
        relevance: "related",
        approach: "代码",
        depth: 1,
        frame: {
          k: "code",
          file: "gpt.py",
          lines: ["n_embd = 384", "n_head = 6", "n_layer = 6", "dropout = 0.2"],
          hl: [1],
          out: ["val loss 1.4873"],
        },
      },
      `
      1:38:00 现在把模型放大：6 层、6 个头、384 维嵌入，再加上 dropout。
      1:41:10 验证损失降到了约 1.48，生成的文本已经有点莎士比亚的味道了。
      1:43:00 我们实现的是只有解码器的 Transformer：因为有三角掩码，它适合生成文本。
      1:44:20 原论文的编码器–解码器结构用于翻译：解码器通过交叉注意力读取编码器的输出。
      `,
    ),
    S(
      "gpt-16",
      "1:46:22",
      "1:48:53",
      {
        title: "nanoGPT 速览：批量化多头",
        gist: "nanoGPT 把所有头放进一个批量维度，一次矩阵乘法算完多头注意力。",
        concepts: ["multi"],
        relevance: "related",
        approach: "代码",
        depth: 2,
        frame: {
          k: "code",
          file: "model.py",
          lines: [
            "q, k, v = self.c_attn(x).split(self.n_embd, dim=2)",
            "k = k.view(B, T, self.n_head, C // self.n_head)",
            "      .transpose(1, 2)  # (B, nh, T, hs)",
            "att = (q @ k.transpose(-2, -1)) * (1.0 / math.sqrt(k.size(-1)))",
          ],
          hl: [1, 2],
        },
      },
      `
      1:46:30 nanoGPT 的 model.py 和我们写的几乎一样，只是多头注意力被批量化了。
      1:47:40 所有头被当作另一个批量维度，一次算完，效率更高。
      `,
    ),
    S("gpt-17", "1:48:53", "1:56:20", {
      title: "从 GPT 到 ChatGPT",
      gist: "预训练只得到“文档补全器”，ChatGPT 还需要微调、奖励模型与 RLHF。",
      concepts: [],
      relevance: "aside",
      depth: 1,
      frame: { k: "blocks", layers: ["预训练", "监督微调", "奖励模型", "RLHF"], caption: "ChatGPT 的训练阶段" },
    }),
  ],
})
