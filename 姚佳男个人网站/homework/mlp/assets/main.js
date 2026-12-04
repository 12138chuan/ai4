/* =========================================================
   多层感知机 MLP · 交互脚本
   姚佳男 / 苏州大学 2026 级人工智能 / 学号 2662404078
   全部计算在浏览器本地完成，无任何网络请求。
   ========================================================= */
(() => {
  "use strict";

  /* ---------------- 小工具 ---------------- */
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const lerp = (a, b, t) => a + (b - a) * t;

  // 可复现的伪随机数
  function mulberry32(seed) {
    let a = seed >>> 0;
    return function () {
      a |= 0; a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  function randn(rng = Math.random) {
    let u = 0, v = 0;
    while (u === 0) u = rng();
    while (v === 0) v = rng();
    return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
  }

  // 高清屏适配：内部坐标固定，物理像素放大
  function prep(canvas) {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    if (!canvas.dataset.w) {
      canvas.dataset.w = canvas.width;
      canvas.dataset.h = canvas.height;
    }
    const w = +canvas.dataset.w;
    const h = +canvas.dataset.h;
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    const ctx = canvas.getContext("2d");
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    return { ctx, w, h };
  }

  const COL = {
    cyan: "#39d5ff",
    violet: "#8b9dff",
    warm: "#ffb26b",
    pink: "#ff7ab6",
    green: "#4ade9b",
    grid: "rgba(255,255,255,0.06)",
    axis: "rgba(255,255,255,0.22)",
    text: "rgba(220,232,255,0.55)",
  };

  /* =========================================================
     0. 滚动进度 + 入场动画 + 导航高亮
     ========================================================= */
  const progressBar = $("#scrollProgress");
  function onScroll() {
    const h = document.documentElement;
    const max = h.scrollHeight - h.clientHeight;
    progressBar.style.width = (max > 0 ? (h.scrollTop / max) * 100 : 0) + "%";
  }
  window.addEventListener("scroll", onScroll, { passive: true });
  onScroll();

  const revealObserver = new IntersectionObserver(
    (entries) => {
      entries.forEach((e) => {
        if (e.isIntersecting) {
          e.target.classList.add("in");
          revealObserver.unobserve(e.target);
        }
      });
    },
    { threshold: 0.12, rootMargin: "0px 0px -60px 0px" }
  );
  $$(".section, .card, .mini-card, .sum-item").forEach((el) => {
    el.classList.add("reveal");
    revealObserver.observe(el);
  });

  const navLinks = $$(".nav a");
  const sectionById = new Map(
    navLinks.map((a) => [a.getAttribute("href").slice(1), a])
  );
  const navObserver = new IntersectionObserver(
    (entries) => {
      entries.forEach((e) => {
        if (!e.isIntersecting) return;
        const link = sectionById.get(e.target.id);
        if (!link) return;
        navLinks.forEach((a) => a.classList.remove("active"));
        link.classList.add("active");
      });
    },
    { rootMargin: "-45% 0px -45% 0px" }
  );
  $$("section[id]").forEach((s) => navObserver.observe(s));

  /* =========================================================
     1. Hero 网络图
     ========================================================= */
  (function heroNetwork() {
    const svg = $(".net-svg");
    if (!svg) return;
    const layers = [3, 5, 5, 2];
    const xs = [30, 150, 270, 390];
    const VB_H = 320;

    const nodePos = layers.map((n, li) => {
      const pts = [];
      const gap = n === 1 ? 0 : Math.min(62, 260 / (n - 1));
      const top = VB_H / 2 - (gap * (n - 1)) / 2;
      for (let i = 0; i < n; i++) pts.push({ x: xs[li], y: top + i * gap });
      return pts;
    });

    const edgesG = $$(".edge-set", svg);
    const nodesG = $$(".nodes > g", svg);

    // 边
    for (let li = 0; li < layers.length - 1; li++) {
      const g = edgesG[li];
      nodePos[li].forEach((a) => {
        nodePos[li + 1].forEach((b) => {
          const line = document.createElementNS("http://www.w3.org/2000/svg", "line");
          line.setAttribute("x1", a.x); line.setAttribute("y1", a.y);
          line.setAttribute("x2", b.x); line.setAttribute("y2", b.y);
          line.setAttribute("class", "net-edge");
          line.style.animationDelay = (li * -1.1 + Math.random() * -3).toFixed(2) + "s";
          g.appendChild(line);
        });
      });
    }
    // 节点
    nodePos.forEach((pts, li) => {
      const g = nodesG[li];
      pts.forEach((p) => {
        const c = document.createElementNS("http://www.w3.org/2000/svg", "circle");
        c.setAttribute("cx", p.x); c.setAttribute("cy", p.y); c.setAttribute("r", 6.5);
        c.setAttribute("class", "net-node");
        g.appendChild(c);
      });
    });

    // 周期性的“信号”脉冲
    const circles = $$(".net-node", svg);
    setInterval(() => {
      nodePos.forEach((pts, li) => {
        setTimeout(() => {
          circles.forEach((c) => c.classList.remove("on"));
          const layerCircles = Array.from(nodesG[li].children);
          layerCircles.forEach((c, k) => {
            if (Math.random() > 0.35) c.classList.add("on");
          });
        }, li * 170);
      });
    }, 2400);
  })();

  /* =========================================================
     2. 单神经元 + 决策线
     ========================================================= */
  (function neuron() {
    const canvas = $("#neuronCanvas");
    if (!canvas) return;
    const { ctx, w, h } = prep(canvas);
    const R = 1.6; // 坐标范围 [-R, R]

    const toPx = (x) => ((x + R) / (2 * R)) * w;
    const toPy = (y) => ((R - y) / (2 * R)) * h;

    const els = {
      w1: $("#w1"), w2: $("#w2"), b: $("#b"),
      w1Val: $("#w1Val"), w2Val: $("#w2Val"), bVal: $("#bVal"),
    };

    function read() {
      return {
        w1: parseFloat(els.w1.value),
        w2: parseFloat(els.w2.value),
        b: parseFloat(els.b.value),
      };
    }

    function draw() {
      const { w1, w2, b } = read();
      els.w1Val.textContent = w1.toFixed(2);
      els.w2Val.textContent = w2.toFixed(2);
      els.bVal.textContent = b.toFixed(2);

      ctx.clearRect(0, 0, w, h);

      // 背景网格
      ctx.strokeStyle = COL.grid;
      ctx.lineWidth = 1;
      for (let i = -4; i <= 4; i++) {
        const gx = toPx((i / 4) * R);
        const gy = toPy((i / 4) * R);
        ctx.beginPath(); ctx.moveTo(gx, 0); ctx.lineTo(gx, h); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(0, gy); ctx.lineTo(w, gy); ctx.stroke();
      }

      // 半平面着色（按 8×8 像素块）
      const block = 8;
      for (let py = 0; py < h; py += block) {
        for (let px = 0; px < w; px += block) {
          const x = (px / w) * 2 * R - R;
          const y = R - (py / h) * 2 * R;
          const z = w1 * x + w2 * y + b;
          ctx.fillStyle = z > 0 ? "rgba(57,213,255,0.075)" : "rgba(255,178,107,0.06)";
          ctx.fillRect(px, py, block, block);
        }
      }

      // 决策线 w1x + w2y + b = 0
      ctx.strokeStyle = "rgba(255,255,255,0.9)";
      ctx.lineWidth = 2;
      ctx.beginPath();
      if (Math.abs(w2) > 1e-6) {
        const x1 = -R, x2 = R;
        const y1 = -(w1 * x1 + b) / w2;
        const y2 = -(w1 * x2 + b) / w2;
        ctx.moveTo(toPx(x1), toPy(y1));
        ctx.lineTo(toPx(x2), toPy(y2));
        ctx.stroke();
      } else if (Math.abs(w1) > 1e-6) {
        const x = -b / w1;
        ctx.moveTo(toPx(x), 0);
        ctx.lineTo(toPx(x), h);
        ctx.stroke();
      }

      // 坐标轴
      ctx.strokeStyle = COL.axis;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(toPx(0), 0); ctx.lineTo(toPx(0), h);
      ctx.moveTo(0, toPy(0)); ctx.lineTo(w, toPy(0));
      ctx.stroke();

      // 法向量示意
      const len = Math.hypot(w1, w2);
      if (len > 1e-6) {
        const cx = toPx(-(w1 * b) / (len * len));
        const cy = toPy(-(w2 * b) / (len * len));
        const ux = (w1 / len) * 46;
        const uy = -(w2 / len) * 46;
        ctx.strokeStyle = "rgba(255,178,107,0.9)";
        ctx.fillStyle = "rgba(255,178,107,0.9)";
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(cx, cy); ctx.lineTo(cx + ux, cy + uy); ctx.stroke();
        ctx.beginPath();
        ctx.arc(cx + ux, cy + uy, 3.4, 0, Math.PI * 2);
        ctx.fill();
      }

      // 标签
      ctx.fillStyle = COL.text;
      ctx.font = "11px ui-monospace, Consolas, monospace";
      ctx.fillText("z > 0 · a > 0.5", 12, 20);
      ctx.fillStyle = "rgba(255,178,107,0.8)";
      ctx.fillText("z < 0 · a < 0.5", 12, h - 14);
    }

    [els.w1, els.w2, els.b].forEach((el) => el.addEventListener("input", draw));
    $("#neuronReset").addEventListener("click", () => {
      els.w1.value = 1; els.w2.value = 1; els.b.value = 0; draw();
    });
    draw();
  })();

  /* =========================================================
     3. 网络结构图
     ========================================================= */
  (function arch() {
    const svg = $("#archSvg");
    if (!svg) return;
    const layers = [2, 5, 5, 2];
    const xs = [70, 230, 400, 570];
    const H = 360;

    const pos = layers.map((n, li) => {
      const pts = [];
      const gap = Math.min(66, 250 / Math.max(n - 1, 1));
      const top = H / 2 - (gap * (n - 1)) / 2;
      for (let i = 0; i < n; i++) pts.push({ x: xs[li], y: top + i * gap });
      return pts;
    });

    const edgesG = $(".arch-edges", svg);
    const nodesG = $(".arch-nodes", svg);
    const edgeGroups = [];

    for (let li = 0; li < layers.length - 1; li++) {
      const g = document.createElementNS("http://www.w3.org/2000/svg", "g");
      pos[li].forEach((a) => {
        pos[li + 1].forEach((b) => {
          const l = document.createElementNS("http://www.w3.org/2000/svg", "line");
          l.setAttribute("x1", a.x); l.setAttribute("y1", a.y);
          l.setAttribute("x2", b.x); l.setAttribute("y2", b.y);
          l.setAttribute("class", "arch-edge");
          g.appendChild(l);
        });
      });
      edgesG.appendChild(g);
      edgeGroups.push(g);
    }

    pos.forEach((pts, li) => {
      pts.forEach((p) => {
        const c = document.createElementNS("http://www.w3.org/2000/svg", "circle");
        c.setAttribute("cx", p.x); c.setAttribute("cy", p.y); c.setAttribute("r", 8);
        c.setAttribute("class",
          "arch-node" + (li === 0 ? " input" : li === layers.length - 1 ? " output" : ""));
        nodesG.appendChild(c);
      });
    });

    // 逐层点亮的“前向传播”动画
    let step = 0;
    function tick() {
      step = (step + 1) % (layers.length + 1);
      edgeGroups.forEach((g, i) => {
        Array.from(g.children).forEach((l) => {
          l.classList.toggle("lit", i < step);
        });
      });
    }
    tick();
    setInterval(tick, 1100);
  })();

  /* =========================================================
     4. 神经网络核心（可复用给前向演示与实验室）
     ========================================================= */
  function applyAct(name, z) {
    switch (name) {
      case "tanh": return Math.tanh(z);
      case "relu": return z > 0 ? z : 0;
      case "leaky": return z > 0 ? z : 0.1 * z;
      case "sigmoid": return 1 / (1 + Math.exp(-z));
      default: return z;
    }
  }
  function dAct(name, z) {
    switch (name) {
      case "tanh": { const t = Math.tanh(z); return 1 - t * t; }
      case "relu": return z > 0 ? 1 : 0;
      case "leaky": return z > 0 ? 1 : 0.1;
      case "sigmoid": { const s = 1 / (1 + Math.exp(-z)); return s * (1 - s); }
      default: return 1;
    }
  }
  function softmax(logits) {
    let max = -Infinity;
    for (let i = 0; i < logits.length; i++) max = Math.max(max, logits[i]);
    const out = new Float64Array(logits.length);
    let sum = 0;
    for (let i = 0; i < logits.length; i++) {
      const e = Math.exp(logits[i] - max);
      out[i] = e; sum += e;
    }
    for (let i = 0; i < out.length; i++) out[i] /= sum;
    return out;
  }

  class MLP {
    constructor(sizes, act = "tanh", seed = 1) {
      this.sizes = sizes.slice();
      this.act = act;
      this.rng = mulberry32(seed);
      this.layers = [];
      this.t = 0;
      for (let i = 0; i < sizes.length - 1; i++) {
        const nIn = sizes[i], nOut = sizes[i + 1];
        const scale = Math.sqrt(2 / (nIn + nOut));
        const W = new Float64Array(nIn * nOut);
        for (let k = 0; k < W.length; k++) W[k] = randn(this.rng) * scale;
        const b = new Float64Array(nOut);
        this.layers.push({
          nIn, nOut, W, b,
          mW: new Float64Array(nIn * nOut), vW: new Float64Array(nIn * nOut),
          mb: new Float64Array(nOut), vb: new Float64Array(nOut),
          gW: new Float64Array(nIn * nOut), gb: new Float64Array(nOut),
        });
      }
    }

    get paramCount() {
      return this.layers.reduce((s, L) => s + L.W.length + L.b.length, 0);
    }

    forward(x) {
      let a = x;
      const cache = [];
      for (let li = 0; li < this.layers.length; li++) {
        const L = this.layers[li];
        const z = new Float64Array(L.nOut);
        for (let j = 0; j < L.nOut; j++) {
          let s = L.b[j];
          const off = j * L.nIn;
          for (let i = 0; i < L.nIn; i++) s += L.W[off + i] * a[i];
          z[j] = s;
        }
        const isLast = li === this.layers.length - 1;
        const act = isLast ? "linear" : this.act;
        const out = new Float64Array(L.nOut);
        for (let j = 0; j < L.nOut; j++) out[j] = applyAct(act, z[j]);
        cache.push({ a, z, out, act });
        a = out;
      }
      return { logits: a, cache };
    }

    probs(x) {
      return softmax(this.forward(x).logits);
    }

    // 全批量 + 交叉熵 + Adam
    trainStep(X, Y, lr) {
      const n = X.length;
      const L = this.layers.length;
      const grads = this.layers.map((l) => ({
        gW: new Float64Array(l.W.length),
        gb: new Float64Array(l.b.length),
      }));
      let loss = 0;

      for (let k = 0; k < n; k++) {
        const x = X[k], y = Y[k];
        const { logits, cache } = this.forward(x);
        const p = softmax(logits);
        loss += -Math.log(Math.max(p[y], 1e-12));

        let dA = new Float64Array(p);
        dA[y] -= 1;

        for (let li = L - 1; li >= 0; li--) {
          const Ly = this.layers[li];
          const c = cache[li];
          const dZ = new Float64Array(Ly.nOut);
          for (let j = 0; j < Ly.nOut; j++) dZ[j] = dA[j] * dAct(c.act, c.z[j]);

          const g = grads[li];
          for (let j = 0; j < Ly.nOut; j++) {
            const off = j * Ly.nIn;
            const dz = dZ[j];
            g.gb[j] += dz;
            for (let i = 0; i < Ly.nIn; i++) g.gW[off + i] += dz * c.a[i];
          }

          if (li > 0) {
            const dPrev = new Float64Array(Ly.nIn);
            for (let j = 0; j < Ly.nOut; j++) {
              const off = j * Ly.nIn;
              const dz = dZ[j];
              for (let i = 0; i < Ly.nIn; i++) dPrev[i] += Ly.W[off + i] * dz;
            }
            dA = dPrev;
          }
        }
      }

      // Adam
      this.t += 1;
      const b1 = 0.9, b2 = 0.999, eps = 1e-8;
      const bc1 = 1 - Math.pow(b1, this.t);
      const bc2 = 1 - Math.pow(b2, this.t);

      for (let li = 0; li < L; li++) {
        const Ly = this.layers[li];
        const g = grads[li];

        for (let k = 0; k < Ly.W.length; k++) {
          const grad = g.gW[k] / n;
          Ly.mW[k] = b1 * Ly.mW[k] + (1 - b1) * grad;
          Ly.vW[k] = b2 * Ly.vW[k] + (1 - b2) * grad * grad;
          Ly.W[k] -= (lr * (Ly.mW[k] / bc1)) / (Math.sqrt(Ly.vW[k] / bc2) + eps);
        }
        for (let k = 0; k < Ly.b.length; k++) {
          const grad = g.gb[k] / n;
          Ly.mb[k] = b1 * Ly.mb[k] + (1 - b1) * grad;
          Ly.vb[k] = b2 * Ly.vb[k] + (1 - b2) * grad * grad;
          Ly.b[k] -= (lr * (Ly.mb[k] / bc1)) / (Math.sqrt(Ly.vb[k] / bc2) + eps);
        }
      }

      return loss / n;
    }
  }

  const fmt = (arr) => "[" + Array.from(arr).map((v) => v.toFixed(2)).join(", ") + "]";

  /* =========================================================
     5. 前向传播演示
     ========================================================= */
  (function forwardDemo() {
    const net = new MLP([2, 3, 3, 2], "tanh", 20260608);
    const x = new Float64Array([1.0, 0.5]);

    const steps = $$(".fstep");
    const els = {
      fIn: $("#fIn"), fZ1: $("#fZ1"), fA1: $("#fA1"),
      fZ2: $("#fZ2"), fA2: $("#fA2"), fZ3: $("#fZ3"), fOut: $("#fOut"),
    };
    const hint = $("#forwardHint");

    const { logits, cache } = net.forward(x);
    const probs = softmax(logits);

    els.fIn.textContent = "x = " + fmt(x);
    els.fZ1.textContent = "z¹ = " + fmt(cache[0].z);
    els.fA1.textContent = "h¹ = tanh(z¹) = " + fmt(cache[0].out);
    els.fZ2.textContent = "z² = " + fmt(cache[1].z);
    els.fA2.textContent = "h² = tanh(z²) = " + fmt(cache[1].out);
    els.fZ3.textContent = "z³ = " + fmt(logits);
    els.fOut.textContent =
      "ŷ = softmax = [" + Array.from(probs).map((v) => (v * 100).toFixed(1) + "%").join(", ") + "]";

    let cur = -1;

    function render() {
      steps.forEach((el, i) => {
        el.classList.toggle("active", i === cur);
        el.classList.toggle("done", i < cur);
      });
      if (cur === -1) {
        hint.textContent = "这是一个随机初始化的小网络（2→3→3→2），数字每次刷新都会变。";
      } else if (cur === 0) {
        hint.textContent = "输入只是一个二维向量，比如一帧图像的两个特征。";
      } else if (cur === 1) {
        hint.textContent = "先做矩阵乘法 W¹x，加上偏置，再逐元素过 tanh。";
      } else if (cur === 2) {
        hint.textContent = "同样的操作重复一遍。注意：这里没有任何“跨神经元”的交互。";
      } else {
        hint.textContent = "输出两个数 → softmax → 概率。最大的一项才是预测类别。";
      }
    }

    $("#forwardNext").addEventListener("click", () => {
      cur = cur >= steps.length - 1 ? -1 : cur + 1;
      render();
    });
    $("#forwardReset").addEventListener("click", () => {
      cur = -1; render();
    });
    render();
  })();

  /* =========================================================
     6. 激活函数图
     ========================================================= */
  (function activation() {
    const canvas = $("#actCanvas");
    if (!canvas) return;
    const { ctx, w, h } = prep(canvas);
    const XR = 4.2, YR = 1.8;
    const active = new Set(["sigmoid", "tanh", "relu", "leaky"]);

    const defs = {
      sigmoid: { color: COL.cyan, f: (x) => 1 / (1 + Math.exp(-x)), d: (x) => { const s = 1 / (1 + Math.exp(-x)); return s * (1 - s); } },
      tanh: { color: COL.violet, f: (x) => Math.tanh(x), d: (x) => 1 - Math.tanh(x) ** 2 },
      relu: { color: COL.warm, f: (x) => (x > 0 ? x : 0), d: (x) => (x > 0 ? 1 : 0) },
      leaky: { color: COL.pink, f: (x) => (x > 0 ? x : 0.1 * x), d: (x) => (x > 0 ? 1 : 0.1) },
    };

    const px = (x) => ((x + XR) / (2 * XR)) * w;
    const py = (y) => ((YR - y) / (2 * YR)) * h;

    function draw() {
      ctx.clearRect(0, 0, w, h);

      // 网格
      ctx.strokeStyle = COL.grid;
      ctx.lineWidth = 1;
      for (let i = -4; i <= 4; i++) {
        ctx.beginPath(); ctx.moveTo(px(i), 0); ctx.lineTo(px(i), h); ctx.stroke();
      }
      for (let i = -1; i <= 1; i++) {
        ctx.beginPath(); ctx.moveTo(0, py(i)); ctx.lineTo(w, py(i)); ctx.stroke();
      }

      // 坐标轴
      ctx.strokeStyle = COL.axis;
      ctx.beginPath();
      ctx.moveTo(px(0), 0); ctx.lineTo(px(0), h);
      ctx.moveTo(0, py(0)); ctx.lineTo(w, py(0));
      ctx.stroke();

      // 刻度
      ctx.fillStyle = COL.text;
      ctx.font = "10px ui-monospace, Consolas, monospace";
      ctx.fillText("x", w - 14, py(0) - 6);
      ctx.fillText("1", 6, py(1) - 4);
      ctx.fillText("-1", 4, py(-1) + 12);

      const N = 320;
      for (const key of Object.keys(defs)) {
        if (!active.has(key)) continue;
        const d = defs[key];

        // 导数（虚线）
        ctx.save();
        ctx.setLineDash([4, 5]);
        ctx.strokeStyle = d.color;
        ctx.globalAlpha = 0.4;
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        for (let i = 0; i <= N; i++) {
          const x = -XR + (2 * XR * i) / N;
          const y = clamp(d.d(x), -YR, YR);
          if (i === 0) ctx.moveTo(px(x), py(y)); else ctx.lineTo(px(x), py(y));
        }
        ctx.stroke();
        ctx.restore();

        // 函数本体
        ctx.strokeStyle = d.color;
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        for (let i = 0; i <= N; i++) {
          const x = -XR + (2 * XR * i) / N;
          const y = clamp(d.f(x), -YR, YR);
          if (i === 0) ctx.moveTo(px(x), py(y)); else ctx.lineTo(px(x), py(y));
        }
        ctx.stroke();
      }
    }

    $$(".legend-item").forEach((btn) => {
      btn.addEventListener("click", () => {
        const key = btn.dataset.act;
        if (active.has(key)) {
          if (active.size === 1) return;
          active.delete(key);
          btn.classList.remove("active");
        } else {
          active.add(key);
          btn.classList.add("active");
        }
        draw();
      });
    });

    draw();
  })();

  /* =========================================================
     7. 梯度下降一维演示
     ========================================================= */
  (function gradientDescent() {
    const canvas = $("#gdCanvas");
    if (!canvas) return;
    const { ctx, w, h } = prep(canvas);

    const XR = 3.2, YR = 6.4;
    const f = (x) => 0.5 * x * x + 1.15 + 0.2 * Math.sin(3 * x);
    const df = (x) => x + 0.6 * Math.cos(3 * x);

    const px = (x) => ((x + XR) / (2 * XR)) * w;
    const py = (y) => h - (y / YR) * h;

    let wpos = -2.55;
    let path = [wpos];
    let running = false;
    let timer = null;

    const lrInput = $("#lr");
    const lrVal = $("#lrVal");
    const hint = $("#gdHint");

    function stepOnce() {
      const lr = parseFloat(lrInput.value);
      const g = df(wpos);
      const next = wpos - lr * g;
      path.push(next);
      wpos = next;
      if (path.length > 90) path.shift();
      if (Math.abs(wpos) > XR * 1.6 || !isFinite(wpos)) {
        running = false; clearInterval(timer);
        $("#gdReset").textContent = "重新开始";
        draw();
        hint.textContent = "发散了：学习率太大，一步跨过了谷底并越飞越远。";
        return;
      }
      if (Math.abs(g) < 0.02 || path.length > 80) {
        running = false; clearInterval(timer);
        $("#gdReset").textContent = "重新开始";
      }
      draw();
    }

    function draw() {
      const lr = parseFloat(lrInput.value);
      lrVal.textContent = lr.toFixed(2);

      ctx.clearRect(0, 0, w, h);

      // 网格
      ctx.strokeStyle = COL.grid;
      for (let i = -3; i <= 3; i++) {
        ctx.beginPath(); ctx.moveTo(px(i), 0); ctx.lineTo(px(i), h); ctx.stroke();
      }
      for (let i = 0; i <= 6; i++) {
        ctx.beginPath(); ctx.moveTo(0, py(i)); ctx.lineTo(w, py(i)); ctx.stroke();
      }

      // 损失曲线
      const grad = ctx.createLinearGradient(0, 0, 0, h);
      grad.addColorStop(0, "rgba(57,213,255,0.30)");
      grad.addColorStop(1, "rgba(57,213,255,0)");
      ctx.beginPath();
      for (let i = 0; i <= 300; i++) {
        const x = -XR + (2 * XR * i) / 300;
        const y = f(x);
        if (i === 0) ctx.moveTo(px(x), py(y)); else ctx.lineTo(px(x), py(y));
      }
      ctx.strokeStyle = COL.cyan;
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.lineTo(px(XR), h); ctx.lineTo(px(-XR), h); ctx.closePath();
      ctx.fillStyle = grad;
      ctx.fill();

      // 轨迹
      ctx.strokeStyle = "rgba(255,178,107,0.45)";
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      path.forEach((p, i) => {
        const x = px(clamp(p, -XR, XR));
        const y = py(clamp(f(clamp(p, -XR, XR)), 0, YR));
        if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
      });
      ctx.stroke();

      if (path.length > 1) {
        ctx.fillStyle = "rgba(255,178,107,0.35)";
        path.slice(0, -1).forEach((p) => {
          if (Math.abs(p) > XR) return;
          ctx.beginPath();
          ctx.arc(px(p), py(f(p)), 2.6, 0, Math.PI * 2);
          ctx.fill();
        });
      }

      // 当前位置
      if (Math.abs(wpos) <= XR) {
        const x = px(wpos), y = py(f(wpos));
        const g2 = ctx.createRadialGradient(x, y, 0, x, y, 22);
        g2.addColorStop(0, "rgba(255,178,107,0.55)");
        g2.addColorStop(1, "rgba(255,178,107,0)");
        ctx.fillStyle = g2;
        ctx.beginPath(); ctx.arc(x, y, 22, 0, Math.PI * 2); ctx.fill();

        ctx.fillStyle = "#ffb26b";
        ctx.beginPath(); ctx.arc(x, y, 5.5, 0, Math.PI * 2); ctx.fill();
      }

      // 提示
      if (lr >= 1.0) {
        hint.textContent = "当前状态：危险区，很可能发散或来回震荡。";
      } else if (lr >= 0.65) {
        hint.textContent = "当前状态：震荡，球在谷底两侧来回跳。";
      } else {
        hint.textContent = "当前状态：稳定下降。";
      }
      hint.textContent += `　（η=${lr.toFixed(2)}）`;
    }

    function start() {
      if (running) return;
      running = true;
      $("#gdReset").textContent = "停止";
      timer = setInterval(stepOnce, 240);
    }

    $("#gdReset").addEventListener("click", () => {
      if (running) {
        running = false;
        clearInterval(timer);
        $("#gdReset").textContent = "继续";
        return;
      }
      if (Math.abs(wpos) > XR || path.length > 78 || Math.abs(df(wpos)) < 0.02) {
        wpos = -2.55; path = [wpos];
        $("#gdReset").textContent = "重新开始";
      }
      start();
    });

    lrInput.addEventListener("input", () => {
      draw();
      if (!running) {
        running = false;
      }
    });

    draw();
    start();
  })();

  /* =========================================================
     8. 决策边界实验室
     ========================================================= */
  (function lab() {
    const canvas = $("#labCanvas");
    if (!canvas) return;
    const { ctx, w, h } = prep(canvas);
    const RANGE = 1.05;
    const px = (x) => ((x + RANGE) / (2 * RANGE)) * w;
    const py = (y) => ((RANGE - y) / (2 * RANGE)) * h;

    const COLOR_A = [79, 195, 255];
    const COLOR_B = [255, 122, 182];

    // ---- 状态 ----
    const state = {
      arch: "8,8",
      act: "tanh",
      lr: 0.03,
      noise: 0.15,
      dataset: "moons",
      points: [],
      net: null,
      epoch: 0,
      loss: NaN,
      training: false,
      history: [],
      seed: 1,
    };

    const ui = {
      dataset: $("#dataset"),
      hidden: $("#hidden"),
      act: $("#act"),
      lr: $("#labLr"),
      lrVal: $("#labLrVal"),
      noise: $("#noise"),
      noiseVal: $("#noiseVal"),
      archVal: $("#archVal"),
      trainBtn: $("#trainBtn"),
      stepBtn: $("#stepBtn"),
      resetBtn: $("#resetBtn"),
      mEpoch: $("#mEpoch"),
      mLoss: $("#mLoss"),
      mAcc: $("#mAcc"),
      mParams: $("#mParams"),
      note: $("#labNote"),
      lossChart: $("#lossCanvas"),
    };

    // ---- 数据集 ----
    function genMoons(n, noise, rng) {
      const pts = [];
      for (let i = 0; i < n; i++) {
        const t = rng() * Math.PI;
        const label = i % 2;
        let x, y;
        if (label === 0) {
          x = Math.cos(t);
          y = Math.sin(t);
        } else {
          x = 1 - Math.cos(t);
          y = 0.45 - Math.sin(t);
        }
        pts.push({
          x: x - 0.5 + randn(rng) * noise * 0.55,
          y: y - 0.2 + randn(rng) * noise * 0.55,
          label,
        });
      }
      return pts;
    }

    function genCircles(n, noise, rng) {
      const pts = [];
      for (let i = 0; i < n; i++) {
        const label = i % 2;
        const r = label === 0 ? 0.4 : 0.92;
        const a = rng() * Math.PI * 2;
        pts.push({
          x: Math.cos(a) * r + randn(rng) * noise * 0.35,
          y: Math.sin(a) * r + randn(rng) * noise * 0.35,
          label,
        });
      }
      return pts;
    }

    function genSpiral(n, noise, rng) {
      const pts = [];
      for (let i = 0; i < n; i++) {
        const label = i % 2;
        const t = (i / n) * 2.4 * Math.PI;
        const r = 0.12 + t * 0.14;
        const a = t + label * Math.PI;
        pts.push({
          x: Math.cos(a) * r + randn(rng) * noise * 0.22,
          y: Math.sin(a) * r + randn(rng) * noise * 0.22,
          label,
        });
      }
      return pts;
    }

    function genXor(n, noise, rng) {
      const pts = [];
      for (let i = 0; i < n; i++) {
        const x = rng() * 2 - 1;
        const y = rng() * 2 - 1;
        const label = x * y > 0 ? 0 : 1;
        pts.push({
          x: x * 0.85 + randn(rng) * noise * 0.3,
          y: y * 0.85 + randn(rng) * noise * 0.3,
          label,
        });
      }
      return pts;
    }

    function normalize(pts) {
      let max = 0;
      pts.forEach((p) => { max = Math.max(max, Math.abs(p.x), Math.abs(p.y)); });
      if (max === 0) return pts;
      const s = 0.92 / max;
      pts.forEach((p) => { p.x *= s; p.y *= s; });
      return pts;
    }

    function buildDataset() {
      const rng = mulberry32(state.seed);
      const n = 200;
      let pts = [];
      switch (state.dataset) {
        case "moons": pts = genMoons(n, state.noise, rng); break;
        case "circles": pts = genCircles(n, state.noise, rng); break;
        case "spiral": pts = genSpiral(n, state.noise, rng); break;
        case "xor": pts = genXor(n, state.noise, rng); break;
        default: pts = [];
      }
      if (pts.length) normalize(pts);
      state.points = pts;
    }

    // ---- 网络 ----
    function buildNet() {
      const hidden = state.arch
        .split(",")
        .map((s) => parseInt(s, 10))
        .filter((v) => !isNaN(v));
      const sizes = [2, ...hidden.filter((v) => v > 0), 2];
      state.net = new MLP(sizes, state.act, state.seed + 17);
      state.epoch = 0;
      state.loss = NaN;
      state.history = [];
      ui.mParams.textContent = state.net.paramCount;
      ui.mEpoch.textContent = 0;
      ui.mLoss.textContent = "—";
      ui.mAcc.textContent = "—";
      drawLoss();
    }

    // ---- 边界渲染 ----
    const off = document.createElement("canvas");
    const offCtx = off.getContext("2d");

    function renderBoundary() {
      const net = state.net;
      if (!net) return;
      const params = net.paramCount;
      const GX = params > 500 ? 62 : params > 200 ? 76 : 96;
      const GY = Math.round((GX * h) / w);
      off.width = GX; off.height = GY;

      const img = offCtx.createImageData(GX, GY);
      const data = img.data;
      const input = new Float64Array(2);

      for (let gy = 0; gy < GY; gy++) {
        const y = RANGE - ((gy + 0.5) / GY) * 2 * RANGE;
        for (let gx = 0; gx < GX; gx++) {
          const x = ((gx + 0.5) / GX) * 2 * RANGE - RANGE;
          input[0] = x; input[1] = y;
          const p = net.probs(input)[0]; // 类别 A 的概率
          const t = p;
          const idx = (gy * GX + gx) * 4;
          data[idx] = Math.round(lerp(COLOR_B[0], COLOR_A[0], t));
          data[idx + 1] = Math.round(lerp(COLOR_B[1], COLOR_A[1], t));
          data[idx + 2] = Math.round(lerp(COLOR_B[2], COLOR_A[2], t));
          data[idx + 3] = 255;
        }
      }
      offCtx.putImageData(img, 0, 0);
      ctx.save();
      ctx.globalAlpha = 0.55;
      ctx.imageSmoothingEnabled = true;
      ctx.drawImage(off, 0, 0, w, h);
      ctx.restore();
    }

    function drawPoints() {
      state.points.forEach((p) => {
        const c = p.label === 0 ? COLOR_A : COLOR_B;
        const x = px(p.x), y = py(p.y);
        const g = ctx.createRadialGradient(x, y, 0, x, y, 11);
        g.addColorStop(0, `rgba(${c[0]},${c[1]},${c[2]},0.55)`);
        g.addColorStop(1, `rgba(${c[0]},${c[1]},${c[2]},0)`);
        ctx.fillStyle = g;
        ctx.beginPath(); ctx.arc(x, y, 11, 0, Math.PI * 2); ctx.fill();

        ctx.fillStyle = "#060a12";
        ctx.strokeStyle = `rgba(${c[0]},${c[1]},${c[2]},0.95)`;
        ctx.lineWidth = 1.6;
        ctx.beginPath(); ctx.arc(x, y, 4, 0, Math.PI * 2);
        ctx.fill(); ctx.stroke();
      });
    }

    function drawGridLines() {
      ctx.strokeStyle = "rgba(255,255,255,0.05)";
      ctx.lineWidth = 1;
      for (let i = -1; i <= 1; i++) {
        const x = px(i * 0.5);
        ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, h); ctx.stroke();
        const y = py(i * 0.5);
        ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(w, y); ctx.stroke();
      }
    }

    function redraw() {
      ctx.clearRect(0, 0, w, h);
      ctx.fillStyle = "#05070d";
      ctx.fillRect(0, 0, w, h);
      drawGridLines();
      renderBoundary();
      drawPoints();
    }

    // ---- 损失曲线 ----
    const lc = prep(ui.lossChart);

    function drawLoss() {
      const { ctx: c, w: cw, h: ch } = lc;
      c.clearRect(0, 0, cw, ch);
      c.fillStyle = "#05070d";
      c.fillRect(0, 0, cw, ch);

      const hist = state.history;
      if (hist.length < 2) {
        c.fillStyle = "rgba(220,232,255,0.35)";
        c.font = "11px ui-monospace, Consolas, monospace";
        c.fillText("点击「开始训练」后显示", 12, ch / 2 + 4);
        return;
      }

      let lo = Infinity, hi = -Infinity;
      hist.forEach((v) => { lo = Math.min(lo, v); hi = Math.max(hi, v); });
      if (hi - lo < 1e-6) { hi = lo + 1; }
      const padX = 10, padY = 12;

      // 网格
      c.strokeStyle = "rgba(255,255,255,0.06)";
      for (let i = 1; i <= 3; i++) {
        const y = padY + ((ch - padY * 2) * i) / 4;
        c.beginPath(); c.moveTo(padX, y); c.lineTo(cw - padX, y); c.stroke();
      }

      c.beginPath();
      hist.forEach((v, i) => {
        const x = padX + ((cw - padX * 2) * i) / Math.max(hist.length - 1, 1);
        const y = ch - padY - ((v - lo) / (hi - lo)) * (ch - padY * 2);
        if (i === 0) c.moveTo(x, y); else c.lineTo(x, y);
      });
      c.strokeStyle = COL.green;
      c.lineWidth = 1.8;
      c.stroke();

      c.lineTo(cw - padX, ch);
      c.lineTo(padX, ch);
      c.closePath();
      const g = c.createLinearGradient(0, 0, 0, ch);
      g.addColorStop(0, "rgba(74,222,155,0.28)");
      g.addColorStop(1, "rgba(74,222,155,0)");
      c.fillStyle = g;
      c.fill();

      c.fillStyle = "rgba(220,232,255,0.45)";
      c.font = "10px ui-monospace, Consolas, monospace";
      c.fillText(hi.toFixed(3), cw - 52, padY + 8);
      c.fillText(lo.toFixed(3), cw - 52, ch - padY + 2);
    }

    // ---- 训练循环 ----
    let rafId = null;
    let frames = 0;

    function accuracy() {
      if (!state.points.length) return NaN;
      let ok = 0;
      const input = new Float64Array(2);
      for (const p of state.points) {
        input[0] = p.x; input[1] = p.y;
        const pr = state.net.probs(input);
        if ((pr[1] > pr[0] ? 1 : 0) === p.label) ok++;
      }
      return ok / state.points.length;
    }

    function loop() {
      if (!state.training) return;
      const epochsPerFrame = state.points.length > 400 ? 3 : 6;

      let loss = state.loss;
      for (let e = 0; e < epochsPerFrame; e++) {
        if (state.points.length < 4) { pause(); return; }
        const X = state.points.map((p) => [p.x, p.y]);
        const Y = state.points.map((p) => p.label);
        loss = state.net.trainStep(X, Y, state.lr);
        state.epoch += 1;
        state.history.push(loss);
        if (state.history.length > 400) state.history.shift();
      }
      state.loss = loss;

      frames++;
      if (frames % 2 === 0) {
        redraw();
        drawLoss();
      }
      ui.mEpoch.textContent = state.epoch;
      ui.mLoss.textContent = loss.toFixed(4);
      ui.mAcc.textContent = (accuracy() * 100).toFixed(1) + "%";

      rafId = requestAnimationFrame(loop);
    }

    function start() {
      if (state.training) return;
      if (!state.points.length) {
        state.note.textContent = "先选一个数据集，或在「手动点」模式下往画布上加点。";
        return;
      }
      state.training = true;
      ui.trainBtn.textContent = "暂停";
      rafId = requestAnimationFrame(loop);
    }

    function pause() {
      state.training = false;
      if (rafId) cancelAnimationFrame(rafId);
      rafId = null;
      ui.trainBtn.textContent = "继续训练";
      redraw();
      drawLoss();
    }

    function reset(rebuildData = false) {
      state.training = false;
      if (rafId) cancelAnimationFrame(rafId);
      rafId = null;
      if (rebuildData) buildDataset();
      buildNet();
      ui.trainBtn.textContent = "开始训练";
      redraw();
      drawLoss();
    }

    // ---- 画布交互 ----
    function toData(evt) {
      const rect = canvas.getBoundingClientRect();
      const x = ((evt.clientX - rect.left) / rect.width) * 2 * RANGE - RANGE;
      const y = RANGE - ((evt.clientY - rect.top) / rect.height) * 2 * RANGE;
      return { x: clamp(x, -RANGE, RANGE), y: clamp(y, -RANGE, RANGE) };
    }

    canvas.addEventListener("click", (e) => {
      const p = toData(e);
      state.points.push({ ...p, label: 0 });
      state.dataset = "manual";
      ui.dataset.value = "manual";
      redraw();
      drawLoss();
    });

    canvas.addEventListener("contextmenu", (e) => {
      e.preventDefault();
      const p = toData(e);
      state.points.push({ ...p, label: 1 });
      state.dataset = "manual";
      ui.dataset.value = "manual";
      redraw();
      drawLoss();
    });

    canvas.addEventListener("dblclick", () => {
      state.points = [];
      state.dataset = "manual";
      ui.dataset.value = "manual";
      state.history = [];
      buildNet();
      redraw();
      drawLoss();
    });

    // ---- 控件 ----
    ui.dataset.addEventListener("change", () => {
      state.dataset = ui.dataset.value;
      if (state.dataset === "manual") {
        state.points = [];
        state.history = [];
        buildNet();
        redraw();
        drawLoss();
        state.note.textContent = "手动模式：左键加 A 类，右键加 B 类，至少各点几个再训练。";
        return;
      }
      state.seed = (state.seed + 7) % 1000;
      reset(true);
      state.note.textContent = "换了数据集，网络已重新初始化。点「开始训练」。";
    });

    ui.hidden.addEventListener("change", () => {
      state.arch = ui.hidden.value;
      const label = state.arch === "0"
        ? "纯线性（无隐藏层）"
        : state.arch.split(",").map((v) => v).join(" · ");
      ui.archVal.textContent = label;
      reset(false);
      state.note.textContent = state.arch === "0"
        ? "现在是纯线性模型：无论怎么训练，边界只会是一条直线。"
        : "结构变了，参数重新随机初始化。";
    });

    ui.act.addEventListener("change", () => {
      state.act = ui.act.value;
      reset(false);
      state.note.textContent = state.act === "linear"
        ? "选了线性激活：等价于没有激活函数，多深都还是线性。"
        : "激活函数已切换，重新训练看边界变化。";
    });

    ui.lr.addEventListener("input", () => {
      state.lr = parseFloat(ui.lr.value);
      ui.lrVal.textContent = state.lr.toFixed(3);
    });

    ui.noise.addEventListener("input", () => {
      state.noise = parseFloat(ui.noise.value);
      ui.noiseVal.textContent = state.noise.toFixed(2);
      if (state.dataset !== "manual") reset(true);
    });

    ui.trainBtn.addEventListener("click", () => {
      if (state.training) pause(); else start();
    });

    ui.stepBtn.addEventListener("click", () => {
      state.training = false;
      if (rafId) cancelAnimationFrame(rafId);
      if (!state.points.length) return;
      const X = state.points.map((p) => [p.x, p.y]);
      const Y = state.points.map((p) => p.label);
      for (let i = 0; i < 10; i++) {
        state.loss = state.net.trainStep(X, Y, state.lr);
        state.epoch += 1;
        state.history.push(state.loss);
      }
      ui.mEpoch.textContent = state.epoch;
      ui.mLoss.textContent = state.loss.toFixed(4);
      ui.mAcc.textContent = (accuracy() * 100).toFixed(1) + "%";
      redraw();
      drawLoss();
    });

    ui.resetBtn.addEventListener("click", () => {
      reset(state.dataset !== "manual");
      state.note.textContent = "已重置：参数重新随机初始化，边界回到最初的混乱状态。";
    });

    // ---- 初始化 ----
    state.seed = 42;
    buildDataset();
    buildNet();
    redraw();
    // 先自动训练一小会儿，让首屏就能看到一条像样的边界
    (function warmup() {
      const X = state.points.map((p) => [p.x, p.y]);
      const Y = state.points.map((p) => p.label);
      for (let i = 0; i < 220; i++) {
        state.loss = state.net.trainStep(X, Y, state.lr);
        state.epoch += 1;
        state.history.push(state.loss);
      }
      ui.mEpoch.textContent = state.epoch;
      ui.mLoss.textContent = state.loss.toFixed(4);
      ui.mAcc.textContent = (accuracy() * 100).toFixed(1) + "%";
      redraw();
      drawLoss();
    })();
  })();
})();
