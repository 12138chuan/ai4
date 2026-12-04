/* 知识串联：二十章主线 + 十六个应用专题 */
(function () {
  "use strict";

  const PARTS = {
    1: { label: "第一篇 · 人工智能概述", short: "概述 1–9" },
    2: { label: "第二篇 · 人工智能基础", short: "基础 10–20" },
  };

  const CHAPTERS = [
    {
      n: 1, part: 1, title: "什么是人工智能", en: "What is AI",
      one: "AI 不是某一种技术，而是一类目标：让机器完成通常需要人类智能的任务。",
      from: "从「机器能不能思考」这个古老问题开始；先要有一个可操作的定义。",
      to: "定义完 AI，下一步得先弄清人类智能本身——否则我们不知道要模仿什么。",
      tags: ["图灵测试", "强弱人工智能", "任务视角"],
      link: { href: "homework.html#hw1", label: "作业一：我怎样用 AI 工具" },
    },
    {
      n: 2, part: 1, title: "人类智能", en: "Human Intelligence",
      one: "人类智能不是单一能力，而是感知、记忆、推理、语言、创造等多套机制的组合。",
      from: "第 1 章给了 AI 一个任务视角，但「智能」本身还没有拆开。",
      to: "拆开之后，还要问这些能力在脑子里是怎样长出来的。",
      tags: ["感知", "记忆", "推理", "语言"],
    },
    {
      n: 3, part: 1, title: "人类的智能是如何产生的", en: "How Intelligence Emerges",
      one: "智能来自神经元连接、大脑分区与后天可塑性，是演化、发育和学习共同塑造的结果。",
      from: "第 2 章列出了智能的组成，第 3 章追问它们的生理基础。",
      to: "这套「大量简单单元相互连接」的结构，直接启发了第 15 章的人工神经元。",
      tags: ["神经元", "大脑皮层", "可塑性"],
    },
    {
      n: 4, part: 1, title: "人工智能的起源", en: "Origins",
      one: "控制论、数理逻辑与计算理论在 20 世纪中期汇合，让「机器能否思考」第一次成为可研究的问题。",
      from: "生理基础之外，还需要数学与工程的语言。",
      to: "图灵把这个问题变成了一道可计算、可操作的题。",
      tags: ["控制论", "数理逻辑", "计算理论"],
    },
    {
      n: 5, part: 1, title: "图灵：人工智能之父", en: "Alan Turing",
      one: "图灵先定义「可计算」，再用图灵测试把「会思考」改写成可观察的行为。",
      from: "第 4 章提供了计算理论的地基。",
      to: "1956 年，一群人决定给这个研究方向起个名字。",
      tags: ["图灵机", "图灵测试", "可计算性"],
    },
    {
      n: 6, part: 1, title: "达特茅斯会议", en: "Dartmouth, 1956",
      one: "1956 年达特茅斯夏季项目正式提出「人工智能」，确立了「用符号与搜索模拟智能」的早期纲领。",
      from: "图灵测试给了目标，达特茅斯给了名字、共同体和经费。",
      to: "从此 AI 有了自己的历史：高潮、寒冬、再高潮。",
      tags: ["1956", "麦卡锡", "符号主义"],
    },
    {
      n: 7, part: 1, title: "人工智能的发展历程", en: "A Short History",
      one: "AI 经历符号主义黄金期、两次寒冬、统计学习崛起、深度学习与大模型，起落由算力、数据和方法共同决定。",
      from: "第 6 章是起点，之后是一条并不笔直的路。",
      to: "今天让人觉得「惊讶」的能力，是这条曲线最近的一段。",
      tags: ["三次浪潮", "AI 寒冬", "统计学习"],
    },
    {
      n: 8, part: 1, title: "让人惊讶的 AI", en: "Surprising AI",
      one: "AlphaGo、蛋白质结构预测、对话与生成模型在特定任务上超过人类，但仍是窄而强的能力。",
      from: "第 7 章的历史走到最近，终于有了可展示的成果。",
      to: "越强的能力，越需要问它可能带来什么风险。",
      tags: ["AlphaGo", "生成模型", "涌现"],
    },
    {
      n: 9, part: 1, title: "人工智能风险", en: "Risks",
      one: "偏见、隐私、失业、滥用、能耗与失控，风险来自部署方式和激励，而不只来自模型本身。",
      from: "第 8 章展示了能力，第 9 章追问代价。",
      to: "要降低风险，一条路是把知识写清楚、让决策可审计。",
      tags: ["偏见", "隐私", "对齐", "能耗"],
    },
    {
      n: 10, part: 2, title: "基于知识的人工智能", en: "Knowledge-Based AI",
      one: "基于知识的方法把专家规则、本体和知识图谱写进系统，可解释、可审计，但获取和维护成本高。",
      from: "面对风险与不可解释，符号主义提供了一条「把道理写下来」的路。",
      to: "当规则写不全、世界太复杂时，另一条路是从数据里学。",
      tags: ["专家系统", "知识图谱", "推理"],
    },
    {
      n: 11, part: 2, title: "基于学习的人工智能", en: "Learning-Based AI",
      one: "基于学习的方法不手写规则，而是从数据中估计一个映射，用损失函数定义「学得好不好」。",
      from: "第 10 章的规则路线遇到瓶颈，学习路线补上「自己找规律」。",
      to: "要把「学习」做成工程，需要一套固定流程。",
      tags: ["数据", "模型", "损失函数"],
    },
    {
      n: 12, part: 2, title: "机器学习基本流程", en: "ML Pipeline",
      one: "定义问题 → 收集清洗数据 → 选表示 → 划分训练/验证/测试 → 训练 → 评估 → 部署监控。",
      from: "第 11 章说清了「学」是什么，这一章说清「怎么落地」。",
      to: "流程里最关键的分叉，是你手上有怎样的数据。",
      tags: ["数据划分", "特征", "数据泄漏", "评估"],
    },
    {
      n: 13, part: 2, title: "学习方法", en: "Learning Paradigms",
      one: "监督、无监督、半监督、自监督与强化学习，区别在于数据有没有标签、奖励从哪里来。",
      from: "第 12 章的流程需要一个学习范式来驱动。",
      to: "选好范式还不够，还要防止模型「背答案」。",
      tags: ["监督学习", "无监督", "强化学习"],
    },
    {
      n: 14, part: 2, title: "学习策略", en: "Generalization",
      one: "正则化、交叉验证、偏差—方差权衡，都是为了一个目标：在没见过的数据上仍然好用。",
      from: "第 13 章给了学习方式，这一章给约束与评价。",
      to: "把「学习」做得足够深，就进入了神经网络。",
      tags: ["泛化", "过拟合", "正则化", "交叉验证"],
      link: { href: "homework.html#hw2", label: "作业二：看 MLP 怎样过拟合" },
    },
    {
      n: 15, part: 2, title: "人工神经元网络", en: "Artificial Neurons",
      one: "一个神经元做加权和、加偏置、过非线性激活；单个只能划一条线，堆叠起来才能弯。",
      from: "第 14 章关心「怎么学」，这一章开始问「用什么学」。",
      to: "把神经元排成层、层与层全连接，就是 MLP。",
      tags: ["感知机", "激活函数", "异或问题"],
      link: { href: "homework.html#hw2", label: "作业二：从零复现 MLP" },
    },
    {
      n: 16, part: 2, title: "典型网络结构", en: "Architectures",
      one: "MLP、CNN、RNN、Transformer 是不同结构的网络；结构是一种归纳偏置，决定模型天生擅长什么。",
      from: "第 15 章给了最小单元，这一章把它们组织成架构。",
      to: "结构加上深度、数据和算力，就有了深度学习。",
      tags: ["MLP", "CNN", "RNN", "Transformer"],
      link: { href: "homework.html#hw2", label: "作业二：手写 MLP 结构" },
    },
    {
      n: 17, part: 2, title: "深度学习", en: "Deep Learning",
      one: "深度学习用多层非线性、反向传播、大数据与 GPU 做端到端的表示学习，特征从手工设计变成自动学习。",
      from: "第 16 章解决了「怎么连」，这一章解决「怎么训练得动」。",
      to: "更深之后，新的能力与新的问题一起出现。",
      tags: ["反向传播", "表示学习", "GPU"],
    },
    {
      n: 18, part: 2, title: "深度学习前沿", en: "Frontiers",
      one: "注意力、扩散、多模态、世界模型与 Agent，让模型从「预测」走向「生成」与「行动」。",
      from: "第 17 章打下了训练深层网络的基础。",
      to: "前沿越走越快，也把老问题放大：数据、算力、可信。",
      tags: ["注意力", "扩散模型", "多模态", "Agent"],
    },
    {
      n: 19, part: 2, title: "深度学习面临的挑战", en: "Challenges",
      one: "数据与算力、可解释性、鲁棒性、分布外泛化、评测与对齐——模型越强，验证越难。",
      from: "第 18 章展示了能力边界，这一章检查边界是否可靠。",
      to: "当规模继续变大，这些问题会以新的形式出现。",
      tags: ["可解释性", "鲁棒性", "分布外", "对齐"],
    },
    {
      n: 20, part: 2, title: "大模型时代", en: "The Era of Large Models",
      one: "大模型用规模化预训练 + 指令微调 + 对齐获得通用能力，同时带来幻觉、成本与治理问题。",
      from: "第 19 章的挑战没有消失，只是被更大的模型重新洗牌。",
      to: "再往外，就是视觉、语音、艺术、机器人与推荐等具体应用。",
      tags: ["预训练", "指令微调", "RLHF", "幻觉"],
      link: { href: "homework.html#hw1", label: "作业一：DeepSeek 使用观察" },
    },
  ];

  const APPS = [
    { n: 21, title: "人脸识别", en: "Face Recognition", one: "检测人脸、对齐、提取特征、比对身份；光照、姿态与伪造都会改变结果。", from: "理论落点：第 17 章 深度学习（CNN 特征）。", to: "同一套特征比对，也被用于安防与鉴伪。", tags: ["人脸检测", "特征嵌入", "活体检测"] },
    { n: 22, title: "车牌识别", en: "License Plate", one: "检测车牌、分割字符、识别字符；约束强的场景，是经典视觉流水线。", from: "理论落点：第 17 章 卷积网络与目标检测。", to: "从固定机位走向开放道路，难点变成光照与遮挡。", tags: ["目标检测", "OCR", "流水线"] },
    { n: 23, title: "AI 美颜", en: "Beauty Filters", one: "关键点定位 + 滤波/生成，改变的不只是像素，还有审美标准。", from: "理论落点：第 17 章 图像处理与生成。", to: "当生成足够真实，美颜与伪造的边界开始模糊。", tags: ["关键点", "滤波", "生成"] },
    { n: 24, title: "AI 绘画大师", en: "AI Painting", one: "风格迁移与扩散生成：内容与风格可以分别约束，再合成一张图。", from: "理论落点：第 18 章 生成模型与注意力。", to: "本站的 AI 画坊，就是这条线的一个简化实现。", tags: ["风格迁移", "扩散", "内容/风格"], link: { href: "painting.html", label: "去 AI 画坊试一张" } },
    { n: 25, title: "AI 鉴伪", en: "Deepfake Detection", one: "从局部伪影到来源核验；生成与检测是一场长期对抗。", from: "理论落点：第 17–18 章 视觉特征与生成模型。", to: "单张截图不够，还要看原始文件与传播链。", tags: ["深度伪造", "取证", "来源"] },
    { n: 26, title: "语音识别", en: "Speech Recognition", one: "声学特征→声学模型→语言模型，端到端模型把三步合成一步；噪声与口音仍是难点。", from: "理论落点：第 17 章 序列建模与深度学习。", to: "识别之后，才是理解与对话。", tags: ["声学模型", "端到端", "CTC"] },
    { n: 27, title: "声纹识别", en: "Speaker Recognition", one: "把声音变成说话人嵌入；短语音、跨信道与伪冒是主要难点。", from: "理论落点：第 16–17 章 序列网络与嵌入学习。", to: "声纹和脸一样，是身份，也是隐私。", tags: ["说话人嵌入", "信道", "伪冒"] },
    { n: 28, title: "语音合成", en: "Text to Speech", one: "文本前端→声学模型→声码器；自然度、韵律与可控性决定听起来像不像人。", from: "理论落点：第 17–18 章 序列生成。", to: "生成的声音越真，鉴伪与授权越重要。", tags: ["TTS", "声码器", "韵律"] },
    { n: 29, title: "机器作家", en: "Machine Writing", one: "语言模型续写与改写；连贯、事实与版权三件事要同时看。", from: "理论落点：第 20 章 大模型与预训练。", to: "写作之外，还要能引用、能核查、能负责。", tags: ["语言模型", "续写", "版权"] },
    { n: 30, title: "人工智能诗人", en: "AI Poetry", one: "格律、意象与风格建模；诗的评价高度依赖人。", from: "理论落点：第 20 章 语言模型与风格迁移。", to: "会押韵不等于会感受，评价标准仍是开放问题。", tags: ["格律", "意象", "评价"] },
    { n: 31, title: "机器翻译", en: "Machine Translation", one: "编码器—解码器与注意力；低资源、领域迁移与忠实度是长期难题。", from: "理论落点：第 16–18 章 序列到序列与注意力。", to: "翻译之后，是跨语言的检索与对话。", tags: ["seq2seq", "注意力", "低资源"] },
    { n: 32, title: "围棋国手", en: "Go Playing", one: "策略/价值网络 + 蒙特卡洛树搜索，把直觉与搜索结合。", from: "理论落点：第 17–18 章 深度网络与强化学习。", to: "同一套「自我对弈」也被搬进了游戏与机器人。", tags: ["AlphaGo", "MCTS", "自我对弈"] },
    { n: 33, title: "AI 游戏", en: "Game AI", one: "强化学习在游戏里试错；奖励设计直接决定它学会什么。", from: "理论落点：第 13 章 强化学习 + 第 17 章 深度网络。", to: "从游戏走向真实世界，奖励变得更难定义。", tags: ["强化学习", "奖励", "自我对弈"] },
    { n: 34, title: "扫地机器人", en: "Robot Vacuum", one: "感知—建图—定位—规划—控制；真实世界的长尾远比实验室复杂。", from: "理论落点：第 12–17 章 感知、决策与控制。", to: "具身智能要面对的，是无穷无尽的意外。", tags: ["SLAM", "路径规划", "长尾"] },
    { n: 35, title: "搜索引擎", en: "Search Engine", one: "召回→排序→重排；相关性、权威性与时效性一起权衡。", from: "理论落点：第 10 章 知识组织 + 第 20 章 语义表示。", to: "大模型正在把「搜索」变成「回答 + 引用」。", tags: ["召回", "排序", "相关性"] },
    { n: 36, title: "商品推荐", en: "Recommendation", one: "协同过滤与序列模型；冷启动、信息茧房与公平性。", from: "理论落点：第 11–14 章 学习与评估。", to: "推荐的目标函数，决定它把用户带向哪里。", tags: ["协同过滤", "冷启动", "公平性"] },
  ];

  const rail = document.getElementById("rail");
  const detail = document.getElementById("detail");
  const appGrid = document.getElementById("appGrid");

  function partLabel(n) {
    return n <= 9 ? PARTS[1].label : PARTS[2].label;
  }

  /* 目录 */
  let html = "";
  let lastPart = 0;
  CHAPTERS.forEach((c) => {
    if (c.part !== lastPart) {
      html += `<div class="rail-part">${PARTS[c.part].label}</div>`;
      lastPart = c.part;
    }
    html += `<button type="button" class="chap" data-n="${c.n}"><b>${String(c.n).padStart(2, "0")}</b><span>${c.title}</span></button>`;
  });
  rail.innerHTML = html;

  /* 详情 */
  function chapterHTML(c) {
    return `
      <div data-num="${String(c.n).padStart(2, "0")}"></div>
      <p class="d-part"><i></i>${partLabel(c.n)} · 第 ${c.n} 章</p>
      <h2 class="d-title">${c.title}</h2>
      <p class="d-en">${c.en}</p>
      <p class="d-one">${c.one}</p>
      <div class="d-grid">
        <div class="d-block">
          <h3><b>←</b> 它从哪来</h3>
          <p>${c.from}</p>
        </div>
        <div class="d-block">
          <h3><b>→</b> 它通向哪</h3>
          <p>${c.to}</p>
        </div>
      </div>
      <div class="d-tags">${c.tags.map((t) => `<span>${t}</span>`).join("")}</div>
      ${c.link ? `<a class="d-link" href="${c.link.href}">${c.link.label} <span>→</span></a>` : ""}
    `;
  }

  function appHTML(a) {
    return `
      <div data-num="${String(a.n).padStart(2, "0")}"></div>
      <p class="d-part"><i></i>第三篇 · 人工智能应用 · 专题 ${a.n}</p>
      <h2 class="d-title">${a.title}</h2>
      <p class="d-en">${a.en}</p>
      <p class="d-one">${a.one}</p>
      <div class="d-grid">
        <div class="d-block">
          <h3><b>←</b> 它的理论落点</h3>
          <p>${a.from}</p>
        </div>
        <div class="d-block">
          <h3><b>→</b> 它继续走向</h3>
          <p>${a.to}</p>
        </div>
      </div>
      <div class="d-tags">${a.tags.map((t) => `<span>${t}</span>`).join("")}</div>
      ${a.link ? `<a class="d-link" href="${a.link.href}">${a.link.label} <span>→</span></a>` : ""}
    `;
  }

  function showChapter(n, scroll) {
    const c = CHAPTERS.find((x) => x.n === n);
    if (!c) return;
    detail.dataset.num = String(c.n).padStart(2, "0");
    detail.innerHTML = chapterHTML(c);
    detail.classList.remove("fade");
    void detail.offsetWidth;
    detail.classList.add("fade");
    document.querySelectorAll(".chap").forEach((b) => b.classList.toggle("is-on", +b.dataset.n === n));
    if (history.replaceState) history.replaceState(null, "", "#ch" + n);
    if (scroll && window.innerWidth <= 860) {
      detail.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  }

  function showApp(n) {
    const a = APPS.find((x) => x.n === n);
    if (!a) return;
    detail.dataset.num = String(a.n).padStart(2, "0");
    detail.innerHTML = appHTML(a);
    detail.classList.remove("fade");
    void detail.offsetWidth;
    detail.classList.add("fade");
    document.querySelectorAll(".chap").forEach((b) => b.classList.remove("is-on"));
    if (history.replaceState) history.replaceState(null, "", "#app" + n);
    document.getElementById("map").scrollIntoView({ behavior: "smooth", block: "start" });
  }

  rail.addEventListener("click", (e) => {
    const b = e.target.closest(".chap");
    if (b) showChapter(+b.dataset.n, true);
  });

  appGrid.innerHTML = APPS.map(
    (a) => `
    <button type="button" class="app-card" data-a="${a.n}">
      <b>${String(a.n).padStart(2, "0")}</b>
      <h3>${a.title}</h3>
      <p>${a.one}</p>
    </button>`
  ).join("");

  appGrid.addEventListener("click", (e) => {
    const b = e.target.closest(".app-card");
    if (b) showApp(+b.dataset.a);
  });

  /* 初始章节：支持 #ch15 / #app24 */
  const hash = (location.hash || "").replace("#", "");
  if (hash.startsWith("ch")) {
    showChapter(+hash.slice(2) || 1, false);
  } else if (hash.startsWith("app")) {
    showChapter(1, false);
    setTimeout(() => showApp(+hash.slice(3)), 50);
  } else {
    showChapter(1, false);
  }
})();
