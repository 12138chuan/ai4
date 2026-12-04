/* ==========================================================
   知识地图：可拖拽 / 可缩放的概念图
   纯 SVG + 原生 JS，无依赖
   ========================================================== */
(function () {
  "use strict";

  const svg = document.getElementById("conceptSvg");
  if (!svg) return;

  const NS = "http://www.w3.org/2000/svg";
  const viewport = document.getElementById("mapViewport");
  const edgesLayer = document.getElementById("mapEdges");
  const nodesLayer = document.getElementById("mapNodes");
  const canvas = document.getElementById("mapCanvas");
  const tip = document.getElementById("mapTip");
  const detail = document.getElementById("mapDetail");
  const W = 1200;
  const H = 700;

  const TYPE_LABEL = {
    data: "数据与表示",
    model: "模型与结构",
    train: "训练与优化",
    eval: "评价与泛化",
    frontier: "前沿与应用",
  };
  const TYPE_COLOR = {
    data: "#c9a87c",
    model: "#8aa4c8",
    train: "#7fb8a8",
    eval: "#c98a9a",
    frontier: "#d8c8a8",
  };

  const NODES = [
    {
      id: "data", n: 1, x: 150, y: 340, title: "数据", en: "Data", ch: "第 12 章",
      sub: "样本 / 标签 / 分布", type: "data",
      one: "样本、标签与分布。模型学到的，只是数据里的统计规律；数据变了，结论也可能变。",
      up: "问题定义：到底要解决什么任务",
      down: "表示：把原始数据变成模型能吃的向量",
      link: ["homework.html#hw2", "作业二：看数据与决策边界"],
    },
    {
      id: "rep", n: 2, x: 150, y: 120, title: "表示", en: "Representation", ch: "第 12 / 17 章",
      sub: "特征 / 向量 / token", type: "data",
      one: "同样的数据，换一种表示，学习难度可能完全不同。深度学习做的事，很大一部分就是自动学表示。",
      up: "数据 / 知识：两种来源",
      down: "神经元：表示进入网络的第一层",
      link: ["knowledge.html#ch12", "第 12 章：机器学习流程"],
    },
    {
      id: "rule", n: 3, x: 150, y: 540, title: "规则 / 知识", en: "Knowledge", ch: "第 10 章",
      sub: "专家系统 / 知识图谱", type: "data",
      one: "把专家规则、本体和知识图谱写进系统。它可解释、可审计，但规则写不全、维护成本高。",
      up: "问题定义：把人的知识编码进去",
      down: "表示：知识也要找到可计算的形式",
      link: ["knowledge.html#ch10", "第 10 章：基于知识的人工智能"],
    },
    {
      id: "neuron", n: 4, x: 390, y: 90, title: "神经元", en: "Neuron", ch: "第 15 章",
      sub: "加权和 + 激活", type: "model",
      one: "一个神经元做加权和、加偏置、过非线性激活。单个神经元只能划一条直线。",
      up: "表示：输入向量",
      down: "MLP：把神经元堆成层",
      link: ["homework.html#hw2", "作业二：手写一个神经元"],
    },
    {
      id: "mlp", n: 5, x: 390, y: 290, title: "多层感知机", en: "MLP", ch: "第 15–16 章",
      sub: "层 / 非线性 / 决策边界", type: "model",
      one: "把神经元排成层、层与层全连接。非线性让决策边界可以弯，深度让表示可以一层层抽象。",
      up: "神经元：最小计算单元",
      down: "损失函数：衡量预测错得多离谱",
      link: ["homework.html#hw2", "作业二：从零复现 MLP"],
    },
    {
      id: "arch", n: 6, x: 390, y: 500, title: "网络结构", en: "Architecture", ch: "第 16 章",
      sub: "CNN / RNN / Transformer", type: "model",
      one: "结构是一种归纳偏置：卷积偏爱局部，循环偏爱顺序，注意力偏爱全局关系。结构决定模型天生擅长什么。",
      up: "MLP：最基础的全连接结构",
      down: "具体任务：视觉、语音、语言",
      link: ["knowledge.html#ch16", "第 16 章：典型网络结构"],
    },
    {
      id: "loss", n: 7, x: 640, y: 140, title: "损失函数", en: "Loss", ch: "第 15 / 17 章",
      sub: "交叉熵 / 均方误差", type: "train",
      one: "损失把「错得多离谱」变成一个数。训练的目标，就是让这个数尽量小。",
      up: "MLP 的预测：模型当前输出",
      down: "反向传播：从损失反推梯度",
      link: ["homework.html#hw2", "作业二：交叉熵与梯度"],
    },
    {
      id: "backprop", n: 8, x: 640, y: 330, title: "反向传播", en: "Backpropagation", ch: "第 17 章",
      sub: "链式法则 / 梯度", type: "train",
      one: "把链式法则从最后一层倒着走一遍，算出每个参数对损失的偏导。它不是新公式，只是很会复用中间结果。",
      up: "损失：要最小化的目标",
      down: "优化器：拿梯度去更新参数",
      link: ["homework.html#hw2", "作业二：反向传播代码"],
    },
    {
      id: "optimizer", n: 9, x: 640, y: 520, title: "优化器", en: "Optimizer", ch: "第 17 章",
      sub: "SGD / Momentum / Adam", type: "train",
      one: "优化器用梯度决定往哪走、走多远。Adam 额外维护一阶、二阶矩，让不同参数有各自的学习率。",
      up: "反向传播：每个参数的梯度",
      down: "学习率：每一步的步长",
      link: ["homework.html#hw2", "作业二：手写 Adam"],
    },
    {
      id: "lr", n: 10, x: 640, y: 650, title: "学习率", en: "Learning Rate", ch: "第 14 / 17 章",
      sub: "步长 / 稳定性", type: "train",
      one: "步子太大会震荡甚至发散，太小又学得太慢。学习率不是越大越快，过了临界点就失控。",
      up: "优化器：更新方向",
      down: "稳定训练：收敛与泛化",
      link: ["homework.html#hw2", "作业二：调学习率看震荡"],
    },
    {
      id: "overfit", n: 11, x: 890, y: 330, title: "过拟合", en: "Overfitting", ch: "第 14 / 19 章",
      sub: "记住训练集 / 容量", type: "eval",
      one: "训练集很好、测试集很差，说明模型记住的是样本，不是规律。容量越大、数据越少，越容易发生。",
      up: "MLP 容量：参数越多越容易记住",
      down: "泛化：正则、验证、更多数据",
      link: ["knowledge.html#ch14", "第 14 章：学习策略与过拟合"],
    },
    {
      id: "general", n: 12, x: 890, y: 120, title: "泛化", en: "Generalization", ch: "第 14 / 19 章",
      sub: "没见过的数据 / 正则", type: "eval",
      one: "泛化才是学习的目的：在没见过的数据上仍然好用。正则化、交叉验证、更多数据，都是为它服务。",
      up: "过拟合：需要被约束的对手",
      down: "大模型：规模与泛化的新问题",
      link: ["knowledge.html#ch14", "第 14 章：泛化与正则"],
    },
    {
      id: "trainval", n: 13, x: 890, y: 530, title: "训练 / 验证 / 测试", en: "Split", ch: "第 12 / 14 章",
      sub: "数据划分 / 评估", type: "eval",
      one: "把数据分成训练、验证、测试三份：训练学参数，验证调超参数，测试只用来最后交卷。混用会让准确率虚高。",
      up: "数据：样本要留出没见过的部分",
      down: "过拟合 / 泛化：用验证集判断",
      link: ["knowledge.html#ch12", "第 12 章：机器学习流程"],
    },
    {
      id: "foundation", n: 14, x: 1110, y: 60, title: "大模型", en: "Foundation Model", ch: "第 20 章",
      sub: "预训练 / 微调 / 对齐", type: "frontier",
      one: "规模化预训练 + 指令微调 + 对齐，带来通用能力，也带来幻觉、成本与治理问题。",
      up: "泛化 + 规模：更多数据与参数",
      down: "生成模型：从理解到生成",
      link: ["homework.html#hw1", "作业一：DeepSeek 使用观察"],
    },
    {
      id: "generative", n: 15, x: 1110, y: 300, title: "生成模型", en: "Generative", ch: "第 18 / 20 章",
      sub: "扩散 / 多模态", type: "frontier",
      one: "从「判断」走向「生成」：扩散模型逐步去噪，多模态模型把文字、图像、声音放进同一个表示空间。",
      up: "大模型：规模与通用表示",
      down: "应用：绘画、写作、语音、视频",
      link: ["painting.html", "去 AI 画坊看生成"],
    },
    {
      id: "app", n: 16, x: 1110, y: 640, title: "应用", en: "Applications", ch: "第 21–36 章",
      sub: "视觉 / 语音 / 生成 / 机器人", type: "frontier",
      one: "技术最终要落到具体任务：识别人脸、听懂语音、生成图像、控制机器人。任务会反过来定义评价标准。",
      up: "生成模型 / 大模型：通用能力",
      down: "回到问题：新的数据与新的约束",
      link: ["painting.html", "去 AI 画坊看生成"],
    },
  ];

  const EDGES = [
    { from: "data", to: "rep", type: "data" },
    { from: "rule", to: "data", type: "data", label: "两条路线" },
    { from: "data", to: "mlp", type: "data", label: "喂入" },
    { from: "rep", to: "neuron", type: "model" },
    { from: "neuron", to: "mlp", type: "model" },
    { from: "mlp", to: "arch", type: "model" },
    { from: "mlp", to: "loss", type: "train", label: "预测" },
    { from: "loss", to: "backprop", type: "train", label: "求梯度" },
    { from: "backprop", to: "optimizer", type: "train", label: "给方向" },
    { from: "optimizer", to: "lr", type: "train", label: "步长" },
    { from: "optimizer", to: "mlp", type: "train", label: "更新参数", feedback: true },
    { from: "mlp", to: "overfit", type: "eval", label: "容量", curve: [640, 190] },
    { from: "trainval", to: "overfit", type: "eval", label: "诊断" },
    { from: "trainval", to: "general", type: "eval", label: "泛化估计", curve: [1010, 340], feedback: true },
    { from: "overfit", to: "general", type: "eval", label: "正则/验证" },
    { from: "general", to: "foundation", type: "frontier", label: "规模" },
    { from: "foundation", to: "generative", type: "frontier", label: "生成" },
    { from: "generative", to: "app", type: "frontier", label: "落地" },
  ];

  const byId = {};
  NODES.forEach((n) => {
    byId[n.id] = n;
  });

  let scale = 1;
  let tx = 0;
  let ty = 0;
  let selected = "mlp";
  let filter = "all";
  let pathTimer = null;
  let drag = null;
  let pan = null;

  const PATH = [
    "data", "rep", "neuron", "mlp", "loss", "backprop", "optimizer",
    "lr", "overfit", "general", "foundation", "generative", "app",
  ];

  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

  function make(tag, attrs) {
    const el = document.createElementNS(NS, tag);
    if (attrs) {
      for (const k in attrs) el.setAttribute(k, attrs[k]);
    }
    return el;
  }

  function typeColor(t) {
    return TYPE_COLOR[t] || TYPE_COLOR.data;
  }

  function anchor(a, b) {
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    if (Math.abs(dx) >= Math.abs(dy) * 0.85) {
      const s = dx >= 0 ? 1 : -1;
      return { x1: a.x + s * 78, y1: a.y, x2: b.x - s * 78, y2: b.y, horiz: true, s };
    }
    const s = dy >= 0 ? 1 : -1;
    return { x1: a.x, y1: a.y + s * 30, x2: b.x, y2: b.y - s * 30, horiz: false, s };
  }

  function pathFor(a, b, edge) {
    const p = anchor(a, b);
    if (edge.curve) {
      const [cx, cy] = edge.curve;
      return {
        d: `M ${p.x1} ${p.y1} Q ${cx} ${cy} ${p.x2} ${p.y2}`,
        mid: [(p.x1 + 2 * cx + p.x2) / 4, (p.y1 + 2 * cy + p.y2) / 4],
      };
    }
    if (p.horiz) {
      const c = Math.max(46, Math.abs(p.x2 - p.x1) * 0.45);
      return {
        d: `M ${p.x1} ${p.y1} C ${p.x1 + p.s * c} ${p.y1}, ${p.x2 - p.s * c} ${p.y2}, ${p.x2} ${p.y2}`,
        mid: [(p.x1 + p.x2) / 2, (p.y1 + p.y2) / 2],
      };
    }
    const c = Math.max(40, Math.abs(p.y2 - p.y1) * 0.45);
    return {
      d: `M ${p.x1} ${p.y1} C ${p.x1} ${p.y1 + p.s * c}, ${p.x2} ${p.y2 - p.s * c}, ${p.x2} ${p.y2}`,
      mid: [(p.x1 + p.x2) / 2, (p.y1 + p.y2) / 2],
    };
  }

  function connected(id) {
    const set = new Set([id]);
    EDGES.forEach((e) => {
      if (e.from === id) set.add(e.to);
      if (e.to === id) set.add(e.from);
    });
    return set;
  }

  function renderEdges() {
    edgesLayer.innerHTML = "";
    const near = connected(selected);
    EDGES.forEach((e) => {
      const a = byId[e.from];
      const b = byId[e.to];
      if (!a || !b) return;
      const { d, mid } = pathFor(a, b, e);
      const path = make("path", {
        d,
        class: `map-edge ${e.type}${e.feedback ? " feedback" : ""}${near.has(e.from) && near.has(e.to) ? " is-on" : ""}`,
        "data-type": e.type,
        "marker-end": "url(#mapArrow)",
      });
      edgesLayer.appendChild(path);
      if (e.label) {
        const label = make("text", {
          x: mid[0],
          y: mid[1] - 7,
          class: "edge-label",
          "data-type": e.type,
          "text-anchor": "middle",
        });
        label.textContent = e.label;
        edgesLayer.appendChild(label);
      }
    });
  }

  function renderNodes() {
    nodesLayer.innerHTML = "";
    const near = connected(selected);
    NODES.forEach((n) => {
      const g = make("g", {
        class: `map-node${selected === n.id ? " is-on" : ""}${near.has(n.id) ? "" : " is-dim"}`,
        transform: `translate(${n.x} ${n.y})`,
        "data-id": n.id,
        "data-type": n.type,
        tabindex: "0",
        role: "button",
        "aria-label": `${n.title}：${n.sub}`,
        style: `--c:${typeColor(n.type)}`,
      });
      g.innerHTML = `
        <rect x="-78" y="-30" width="156" height="60" rx="10"></rect>
        <circle cx="-63" cy="-14" r="3"></circle>
        <text class="node-title" x="-52" y="-2">${n.title}</text>
        <text class="node-sub" x="-52" y="15">${n.sub}</text>
      `;
      g.addEventListener("pointerdown", (e) => onNodeDown(e, n));
      g.addEventListener("pointerenter", (e) => showTip(n, e));
      g.addEventListener("pointermove", (e) => moveTip(e));
      g.addEventListener("pointerleave", hideTip);
      g.addEventListener("click", (e) => {
        e.stopPropagation();
        if (!drag || !drag.moved) select(n.id);
      });
      g.addEventListener("keydown", (e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          select(n.id);
        }
      });
      nodesLayer.appendChild(g);
    });
  }

  function renderDetail() {
    const n = byId[selected];
    const type = TYPE_LABEL[n.type] || "";
    detail.innerHTML = `
      <div class="md-kicker"><span>节点 ${String(n.n).padStart(2, "0")} / ${NODES.length}</span><em>${type} · 教材 ${n.ch}</em></div>
      <div class="md-head"><h3>${n.title}</h3><span>${n.en}</span></div>
      <p class="md-one">${n.one}</p>
      <div class="md-grid">
        <div><dt>上游</dt><dd>${n.up}</dd></div>
        <div><dt>下游</dt><dd>${n.down}</dd></div>
      </div>
      <a class="md-link" href="${n.link[0]}">${n.link[1]} <span>→</span></a>
    `;
  }

  function select(id, keepPlaying) {
    if (!byId[id]) return;
    if (!keepPlaying) stopPlay();
    selected = id;
    renderEdges();
    renderNodes();
    renderDetail();
    applyFilter();
    document.querySelectorAll("#mapIndex button").forEach((b) => {
      b.classList.toggle("is-on", b.dataset.index === id);
    });
  }

  function renderIndex() {
    const box = document.getElementById("mapIndex");
    if (!box) return;
    box.innerHTML = NODES.map(
      (n) => `<button type="button" data-index="${n.id}" style="--c:${typeColor(n.type)}"${
        n.id === selected ? ' class="is-on"' : ""
      }><b>${String(n.n).padStart(2, "0")}</b><span>${n.title}</span></button>`
    ).join("");
  }

  function applyFilter() {
    nodesLayer.querySelectorAll(".map-node").forEach((g) => {
      g.classList.toggle("is-filtered", filter !== "all" && g.dataset.type !== filter);
    });
    edgesLayer.querySelectorAll(".map-edge, .edge-label").forEach((el) => {
      el.classList.toggle("is-filtered", filter !== "all" && el.dataset.type !== filter);
    });
  }

  function stopPlay() {
    if (pathTimer) {
      clearTimeout(pathTimer);
      pathTimer = null;
    }
    const btn = document.getElementById("mapPlay");
    if (btn) {
      btn.classList.remove("is-playing");
      btn.setAttribute("aria-pressed", "false");
      btn.textContent = "▶ 沿主线走一遍";
    }
  }

  function startPlay() {
    stopPlay();
    filter = "all";
    document.querySelectorAll("[data-filter]").forEach((b) => b.classList.toggle("is-on", b.dataset.filter === "all"));
    const btn = document.getElementById("mapPlay");
    if (!btn) return;
    let i = 0;
    btn.classList.add("is-playing");
    btn.setAttribute("aria-pressed", "true");
    const step = () => {
      select(PATH[i], true);
      btn.textContent = `⏸ 暂停 · ${i + 1}/${PATH.length}`;
      i++;
      if (i < PATH.length) {
        pathTimer = setTimeout(step, 1350);
      } else {
        pathTimer = setTimeout(stopPlay, 1500);
      }
    };
    step();
  }

  function applyTransform() {
    viewport.setAttribute("transform", `translate(${tx} ${ty}) scale(${scale})`);
  }

  function zoomAt(factor, cx = W / 2, cy = H / 2) {
    const ns = clamp(scale * factor, 0.62, 2.2);
    const mx = (cx - tx) / scale;
    const my = (cy - ty) / scale;
    tx = cx - mx * ns;
    ty = cy - my * ns;
    scale = ns;
    applyTransform();
  }

  function svgPoint(e) {
    const r = svg.getBoundingClientRect();
    return { x: ((e.clientX - r.left) / r.width) * W, y: ((e.clientY - r.top) / r.height) * H };
  }

  function mapPoint(e) {
    const p = svgPoint(e);
    return { x: (p.x - tx) / scale, y: (p.y - ty) / scale };
  }

  function onNodeDown(e, n) {
    e.stopPropagation();
    const p = mapPoint(e);
    drag = { id: n.id, dx: n.x - p.x, dy: n.y - p.y, moved: false, x: e.clientX, y: e.clientY };
    try {
      svg.setPointerCapture(e.pointerId);
    } catch (err) {
      /* ignore */
    }
    svg.classList.add("drag");
    hideTip();
  }

  svg.addEventListener("pointerdown", (e) => {
    if (e.target.closest(".map-node")) return;
    pan = { x: e.clientX, y: e.clientY, tx, ty };
    svg.classList.add("drag");
    try {
      svg.setPointerCapture(e.pointerId);
    } catch (err) {
      /* ignore */
    }
  });

  svg.addEventListener("pointermove", (e) => {
    if (drag) {
      if (Math.abs(e.clientX - drag.x) + Math.abs(e.clientY - drag.y) > 3) drag.moved = true;
      const p = mapPoint(e);
      const n = byId[drag.id];
      n.x = clamp(p.x + drag.dx, 85, W - 85);
      n.y = clamp(p.y + drag.dy, 40, H - 40);
      const g = nodesLayer.querySelector(`[data-id="${n.id}"]`);
      if (g) g.setAttribute("transform", `translate(${n.x} ${n.y})`);
      renderEdges();
      return;
    }
    if (pan) {
      const r = svg.getBoundingClientRect();
      tx = pan.tx + ((e.clientX - pan.x) / r.width) * W;
      ty = pan.ty + ((e.clientY - pan.y) / r.height) * H;
      applyTransform();
    }
  });

  function endPointer() {
    if (drag && !drag.moved) select(drag.id);
    drag = null;
    pan = null;
    svg.classList.remove("drag");
  }
  svg.addEventListener("pointerup", endPointer);
  svg.addEventListener("pointercancel", endPointer);

  /* 工具提示 */
  function showTip(n, e) {
    tip.hidden = false;
    tip.innerHTML = `<b>${n.title}</b><span>${n.sub}</span>`;
    moveTip(e);
  }
  function hideTip() {
    tip.hidden = true;
  }
  function moveTip(e) {
    if (tip.hidden) return;
    const r = canvas.getBoundingClientRect();
    let x = e.clientX - r.left + 14;
    let y = e.clientY - r.top + 14;
    if (x + 200 > r.width) x = e.clientX - r.left - 200;
    if (y + 70 > r.height) y = e.clientY - r.top - 70;
    tip.style.left = Math.max(8, x) + "px";
    tip.style.top = Math.max(8, y) + "px";
  }

  /* 控制按钮 */
  canvas.addEventListener(
    "wheel",
    (e) => {
      e.preventDefault();
      const p = svgPoint(e);
      zoomAt(e.deltaY < 0 ? 1.1 : 1 / 1.1, p.x, p.y);
    },
    { passive: false }
  );

  document.querySelectorAll("[data-map]").forEach((b) => {
    b.addEventListener("click", () => {
      const act = b.dataset.map;
      if (act === "in") zoomAt(1.2);
      else if (act === "out") zoomAt(1 / 1.2);
      else {
        scale = 1;
        tx = 0;
        ty = 0;
        applyTransform();
      }
    });
  });

  document.querySelectorAll("[data-filter]").forEach((b) => {
    b.addEventListener("click", () => {
      stopPlay();
      filter = b.dataset.filter;
      document.querySelectorAll("[data-filter]").forEach((x) => x.classList.toggle("is-on", x === b));
      if (filter !== "all") {
        const first = NODES.find((n) => n.type === filter);
        if (first) select(first.id);
      } else {
        applyFilter();
      }
    });
  });

  const playBtn = document.getElementById("mapPlay");
  if (playBtn) {
    playBtn.addEventListener("click", () => {
      if (pathTimer) stopPlay();
      else startPlay();
    });
  }

  const indexBox = document.getElementById("mapIndex");
  if (indexBox) {
    indexBox.addEventListener("click", (e) => {
      const b = e.target.closest("[data-index]");
      if (b) select(b.dataset.index);
    });
  }

  /* 初始化 */
  applyTransform();
  renderEdges();
  renderNodes();
  renderDetail();
  renderIndex();
  applyFilter();
})();
