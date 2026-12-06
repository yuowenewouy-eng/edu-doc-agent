import type { DocumentDetailResponse } from "../types/contract";

export const MOCK_DOCUMENT_DETAIL: DocumentDetailResponse = {
  document: {
    id: "doc_cosmic_transformer",
    title: "Lecture 07: Scaled Dot-Product Attention & Process Complexity",
    source_lang: "en",
    mime_type: "application/pdf",
    sections: [
      {
        id: "sec-1",
        level: 1,
        heading: "1. Scaled Dot-Product Attention in Transformer",
        content_md:
          "Unlike sequential recurrent architectures, the **Transformer** models global dependencies across tokens in $O(1)$ sequential steps using **Self-Attention** [1]. Given query $Q$, key $K$, and value $V$ matrices of dimension $d_k$, **Scaled Dot-Product Attention** computes:\n\n$$\\text{Attention}(Q, K, V) = \\text{softmax}\\left(\\frac{QK^T}{\\sqrt{d_k}}\\right)V$$\n\nScaling by $\\frac{1}{\\sqrt{d_k}}$ prevents large dot products from pushing softmax into regions with vanishingly small gradients when $d_k = 64$ [2].",
      },
      {
        id: "sec-2",
        level: 2,
        heading: "1.1 Complexity Comparison & Reference Implementation",
        content_md:
          "The table below compares per-layer computational complexity and maximum path length between token positions:\n\n| Layer Type | Complexity per Layer | Sequential Operations | Maximum Path Length |\n|---|---|---|---|\n| Self-Attention | $O(n^2 \\cdot d)$ | $O(1)$ | $O(1)$ |\n| Recurrent (RNN) | $O(n \\cdot d^2)$ | $O(n)$ | $O(n)$ |\n| Convolutional | $O(k \\cdot n \\cdot d^2)$ | $O(1)$ | $O(\\log_k(n))$ |\n\n```python\nimport math\nimport torch\n\ndef scaled_dot_product_attention(Q: torch.Tensor, K: torch.Tensor, V: torch.Tensor) -> torch.Tensor:\n    d_k = Q.size(-1)\n    scores = (Q @ K.transpose(-2, -1)) / math.sqrt(d_k)\n    weights = torch.softmax(scores, dim=-1)\n    return weights @ V\n```",
      },
      {
        id: "sec-3",
        level: 1,
        heading: "2. Multi-Head Subspace Projection",
        content_md:
          "**Multi-Head Attention** projects $Q, K, V$ into $h$ distinct representation subspaces with learned linear projections $W_i^Q, W_i^K, W_i^V$ [1]:\n\n$$\\text{MultiHead}(Q, K, V) = \\text{Concat}(\\text{head}_1, \\dots, \\text{head}_h)W^O$$\n\nwhere each head satisfies $d_k = d_v = d_{\\text{model}} / h$, keeping total FLOPs comparable to single-head attention over full dimensionality.",
      },
    ],
    meta: {
      filename: "CS_DeepLearning_Lecture07_Attention.pdf",
      uploaded_at: "2026-12-06T05:00:00Z",
      ocr_used: false,
      page_count: 14,
    },
  },
  tasks: {
    translation: {
      status: "done",
      progress: null,
      error: null,
      data: {
        target_langs: ["zh", "ms"],
        items: [
          {
            lang: "zh",
            sections: [
              {
                id: "sec-1",
                heading: "1. Transformer（Transformer 模型）中的缩放点积注意力",
                content_md:
                  "与按序列逐步计算的循环架构不同，**Transformer（Transformer 模型）**利用**自注意力（Self-Attention）**在 $O(1)$ 次顺序步骤内对词元间的全局依赖关系进行建模 [1]。给定维度为 $d_k$ 的查询矩阵 $Q$、键矩阵 $K$ 与值矩阵 $V$，**缩放点积注意力（Scaled Dot-Product Attention）**计算如下：\n\n$$\\text{Attention}(Q, K, V) = \\text{softmax}\\left(\\frac{QK^T}{\\sqrt{d_k}}\\right)V$$\n\n乘以缩放因子 $\\frac{1}{\\sqrt{d_k}}$ 可防止当 $d_k = 64$ 时点积幅值过大将 softmax 推入梯度趋近于零的饱和区 [2]。",
              },
              {
                id: "sec-2",
                heading: "1.1 复杂度对比与参考代码实现",
                content_md:
                  "下表对比了不同层类型的每层计算复杂度与词元位置间的最大路径长度：\n\n| 层类型 | 每层复杂度 | 顺序操作数 | 最大路径长度 |\n|---|---|---|---|\n| 自注意力（Self-Attention） | $O(n^2 \\cdot d)$ | $O(1)$ | $O(1)$ |\n| 循环网络（RNN） | $O(n \\cdot d^2)$ | $O(n)$ | $O(n)$ |\n| 卷积层（Convolutional） | $O(k \\cdot n \\cdot d^2)$ | $O(1)$ | $O(\\log_k(n))$ |\n\n```python\nimport math\nimport torch\n\ndef scaled_dot_product_attention(Q: torch.Tensor, K: torch.Tensor, V: torch.Tensor) -> torch.Tensor:\n    d_k = Q.size(-1)\n    scores = (Q @ K.transpose(-2, -1)) / math.sqrt(d_k)\n    weights = torch.softmax(scores, dim=-1)\n    return weights @ V\n```",
              },
              {
                id: "sec-3",
                heading: "2. 多头子空间投影",
                content_md:
                  "**多头注意力（Multi-Head Attention）**通过可学习的线性投影矩阵 $W_i^Q, W_i^K, W_i^V$ 将 $Q, K, V$ 映射至 $h$ 个不同的表示子空间 [1]：\n\n$$\\text{MultiHead}(Q, K, V) = \\text{Concat}(\\text{head}_1, \\dots, \\text{head}_h)W^O$$\n\n其中每个注意力头满足 $d_k = d_v = d_{\\text{model}} / h$，使总体浮点运算量与全维度单头注意力保持相当。",
              },
            ],
            glossary: [
              { src: "Transformer", tgt: "Transformer 模型", lang: "zh" },
              { src: "Self-Attention", tgt: "自注意力", lang: "zh" },
              { src: "Scaled Dot-Product Attention", tgt: "缩放点积注意力", lang: "zh" },
              { src: "Multi-Head Attention", tgt: "多头注意力", lang: "zh" },
            ],
          },
          {
            lang: "ms",
            sections: [
              {
                id: "sec-1",
                heading: "1. Perhatian Hasil Darab Titik Berskala dalam Transformer",
                content_md:
                  "Berbeza dengan seni bina berulang jujukan, **Transformer** memodelkan kebergantungan sejagat merentas token dalam langkah jujukan $O(1)$ menggunakan **Perhatian Kendiri (Self-Attention)** [1]:\n\n$$\\text{Attention}(Q, K, V) = \\text{softmax}\\left(\\frac{QK^T}{\\sqrt{d_k}}\\right)V$$\n\nPenskalaan dengan $\\frac{1}{\\sqrt{d_k}}$ mengelakkan hasil darab titik besar daripada menolak softmax ke kawasan kecerunan sangat kecil apabila $d_k = 64$ [2].",
              },
              {
                id: "sec-2",
                heading: "1.1 Perbandingan Kerumitan & Pelaksanaan Rujukan",
                content_md:
                  "Jadual perbandingan kerumitan lapisan:\n\n| Jenis Lapisan | Kerumitan Setiap Lapisan | Operasi Jujukan | Panjang Laluan Maksimum |\n|---|---|---|---|\n| Self-Attention | $O(n^2 \\cdot d)$ | $O(1)$ | $O(1)$ |\n| Recurrent (RNN) | $O(n \\cdot d^2)$ | $O(n)$ | $O(n)$ |\n\n```python\nimport math\nimport torch\n\ndef scaled_dot_product_attention(Q: torch.Tensor, K: torch.Tensor, V: torch.Tensor) -> torch.Tensor:\n    d_k = Q.size(-1)\n    scores = (Q @ K.transpose(-2, -1)) / math.sqrt(d_k)\n    weights = torch.softmax(scores, dim=-1)\n    return weights @ V\n```",
              },
              {
                id: "sec-3",
                heading: "2. Unjuran Subruang Pelbagai Kepala",
                content_md:
                  "**Perhatian Pelbagai Kepala (Multi-Head Attention)** mengunjurkan $Q, K, V$ ke dalam $h$ subruang perwakilan berbeza [1]:\n\n$$\\text{MultiHead}(Q, K, V) = \\text{Concat}(\\text{head}_1, \\dots, \\text{head}_h)W^O$$\n\ndi mana $d_k = d_v = d_{\\text{model}} / h$.",
              },
            ],
            glossary: [
              { src: "Self-Attention", tgt: "Perhatian Kendiri", lang: "ms" },
              { src: "Scaled Dot-Product Attention", tgt: "Perhatian Hasil Darab Titik Berskala", lang: "ms" },
              { src: "Multi-Head Attention", tgt: "Perhatian Pelbagai Kepala", lang: "ms" },
            ],
          },
        ],
      },
    },
    summary: {
      status: "done",
      progress: null,
      error: null,
      data: {
        executive_summary:
          "本讲系统剖析 Transformer 核心注意力机制：通过缩放点积注意力在 O(1) 顺序步内捕获全局词元依赖，利用 1/√d_k 缓解 softmax 梯度饱和，并借助多头子空间投影在不显著增加总计算量的前提下联合关注多维语义特征。",
        key_points: [
          "自注意力将任意两位置间的信号传递最大路径长度压缩至 O(1)，支持高度并行化训练",
          "缩放因子 1/√d_k 将点积方差拉回单位量级，防止高维 d_k 下 softmax 落入梯度消失区",
          "序列长度 n 较短（n < d）时自注意力每层复杂度 O(n^2·d) 优于循环层 O(n·d^2)",
          "多头注意力切分维度 d_k = d_model / h，使多子空间并行表征的总计算开销与单头相当",
        ],
        section_summaries: [
          {
            id: "sec-1",
            heading: "1. Scaled Dot-Product Attention in Transformer",
            summary: "给出缩放点积注意力的矩阵闭式表达，并从方差与梯度饱和角度解释除以 √d_k 的必要性。",
          },
          {
            id: "sec-2",
            heading: "1.1 Complexity Comparison & Reference Implementation",
            summary: "横向对比自注意力、RNN 与卷积层的复杂度及顺序步数，并给出 PyTorch 张量实现。",
          },
          {
            id: "sec-3",
            heading: "2. Multi-Head Subspace Projection",
            summary: "阐述多头线性投影、拼接与输出映射机制，说明降维分头如何维持总体运算量稳定。",
          },
        ],
      },
    },
    analysis: {
      status: "done",
      progress: null,
      error: null,
      data: {
        helper_lang: "zh",
        structure: [
          {
            id: "sec-1",
            heading: "1. Scaled Dot-Product Attention in Transformer",
            level: 1,
            purpose: "建立自注意力数学模型与数值稳定性（缩放因子）直觉",
          },
          {
            id: "sec-2",
            heading: "1.1 Complexity Comparison & Reference Implementation",
            level: 2,
            purpose: "从理论渐近复杂度过渡到工程张量矩阵乘法落地",
          },
          {
            id: "sec-3",
            heading: "2. Multi-Head Subspace Projection",
            level: 1,
            purpose: "扩展至多子空间并行注意力，完成完整模块闭环",
          },
        ],
        key_terms: [
          {
            term: "Scaled Dot-Product Attention",
            translation: "缩放点积注意力",
            definition: "对查询与键矩阵内积除以 √d_k 后经 softmax 归一化，再对值矩阵加权求和的注意力机制。",
            context: "sec-1 核心公式定义",
          },
          {
            term: "Self-Attention",
            translation: "自注意力",
            definition: "查询 Q、键 K、值 V 均来自同一输入序列，用于捕获序列内部各位置间依赖关系的机制。",
            context: "sec-1 与 sec-2 复杂度分析",
          },
          {
            term: "Multi-Head Attention",
            translation: "多头注意力",
            definition: "将特征投影至 h 个独立低维子空间并行执行注意力后再拼接融合的模块。",
            context: "sec-3 多子空间表征扩展",
          },
          {
            term: "Vanishing Gradient",
            translation: "梯度消失",
            definition: "激活函数（如 softmax）输入幅值过大进入平坦饱和区，导致反向传播偏导数趋近于 0 的现象。",
            context: "sec-1 解释为何需要除以 √d_k",
          },
        ],
        difficult_points: [
          {
            point: "为什么点积变大就会导致 softmax 梯度趋近于 0？",
            reason: "当 Q、K 元素独立同分布（均值 0、方差 1）时，其点积方差为 d_k；幅值悬殊会使最大项概率趋近 1、其余趋近 0，Jacobian 矩阵各项近似为 0。",
            prerequisite: "概率论（独立随机变量和的方差）与多元微积分（Softmax 导数）",
          },
          {
            point: "张量实现中 K.transpose(-2, -1) 的维度对齐",
            reason: "实际批量训练含 Batch 与 Head 维 (B, h, n, d_k)，不能直接用二维 .T，必须只交换最后两个轴。",
            prerequisite: "线性代数矩阵乘法维度规则与 PyTorch 广播/高维张量切片",
          },
        ],
        suggested_study_order: [
          "第 1 步：结合随机变量方差性质推导 sec-1 中 QK^T 的量级与 √d_k 缩放作用",
          "第 2 步：对照 sec-2 代码手写一次形状变化 (B, n, d_k) @ (B, d_k, n) -> (B, n, n)",
          "第 3 步：对比 sec-2 表格理解何时 O(n^2·d) 会成为超长上下文瓶颈",
          "第 4 步：阅读 sec-3 核算 h 个头拼接前后的矩阵维度与参数总量",
        ],
        outline: {
          objectives: [
            "默写缩放点积注意力公式并严谨解释缩放因子 1/√d_k 的数学动机",
            "准确比较 Self-Attention 与 RNN 在时间复杂度、并行度与路径长度上的优劣",
            "独立使用 PyTorch 编写支持批量维度的注意力计算函数",
          ],
          sections: [
            {
              id: "sec-1",
              title: "1. 缩放点积注意力原理",
              points: ["Q / K / V 矩阵角色划分", "闭式公式 softmax(QK^T / √d_k)V", "高维点积方差膨胀与梯度保护"],
            },
            {
              id: "sec-2",
              title: "1.1 复杂度权衡与代码映射",
              points: ["O(n^2·d) 计算开销 vs O(1) 顺序依赖深度", "transpose(-2, -1) 与 dim=-1 归一化细节"],
            },
            {
              id: "sec-3",
              title: "2. 多头子空间融合",
              points: ["h 组独立投影矩阵 W_i^Q, W_i^K, W_i^V", "子空间降维 d_k = d_model / h 保持总算力恒定"],
            },
          ],
        },
        quiz: [
          {
            question: "Why does Scaled Dot-Product Attention divide the dot product QK^T by √d_k?",
            options: [
              "To convert integer token IDs into floating-point embeddings",
              "To prevent large dot-product magnitudes from pushing softmax into regions with tiny gradients",
              "To reduce the sequence length n by a factor of √d_k",
              "To enforce causal masking for future tokens",
            ],
            answer_index: 1,
            explanation:
              "当 d_k 较大时，点积方差随 d_k 线性增长，导致 softmax 输出趋近 one-hot 饱和区、梯度接近 0；除以 √d_k 可将方差归一化回 1。",
            source_ref: "sec-1",
          },
          {
            question:
              "What is the number of sequential operations required per layer by Self-Attention compared to a Recurrent layer?",
            options: [
              "O(n) for Self-Attention vs O(1) for Recurrent",
              "O(1) for Self-Attention vs O(n) for Recurrent",
              "O(n^2) for both architectures",
              "O(log n) for Self-Attention vs O(d^2) for Recurrent",
            ],
            answer_index: 1,
            explanation:
              "自注意力可一次性并行计算所有位置对的交互，顺序步数为 O(1)；而 RNN 必须沿时间步逐步递推，顺序操作数为 O(n)。",
            source_ref: "sec-2",
          },
          {
            question:
              "In the PyTorch implementation `scores = (Q @ K.transpose(-2, -1)) / math.sqrt(d_k)`, if Q and K both have shape `(batch, seq_len, d_k)`, what is the shape of `scores`?",
            options: [
              "(batch, d_k, d_k)",
              "(batch, seq_len, d_k)",
              "(batch, seq_len, seq_len)",
              "(seq_len, batch, d_k)",
            ],
            answer_index: 2,
            explanation:
              "(batch, seq_len, d_k) 与转置后的 (batch, d_k, seq_len) 在最后两维做批量矩阵乘法，得到两两词元相关性矩阵 (batch, seq_len, seq_len)。",
            source_ref: "sec-2",
          },
          {
            question:
              "How does Multi-Head Attention keep total computational cost similar to single-head attention with full dimensionality?",
            options: [
              "By setting each head's dimension to d_k = d_v = d_model / h",
              "By computing attention on only the first token of the sequence",
              "By removing the softmax operation in all heads",
              "By sharing identical weights across all h heads",
            ],
            answer_index: 0,
            explanation:
              "多头注意力将每个头的维度按头数等比例缩小为 d_model / h，因此 h 个头并行计算的总浮点开销与全维度单头相当。",
            source_ref: "sec-3",
          },
        ],
      },
    },
  },
};
