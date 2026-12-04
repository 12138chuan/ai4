/* ==========================================================
   AI 画坊 · 生成引擎
   1. 工具函数   2. 画风与场景   3. 本地绘画器
   4. 参考图取色 5. 在线模型     6. 界面绑定
   ========================================================== */
(function () {
  "use strict";

  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));

  const cv = $("#art");
  const ctx = cv.getContext("2d");
  const promptEl = $("#prompt");
  const seedEl = $("#seed");
  const stylesBox = $("#styles");
  const historyBox = $("#history");
  const toastEl = $("#toast");

  /* ---------- 1. 工具 ---------- */
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const lerp = (a, b, t) => a + (b - a) * t;

  function mulberry32(a) {
    return function () {
      a |= 0;
      a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function hashStr(s) {
    let h = 2166136261;
    for (let i = 0; i < s.length; i++) {
      h ^= s.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return h >>> 0;
  }

  function hex2rgb(h) {
    h = h.replace("#", "");
    if (h.length === 3) h = h.split("").map((c) => c + c).join("");
    return [
      parseInt(h.slice(0, 2), 16),
      parseInt(h.slice(2, 4), 16),
      parseInt(h.slice(4, 6), 16),
    ];
  }

  function rgb2hex(c) {
    return (
      "#" +
      c
        .map((v) => clamp(Math.round(v), 0, 255).toString(16).padStart(2, "0"))
        .join("")
    );
  }

  function mixc(a, b, t) {
    const A = hex2rgb(a);
    const B = hex2rgb(b);
    return rgb2hex([lerp(A[0], B[0], t), lerp(A[1], B[1], t), lerp(A[2], B[2], t)]);
  }

  function rgba(c, a) {
    const [r, g, b] = hex2rgb(c);
    return `rgba(${r},${g},${b},${a})`;
  }

  function lum(c) {
    const [r, g, b] = hex2rgb(c);
    return (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;
  }

  function sat(c) {
    const [r, g, b] = hex2rgb(c);
    const mx = Math.max(r, g, b);
    const mn = Math.min(r, g, b);
    return mx === 0 ? 0 : (mx - mn) / mx;
  }

  function rgb2hsl(hex) {
    const [r0, g0, b0] = hex2rgb(hex);
    const r = r0 / 255;
    const g = g0 / 255;
    const b = b0 / 255;
    const mx = Math.max(r, g, b);
    const mn = Math.min(r, g, b);
    const l = (mx + mn) / 2;
    let h = 0;
    let s = 0;
    if (mx !== mn) {
      const d = mx - mn;
      s = l > 0.5 ? d / (2 - mx - mn) : d / (mx + mn);
      if (mx === r) h = (g - b) / d + (g < b ? 6 : 0);
      else if (mx === g) h = (b - r) / d + 2;
      else h = (r - g) / d + 4;
      h /= 6;
    }
    return [h, s, l];
  }

  function hsl2hex(h, s, l) {
    if (s === 0) {
      const v = Math.round(l * 255);
      return rgb2hex([v, v, v]);
    }
    const q = l < 0.5 ? l * (1 + s) : l + s - l * s;
    const p = 2 * l - q;
    const f = (t) => {
      if (t < 0) t += 1;
      if (t > 1) t -= 1;
      if (t < 1 / 6) return p + (q - p) * 6 * t;
      if (t < 1 / 2) return q;
      if (t < 2 / 3) return p + (q - p) * (2 / 3 - t) * 6;
      return p;
    };
    return rgb2hex([f(h + 1 / 3) * 255, f(h) * 255, f(h - 1 / 3) * 255]);
  }

  function tuneSat(hex, factor) {
    const [h, s, l] = rgb2hsl(hex);
    return hsl2hex(h, clamp(s * factor, 0, 1), l);
  }

  function pick(arr, rnd) {
    return arr[Math.floor(rnd() * arr.length) % arr.length];
  }

  function loadImg(src, timeout = 80000, cors = true) {
    return new Promise((resolve, reject) => {
      const img = new Image();
      if (cors) img.crossOrigin = "anonymous";
      let done = false;
      const timer = setTimeout(() => {
        if (!done) {
          done = true;
          reject(new Error("timeout"));
        }
      }, timeout);
      img.onload = () => {
        if (!done) {
          done = true;
          clearTimeout(timer);
          resolve(img);
        }
      };
      img.onerror = () => {
        if (!done) {
          done = true;
          clearTimeout(timer);
          reject(new Error("load-error"));
        }
      };
      img.src = src;
    });
  }

  let toastTimer = null;
  function toast(msg, ms = 3200) {
    toastEl.textContent = msg;
    toastEl.classList.add("is-on");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toastEl.classList.remove("is-on"), ms);
  }

  /* ---------- 2. 画风与场景 ---------- */
  const STYLES = {
    dusk: {
      name: "暮色山野",
      en: "dusk",
      paper: false,
      scene: "mountain",
      desc: "暮色山野，暖色天光，远山层叠，安静的气氛",
      palette: ["#0a0e16", "#243247", "#5b6478", "#d08a5a", "#f3d3a6", "#7a4f42"],
    },
    jade: {
      name: "青绿山水",
      en: "jade",
      paper: false,
      scene: "mountain",
      desc: "青绿山水，矿物颜料，云雾缭绕，古典东方构图",
      palette: ["#061817", "#0f3b36", "#3f7a66", "#c9b98a", "#e9e4d2", "#8a4b3a"],
    },
    ink: {
      name: "水墨",
      en: "ink",
      paper: true,
      scene: "mountain",
      desc: "中国水墨画，宣纸留白，墨色浓淡，极简",
      palette: ["#1c1b19", "#3f3d38", "#7c786d", "#b23a2e", "#e9e2d3", "#f2ecdf"],
    },
    impression: {
      name: "印象派",
      en: "impression",
      paper: false,
      scene: "flower",
      desc: "印象派油画，短笔触，明亮色彩，花园与光",
      palette: ["#23344d", "#5d7f9d", "#c9a3a0", "#e8c876", "#f5e7d0", "#7d9b78"],
    },
    cyber: {
      name: "赛博霓虹",
      en: "cyber",
      paper: false,
      scene: "city",
      desc: "赛博朋克城市，霓虹灯，雨夜，青洋红对比",
      palette: ["#04050a", "#0d1730", "#7c3aed", "#ff2d95", "#22d3ee", "#e8fbff"],
    },
    ukiyoe: {
      name: "浮世绘",
      en: "ukiyoe",
      paper: true,
      scene: "water",
      desc: "日本浮世绘木版画，平面色块，海浪纹样，富士山",
      palette: ["#102532", "#1e4e5c", "#c94f3d", "#d9a441", "#f3e9d2", "#0b1a22"],
    },
    dune: {
      name: "沙丘",
      en: "dune",
      paper: false,
      scene: "dune",
      desc: "沙漠沙丘，极简构图，长长的影子，温暖的沙色",
      palette: ["#1c1210", "#573022", "#a85f3a", "#e0a165", "#f6dfba", "#2b1a15"],
    },
    abstract: {
      name: "抽象色域",
      en: "abstract",
      paper: false,
      scene: "abstract",
      desc: "抽象色域绘画，柔和的边缘，大面积色块，极简",
      palette: ["#141418", "#3a3440", "#765b57", "#c79a76", "#efe2cf", "#5d6b63"],
    },
    sketch: {
      name: "彩铅手稿",
      en: "sketch",
      paper: true,
      scene: "doodle",
      desc: "彩色铅笔手绘，手账涂鸦，歪歪扭扭的线条，纸张颗粒，可爱风",
      palette: ["#3a2f2a", "#c96b5a", "#d9a441", "#7f9b8e", "#f6efe3", "#fbf7ef"],
    },
    pen: {
      name: "蓝调手稿",
      en: "pen",
      paper: true,
      scene: "doodle",
      desc: "蓝色圆珠笔速写，单色线条，速写本纸张，手绘涂鸦",
      palette: ["#1d3557", "#3d5a80", "#7f9fbf", "#c96b5a", "#f3ecdf", "#fbf7ef"],
    },
    xrh: {
      name: "徐若晗画风",
      en: "xrh",
      paper: true,
      scene: "doodle",
      special: true,
      desc: "彩色铅笔手稿，多色抖线，手写标题与对白，手账涂鸦，奶油纸张",
      palette: ["#4a3f3a", "#c94f3d", "#d9a441", "#7f9b5e", "#f3e7d7", "#fbf7ef"],
    },
  };

  const RULES = [
    ["person", /少女|女孩|男孩|少年|人像|肖像|背影|侧脸|人脸|人物|她|他/],
    ["town", /江南|水乡|白墙|黑瓦|古镇|乌镇|周庄|小桥|人家|徽派|水镇/],
    ["city", /城市|都市|街道|霓虹|赛博|未来|高楼|雨夜|招牌|夜景|楼宇/],
    ["flower", /花|樱|桃|玫瑰|花园|春天|花瓣|野花/],
    ["forest", /森林|树林|松林|竹林|树|林间|草地|草原/],
    ["dune", /沙漠|沙丘|戈壁|荒原/],
    ["mountain", /山|峰|雪|岭|高原|峡谷|云海|悬崖/],
    ["water", /海|湖|河|江|水|浪|雨|波|溪|滩|鲸|鱼/],
  ];

  function inferScene(prompt, style) {
    const s = prompt || "";
    if (style === "abstract") return "abstract";
    let best = null;
    let score = 0;
    for (const [name, re] of RULES) {
      const m = s.match(new RegExp(re.source, "g"));
      const n = m ? m.length : 0;
      if (n > score) {
        score = n;
        best = name;
      }
    }
    if (best) return best;
    if (style === "cyber") return "city";
    if (style === "dune") return "dune";
    if (style === "impression") return "flower";
    if (style === "ukiyoe") return "water";
    return "mountain";
  }

  const state = {
    style: "dusk",
    ratio: "4:5",
    seed: 2026,
    prompt: promptEl.value.trim(),
    stroke: 62,
    sat: 58,
    detail: 3,
    refPalette: null,
    useRef: true,
    engine: "local",
    busy: false,
    hasArt: false,
    history: [],
  };

  /* ---------- 3. 本地绘画器 ---------- */
  function sizeFor(ratio) {
    if (ratio === "16:9") return [1280, 720];
    if (ratio === "1:1") return [1024, 1024];
    return [1024, 1280];
  }

  function buildPalette() {
    const s = STYLES[state.style];
    let pal = s.palette.slice();
    if (state.useRef && state.refPalette && state.refPalette.length >= 3) {
      pal = paletteFromRef(state.refPalette);
    }
    // 色彩浓度：0 = 灰调，50 = 原色，100 = 更浓
    const factor = 0.55 + state.sat / 55;
    return pal.map((c, i) => {
      if (i === 0 || i === 5) return c;
      return tuneSat(c, factor);
    });
  }

  function makeRidge(W, y0, amp, rnd) {
    let pts = [];
    const n = 7;
    for (let i = 0; i <= n; i++) {
      pts.push([(W * i) / n, y0 - rnd() * amp]);
    }
    for (let it = 0; it < 4; it++) {
      const next = [pts[0]];
      for (let i = 0; i < pts.length - 1; i++) {
        const a = pts[i];
        const b = pts[i + 1];
        next.push(
          [
            (a[0] + b[0]) / 2,
            (a[1] + b[1]) / 2 + (rnd() - 0.5) * amp * 0.5 * Math.pow(0.55, it),
          ],
          b
        );
      }
      pts = next;
    }
    return pts;
  }

  function fillRidge(W, H, pts, color) {
    ctx.beginPath();
    ctx.moveTo(0, H);
    ctx.lineTo(pts[0][0], pts[0][1]);
    for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
    ctx.lineTo(W, H);
    ctx.closePath();
    ctx.fillStyle = color;
    ctx.fill();
  }

  function strokeRidge(pts, color, width) {
    ctx.beginPath();
    ctx.moveTo(pts[0][0], pts[0][1]);
    for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.lineJoin = "round";
    ctx.stroke();
  }

  function paintSky(P, horizon) {
    const { W, H, pal } = P;
    const g = ctx.createLinearGradient(0, 0, 0, horizon);
    g.addColorStop(0, mixc(pal[0], "#000000", 0.18));
    g.addColorStop(0.42, pal[1]);
    g.addColorStop(0.76, mixc(pal[2], pal[3], 0.28));
    g.addColorStop(1, mixc(pal[4], pal[3], 0.5));
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, horizon + 2);
  }

  function paintPaper(P) {
    const { W, H, pal, rnd } = P;
    ctx.fillStyle = pal[5];
    ctx.fillRect(0, 0, W, H);
    for (let i = 0; i < 6; i++) {
      const x = rnd() * W;
      const y = rnd() * H;
      const r = Math.min(W, H) * (0.2 + rnd() * 0.4);
      const g = ctx.createRadialGradient(x, y, 0, x, y, r);
      g.addColorStop(0, rgba(mixc(pal[2], pal[5], 0.4), 0.07));
      g.addColorStop(1, rgba(pal[5], 0));
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, W, H);
    }
  }

  function drawSun(P, horizon) {
    const { W, H, pal, rnd, style, paper } = P;
    const sx = W * (0.18 + rnd() * 0.64);
    const sy = horizon - H * (0.13 + rnd() * 0.18);
    const sr = Math.min(W, H) * (0.045 + rnd() * 0.03);

    if (style === "cyber") {
      ctx.save();
      ctx.strokeStyle = rgba(pal[4], 0.85);
      ctx.lineWidth = Math.max(1.5, H * 0.0022);
      ctx.shadowColor = pal[4];
      ctx.shadowBlur = H * 0.035;
      ctx.beginPath();
      ctx.arc(sx, sy, sr, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
      return { x: sx, y: sy, r: sr };
    }

    if (!paper) {
      const glow = ctx.createRadialGradient(sx, sy, 0, sx, sy, sr * 7.5);
      glow.addColorStop(0, rgba(pal[4], 0.5));
      glow.addColorStop(0.28, rgba(pal[3], 0.22));
      glow.addColorStop(1, rgba(pal[3], 0));
      ctx.fillStyle = glow;
      ctx.fillRect(sx - sr * 8, sy - sr * 8, sr * 16, sr * 16);
    }

    const disc = ctx.createRadialGradient(sx, sy, 0, sx, sy, sr);
    if (paper) {
      disc.addColorStop(0, rgba(pal[3], 0.42));
      disc.addColorStop(0.75, rgba(pal[3], 0.24));
      disc.addColorStop(1, rgba(pal[3], 0));
    } else {
      disc.addColorStop(0, rgba(pal[4], 0.98));
      disc.addColorStop(0.65, rgba(pal[3], 0.9));
      disc.addColorStop(1, rgba(pal[3], 0));
    }
    ctx.fillStyle = disc;
    ctx.beginPath();
    ctx.arc(sx, sy, sr, 0, Math.PI * 2);
    ctx.fill();
    return { x: sx, y: sy, r: sr };
  }

  function drawClouds(P, horizon) {
    const { W, H, pal, rnd, paper } = P;
    const n = 9 + Math.floor(rnd() * 6);
    for (let i = 0; i < n; i++) {
      const x = rnd() * W;
      const y = horizon * (0.18 + rnd() * 0.72);
      const rx = W * (0.12 + rnd() * 0.26);
      const ry = rx * (0.18 + rnd() * 0.16);
      ctx.save();
      ctx.translate(x, y);
      ctx.scale(1, ry / rx);
      const g = ctx.createRadialGradient(0, 0, 0, 0, 0, rx);
      const col = rnd() > 0.45 ? pal[4] : pal[3];
      g.addColorStop(0, rgba(col, paper ? 0.1 : 0.14));
      g.addColorStop(0.6, rgba(col, paper ? 0.04 : 0.06));
      g.addColorStop(1, rgba(col, 0));
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(0, 0, rx, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }

  function drawStars(P, horizon) {
    const { W, H, pal, rnd } = P;
    const n = 130 + Math.floor(rnd() * 90);
    for (let i = 0; i < n; i++) {
      const x = rnd() * W;
      const y = rnd() * horizon * 0.95;
      const r = rnd() * 1.6 + 0.3;
      ctx.fillStyle = rgba(pal[4], 0.2 + rnd() * 0.65);
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function drawMountains(P, horizon) {
    const { W, H, pal, rnd, paper, style } = P;
    const snowy = /雪|冬|冰川/.test(P.prompt);
    const layers = 5;
    for (let l = 0; l < layers; l++) {
      const far = 1 - l / (layers - 1);
      const base = horizon - H * (0.003 + l * 0.012);
      const amp = H * (0.13 + l * 0.035);
      let col;
      if (paper) {
        col = mixc(mixc(pal[2], pal[0], 0.12 + l * 0.16), pal[5], 0.6 - l * 0.13);
      } else {
        col = mixc(pal[1], mixc(pal[2], pal[4], 0.45), 0.55 - l * 0.13);
      }
      const pts = makeRidge(W, base, amp, rnd);
      fillRidge(W, H, pts, col);

      const edge = paper ? rgba(pal[0], 0.18 + l * 0.06) : rgba(pal[4], 0.1 + far * 0.14);
      strokeRidge(pts, edge, paper ? 1.2 + l * 0.3 : 1 + far);

      if (snowy && l < 2) {
        strokeRidge(pts, rgba(pal[4], 0.35), 2.4);
      }
    }

    // 山脚雾气
    for (let i = 0; i < 3; i++) {
      const y = horizon - H * (0.03 + i * 0.035);
      const g = ctx.createLinearGradient(0, y - H * 0.03, 0, y + H * 0.04);
      g.addColorStop(0, rgba(pal[4], 0));
      g.addColorStop(0.5, rgba(pal[4], paper ? 0.18 : 0.1));
      g.addColorStop(1, rgba(pal[4], 0));
      ctx.fillStyle = g;
      ctx.fillRect(0, y - H * 0.03, W, H * 0.07);
    }
  }

  function drawWater(P, horizon, scene) {
    const { W, H, pal, rnd, paper, style, sun } = P;
    if (paper) {
      for (let i = 0; i < 70; i++) {
        const y = horizon + rnd() * (H - horizon);
        const x = rnd() * W;
        const len = W * (0.04 + rnd() * 0.16);
        ctx.strokeStyle = rgba(pal[0], 0.04 + rnd() * 0.07);
        ctx.lineWidth = 0.8 + rnd() * 1.6;
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.quadraticCurveTo(x + len / 2, y - 1.5, x + len, y);
        ctx.stroke();
      }
      return;
    }

    const g = ctx.createLinearGradient(0, horizon, 0, H);
    g.addColorStop(0, mixc(pal[2], pal[3], 0.25));
    g.addColorStop(0.35, pal[1]);
    g.addColorStop(1, mixc(pal[0], "#000000", 0.3));
    ctx.fillStyle = g;
    ctx.fillRect(0, horizon, W, H - horizon);

    ctx.fillStyle = rgba(pal[4], 0.3);
    ctx.fillRect(0, horizon - 1, W, 1.4);

    if (sun) {
      const depth = H - horizon;
      const n = 180;
      for (let i = 0; i < n; i++) {
        const t = rnd();
        const y = horizon + t * depth;
        const spread = W * (0.03 + t * 0.13);
        const x = sun.x + (rnd() - 0.5) * spread * 2;
        const w = (W * 0.006 + rnd() * W * 0.03) * (1 - t * 0.35);
        ctx.fillStyle = rgba(rnd() > 0.4 ? pal[4] : pal[3], 0.05 + rnd() * 0.18);
        ctx.fillRect(x - w / 2, y, w, 1 + rnd() * 2.4);
      }
    }

    const n = 220;
    for (let i = 0; i < n; i++) {
      const y = horizon + Math.pow(rnd(), 0.7) * (H - horizon);
      const x = rnd() * W;
      const w = W * (0.02 + rnd() * 0.09);
      ctx.strokeStyle = rgba(rnd() > 0.5 ? pal[4] : pal[0], 0.02 + rnd() * 0.06);
      ctx.lineWidth = 0.7 + rnd() * 1.6;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.quadraticCurveTo(x + w / 2, y - 1.5, x + w, y);
      ctx.stroke();
    }
  }

  function drawCity(P, horizon) {
    const { W, H, pal, rnd, style } = P;
    const buildings = [];
    let x = -W * 0.02;
    while (x < W) {
      const bw = W * (0.018 + rnd() * 0.055);
      const bh = H * (0.05 + rnd() * 0.22);
      buildings.push({ x, w: bw, h: bh, depth: rnd() });
      x += bw * (0.8 + rnd() * 0.5);
    }

    // 天空低处的城市光雾
    const haze = ctx.createLinearGradient(0, horizon - H * 0.18, 0, horizon);
    haze.addColorStop(0, rgba(pal[3], 0));
    haze.addColorStop(1, rgba(pal[3], 0.18));
    ctx.fillStyle = haze;
    ctx.fillRect(0, horizon - H * 0.18, W, H * 0.18);

    // 倒影
    for (const b of buildings) {
      const g = ctx.createLinearGradient(0, horizon, 0, horizon + b.h * 0.7);
      g.addColorStop(0, rgba(b.depth > 0.5 ? pal[3] : pal[4], 0.14));
      g.addColorStop(1, rgba(pal[0], 0));
      ctx.fillStyle = g;
      ctx.fillRect(b.x, horizon, b.w, b.h * 0.7);
      for (let k = 0; k < 8; k++) {
        ctx.fillStyle = rgba(pal[3], 0.05 + rnd() * 0.1);
        ctx.fillRect(b.x, horizon + rnd() * b.h * 0.6, b.w, 1 + rnd() * 2);
      }
    }

    for (const b of buildings) {
      const top = horizon - b.h;
      const col = mixc(pal[0], pal[1], 0.15 + b.depth * 0.4);
      ctx.fillStyle = rgba(col, 0.95);
      ctx.fillRect(b.x, top, b.w, b.h);

      // 窗户
      const cols = Math.max(2, Math.floor(b.w / (W * 0.012)));
      const rows = Math.max(3, Math.floor(b.h / (H * 0.022)));
      for (let i = 0; i < cols; i++) {
        for (let j = 0; j < rows; j++) {
          if (rnd() > 0.52) continue;
          const wx = b.x + (b.w / cols) * (i + 0.25);
          const wy = top + (b.h / rows) * (j + 0.3);
          const ww = Math.max(1, (b.w / cols) * 0.38);
          const wh = Math.max(1, (b.h / rows) * 0.28);
          const c = rnd() > 0.72 ? pal[4] : rnd() > 0.4 ? pal[3] : pal[2];
          ctx.fillStyle = rgba(c, 0.25 + rnd() * 0.55);
          ctx.fillRect(wx, wy, ww, wh);
        }
      }
    }

    // 霓虹招牌
    if (style === "cyber") {
      for (let i = 0; i < 5; i++) {
        const bx = rnd() * W;
        const by = horizon - H * (0.04 + rnd() * 0.18);
        const c = rnd() > 0.5 ? pal[3] : pal[4];
        ctx.save();
        ctx.shadowColor = c;
        ctx.shadowBlur = H * 0.025;
        ctx.fillStyle = rgba(c, 0.75);
        ctx.fillRect(bx, by, W * 0.006, H * 0.05);
        ctx.restore();
      }
      // 雨
      for (let i = 0; i < 180; i++) {
        const rx = rnd() * W;
        const ry = rnd() * horizon;
        ctx.strokeStyle = rgba(pal[4], 0.05 + rnd() * 0.12);
        ctx.lineWidth = 0.7;
        ctx.beginPath();
        ctx.moveTo(rx, ry);
        ctx.lineTo(rx - W * 0.006, ry + H * 0.035);
        ctx.stroke();
      }
    }
  }

  function drawTown(P, horizon) {
    const { W, H, pal, rnd, paper } = P;

    // 河岸
    ctx.fillStyle = rgba(pal[0], paper ? 0.35 : 0.5);
    ctx.fillRect(0, horizon - 2, W, 4);

    const wall = paper ? rgba(pal[5], 0.96) : rgba(mixc(pal[4], pal[2], 0.35), 0.94);
    const roof = paper ? rgba(pal[0], 0.78) : rgba(pal[0], 0.96);
    const win = rgba(pal[3], 0.75);

    let x = -W * 0.03;
    while (x < W) {
      const bw = W * (0.045 + rnd() * 0.05);
      const bh = H * (0.06 + rnd() * 0.07);
      const top = horizon - bh;

      // 墙
      ctx.fillStyle = wall;
      ctx.fillRect(x, top, bw, bh);

      // 黑瓦屋顶：中间高、两头上翘
      ctx.fillStyle = roof;
      ctx.beginPath();
      ctx.moveTo(x - bw * 0.1, top + 1);
      ctx.quadraticCurveTo(x + bw * 0.5, top - bh * 0.34, x + bw * 1.1, top + 1);
      ctx.lineTo(x + bw * 1.02, top + bh * 0.06);
      ctx.quadraticCurveTo(x + bw * 0.5, top - bh * 0.22, x - bw * 0.02, top + bh * 0.06);
      ctx.closePath();
      ctx.fill();

      // 窗
      const cols = bw > W * 0.06 ? 2 : 1;
      for (let c = 0; c < cols; c++) {
        const wx = x + bw * (0.22 + c * 0.42);
        const wy = top + bh * 0.3;
        ctx.fillStyle = win;
        ctx.fillRect(wx, wy, bw * 0.18, bh * 0.2);
        ctx.fillStyle = rgba(pal[0], 0.5);
        ctx.fillRect(wx + bw * 0.085, wy, 1, bh * 0.2);
      }

      // 倒影
      const rg = ctx.createLinearGradient(0, horizon, 0, horizon + bh * 0.9);
      rg.addColorStop(0, rgba(pal[4], paper ? 0.12 : 0.2));
      rg.addColorStop(1, rgba(pal[1], 0));
      ctx.fillStyle = rg;
      ctx.fillRect(x, horizon, bw, bh * 0.9);
      for (let k = 0; k < 5; k++) {
        ctx.fillStyle = rgba(pal[3], 0.05 + rnd() * 0.1);
        ctx.fillRect(x + rnd() * bw, horizon + rnd() * bh * 0.7, 2 + rnd() * bw * 0.2, 1);
      }

      // 纸本勾线
      if (paper) {
        ctx.strokeStyle = rgba(pal[0], 0.35);
        ctx.lineWidth = 1;
        ctx.strokeRect(x, top, bw, bh);
      }

      x += bw * (1.01 + rnd() * 0.12);
    }

    // 石拱桥
    const bx = W * (0.62 + rnd() * 0.12);
    const bw2 = W * 0.22;
    const by = horizon + H * 0.005;
    ctx.beginPath();
    ctx.moveTo(bx - bw2 / 2, by);
    ctx.quadraticCurveTo(bx, by - H * 0.075, bx + bw2 / 2, by);
    ctx.lineTo(bx + bw2 / 2, by + H * 0.012);
    ctx.quadraticCurveTo(bx, by - H * 0.055, bx - bw2 / 2, by + H * 0.012);
    ctx.closePath();
    ctx.fillStyle = rgba(pal[2], paper ? 0.55 : 0.85);
    ctx.fill();
    if (paper) {
      ctx.strokeStyle = rgba(pal[0], 0.4);
      ctx.lineWidth = 1;
      ctx.stroke();
    }

    // 小船
    const sx = W * (0.24 + rnd() * 0.16);
    const sy = horizon + H * 0.12;
    ctx.fillStyle = rgba(pal[0], 0.85);
    ctx.beginPath();
    ctx.moveTo(sx - W * 0.055, sy);
    ctx.quadraticCurveTo(sx, sy + H * 0.03, sx + W * 0.055, sy);
    ctx.quadraticCurveTo(sx + W * 0.04, sy + H * 0.038, sx, sy + H * 0.04);
    ctx.quadraticCurveTo(sx - W * 0.04, sy + H * 0.038, sx - W * 0.055, sy);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = rgba(pal[0], 0.7);
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(sx + W * 0.02, sy);
    ctx.lineTo(sx + W * 0.035, sy - H * 0.06);
    ctx.stroke();
  }

  function drawHills(P, horizon) {
    const { W, H, pal, rnd } = P;
    for (let l = 0; l < 3; l++) {
      const base = horizon - H * (0.005 + l * 0.012);
      const amp = H * (0.055 - l * 0.012);
      const pts = [];
      for (let i = 0; i <= 30; i++) {
        const t = i / 30;
        pts.push([t * W, base + Math.sin(t * Math.PI * 2 + l * 2.1) * amp * (0.6 + rnd() * 0.5)]);
      }
      ctx.beginPath();
      ctx.moveTo(0, H);
      ctx.lineTo(0, pts[0][1]);
      for (const p of pts) ctx.lineTo(p[0], p[1]);
      ctx.lineTo(W, H);
      ctx.closePath();
      const col = mixc(pal[1], l ? pal[3] : pal[2], 0.25 + l * 0.12);
      ctx.fillStyle = mixc(col, pal[0], 0.12 + l * 0.1);
      ctx.fill();
    }
  }

  function drawBlossomTree(P, horizon) {
    const { W, H, pal, rnd } = P;
    const bx = W * 0.18;
    const base = H * 1.02;
    const topY = H * 0.28;
    const pink = mixc(pal[2], "#f2c4cf", 0.45);
    const pink2 = mixc(pal[4], "#ffe1e6", 0.4);

    // 树冠：先铺一层柔光
    const cy = H * 0.33;
    const cr = W * 0.2;
    const glow = ctx.createRadialGradient(bx, cy, 0, bx, cy, cr * 1.7);
    glow.addColorStop(0, rgba(pink, 0.34));
    glow.addColorStop(0.7, rgba(pink, 0.12));
    glow.addColorStop(1, rgba(pink, 0));
    ctx.fillStyle = glow;
    ctx.fillRect(bx - cr * 1.7, cy - cr * 1.7, cr * 3.4, cr * 3.4);

    for (let i = 0; i < 760; i++) {
      const a = rnd() * Math.PI * 2;
      const r = Math.pow(rnd(), 0.55) * cr;
      const x = bx + Math.cos(a) * r * (1.05 + rnd() * 0.35);
      const y = cy + Math.sin(a) * r * (0.62 + rnd() * 0.3);
      const s = 1.1 + rnd() * 4.6;
      ctx.fillStyle = rgba(rnd() > 0.55 ? pink2 : pink, 0.22 + rnd() * 0.5);
      ctx.beginPath();
      ctx.arc(x, y, s, 0, Math.PI * 2);
      ctx.fill();
    }

    // 树干与枝
    const trunk = mixc(pal[0], "#000000", 0.3);
    ctx.strokeStyle = rgba(trunk, 0.9);
    ctx.lineCap = "round";
    ctx.lineWidth = W * 0.022;
    ctx.beginPath();
    ctx.moveTo(bx + W * 0.01, base);
    ctx.bezierCurveTo(bx - W * 0.03, H * 0.8, bx + W * 0.06, H * 0.55, bx + W * 0.02, topY + H * 0.1);
    ctx.stroke();
    ctx.lineWidth = W * 0.009;
    for (let i = 0; i < 8; i++) {
      const sy = topY + H * (0.08 + i * 0.05);
      const dir = i % 2 ? 1 : -1;
      ctx.beginPath();
      ctx.moveTo(bx + W * 0.01, sy);
      ctx.quadraticCurveTo(
        bx + dir * W * 0.08,
        sy - H * 0.03,
        bx + dir * W * (0.12 + rnd() * 0.07),
        sy - H * (0.06 + rnd() * 0.04)
      );
      ctx.stroke();
    }

    // 飘落的花瓣
    for (let i = 0; i < 90; i++) {
      const x = bx - cr + rnd() * cr * 2.4;
      const y = cy + rnd() * (H - cy) * 0.95;
      ctx.fillStyle = rgba(rnd() > 0.5 ? pink2 : pink, 0.25 + rnd() * 0.5);
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(rnd() * Math.PI);
      ctx.beginPath();
      ctx.ellipse(0, 0, 1.5 + rnd() * 2.5, 0.8 + rnd() * 1.4, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }

  function drawPine(P, x, base, h, col, alpha) {
    const { W } = P;
    ctx.fillStyle = rgba(col, alpha);
    ctx.fillRect(x - Math.max(1, h * 0.008), base - h * 0.18, Math.max(2, h * 0.016), h * 0.2);
    const tiers = 4;
    for (let i = 0; i < tiers; i++) {
      const t = i / tiers;
      const ty = base - h * (0.14 + t * 0.8);
      const tw = h * (0.24 - t * 0.04);
      ctx.beginPath();
      ctx.moveTo(x, ty - h * 0.26);
      ctx.lineTo(x - tw, ty + h * 0.06);
      ctx.lineTo(x + tw, ty + h * 0.06);
      ctx.closePath();
      ctx.fill();
    }
  }

  function drawForest(P, horizon) {
    const { W, H, pal, rnd } = P;
    const n = 34;
    for (let i = 0; i < n; i++) {
      const x = rnd() * W;
      const h = H * (0.05 + rnd() * 0.11);
      drawPine(P, x, horizon + H * 0.02, h, mixc(pal[0], pal[1], rnd() * 0.4), 0.55 + rnd() * 0.4);
    }
    // 前景大树
    const fg = mixc(pal[0], "#000000", 0.25);
    for (let i = 0; i < 3; i++) {
      const x = i === 0 ? W * 0.06 : i === 1 ? W * 0.94 : W * 0.82;
      drawPine(P, x, H * (0.98 + rnd() * 0.06), H * (0.34 + rnd() * 0.2), fg, 0.9);
    }
    ctx.fillStyle = rgba(pal[0], 0.35);
    ctx.fillRect(0, horizon + H * 0.02, W, H * 0.1);
  }

  function drawFlowers(P, horizon) {
    const { W, H, pal, rnd, style } = P;
    const ground = ctx.createLinearGradient(0, horizon, 0, H);
    ground.addColorStop(0, mixc(pal[1], pal[2], 0.4));
    ground.addColorStop(1, mixc(pal[0], pal[1], 0.35));
    ctx.fillStyle = ground;
    ctx.fillRect(0, horizon, W, H - horizon);

    const n = 300;
    for (let i = 0; i < n; i++) {
      const y = horizon + Math.pow(rnd(), 0.55) * (H - horizon) * 0.95;
      const x = rnd() * W;
      const depth = (y - horizon) / (H - horizon);
      const size = (1.2 + rnd() * 3.6) * (0.5 + depth);
      const c = rnd() > 0.6 ? pal[4] : rnd() > 0.35 ? pal[3] : pal[2];
      ctx.fillStyle = rgba(c, 0.3 + rnd() * 0.55);
      ctx.beginPath();
      ctx.ellipse(x, y, size, size * (0.6 + rnd() * 0.6), rnd() * Math.PI, 0, Math.PI * 2);
      ctx.fill();
    }

    // 几根草茎
    for (let i = 0; i < 70; i++) {
      const x = rnd() * W;
      const y = horizon + rnd() * (H - horizon);
      ctx.strokeStyle = rgba(pal[5], 0.12 + rnd() * 0.2);
      ctx.lineWidth = 0.8;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.quadraticCurveTo(x + (rnd() - 0.5) * 20, y - 20, x + (rnd() - 0.5) * 30, y - 40);
      ctx.stroke();
    }

    if (style === "impression") {
      for (let i = 0; i < 260; i++) {
        const x = rnd() * W;
        const y = horizon - H * 0.1 + rnd() * H * 0.5;
        const c = pick([pal[3], pal[4], pal[5], pal[2]], rnd);
        ctx.fillStyle = rgba(c, 0.1 + rnd() * 0.22);
        ctx.beginPath();
        ctx.arc(x, y, 2 + rnd() * 5, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  function drawDunes(P, horizon) {
    const { W, H, pal, rnd } = P;
    const sand = mixc(pal[2], pal[0], 0.3);
    ctx.fillStyle = sand;
    ctx.fillRect(0, horizon, W, H - horizon);
    const layers = 6;
    for (let l = 0; l < layers; l++) {
      const base = horizon + (H - horizon) * (l / layers) * 0.92;
      const amp = H * (0.03 + rnd() * 0.03);
      const pts = [];
      const n = 40;
      for (let i = 0; i <= n; i++) {
        const t = i / n;
        const y =
          base +
          Math.sin(t * Math.PI * (1.4 + rnd() * 0.3) + l * 1.7) * amp +
          Math.sin(t * Math.PI * 5.2 + l) * amp * 0.25;
        pts.push([t * W, y]);
      }
      const col = mixc(pal[2], l % 2 ? pal[3] : pal[4], 0.2 + l * 0.1);
      ctx.beginPath();
      ctx.moveTo(0, H);
      ctx.lineTo(0, pts[0][1]);
      for (const p of pts) ctx.lineTo(p[0], p[1]);
      ctx.lineTo(W, H);
      ctx.closePath();
      ctx.fillStyle = mixc(col, pal[0], l * 0.06);
      ctx.fill();

      // 沙脊阴影
      ctx.beginPath();
      ctx.moveTo(pts[0][0], pts[0][1]);
      for (const p of pts) ctx.lineTo(p[0], p[1]);
      ctx.strokeStyle = rgba(pal[0], 0.22);
      ctx.lineWidth = 1.2;
      ctx.stroke();
    }
  }

  function drawFigure(P, horizon) {
    const { W, H, pal, rnd } = P;
    const dark = mixc(pal[0], "#000000", 0.28);

    // 远处的低丘
    for (let l = 0; l < 3; l++) {
      const base = horizon - H * (0.006 + l * 0.012);
      const amp = H * (0.035 - l * 0.008);
      const pts = [];
      for (let i = 0; i <= 28; i++) {
        const t = i / 28;
        pts.push([t * W, base + Math.sin(t * Math.PI * 2.2 + l * 1.9) * amp]);
      }
      ctx.beginPath();
      ctx.moveTo(0, H);
      ctx.lineTo(0, pts[0][1]);
      for (const p of pts) ctx.lineTo(p[0], p[1]);
      ctx.lineTo(W, H);
      ctx.closePath();
      ctx.fillStyle = mixc(pal[1], pal[3], 0.12 + l * 0.13);
      ctx.fill();
    }

    // 潮湿的地面
    const g = ctx.createLinearGradient(0, horizon, 0, H);
    g.addColorStop(0, mixc(pal[2], pal[3], 0.25));
    g.addColorStop(0.35, pal[1]);
    g.addColorStop(1, mixc(pal[0], "#000000", 0.4));
    ctx.fillStyle = g;
    ctx.fillRect(0, horizon, W, H - horizon);

    // 地面上的反光
    for (let i = 0; i < 110; i++) {
      const y = horizon + Math.pow(rnd(), 1.4) * (H - horizon);
      const x = rnd() * W;
      const w = W * (0.01 + rnd() * 0.06);
      ctx.strokeStyle = rgba(pal[4], 0.02 + rnd() * 0.07);
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + w, y);
      ctx.stroke();
    }

    // 一个小小的远景人物：不画脸，只画轮廓
    const fh = H * 0.17;
    const feet = H * 0.84;
    const fx = W * 0.58;
    const headR = fh * 0.072;
    const headY = feet - fh * 0.86;
    const shoulderY = feet - fh * 0.68;
    const hemW = fh * 0.26;

    // 影子
    ctx.save();
    const sh = ctx.createRadialGradient(fx, feet + fh * 0.01, 0, fx, feet + fh * 0.01, fh * 0.3);
    sh.addColorStop(0, rgba("#000000", 0.4));
    sh.addColorStop(1, rgba("#000000", 0));
    ctx.fillStyle = sh;
    ctx.save();
    ctx.translate(fx, feet);
    ctx.scale(1, 0.22);
    ctx.beginPath();
    ctx.arc(0, 0, fh * 0.3, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    ctx.restore();

    // 裙摆
    ctx.beginPath();
    ctx.moveTo(fx - fh * 0.085, shoulderY);
    ctx.bezierCurveTo(fx - fh * 0.12, feet - fh * 0.35, fx - hemW / 2, feet - fh * 0.1, fx - hemW / 2, feet);
    ctx.quadraticCurveTo(fx, feet - fh * 0.025, fx + hemW / 2, feet);
    ctx.bezierCurveTo(fx + hemW / 2, feet - fh * 0.1, fx + fh * 0.12, feet - fh * 0.35, fx + fh * 0.085, shoulderY);
    ctx.closePath();
    ctx.fillStyle = dark;
    ctx.fill();

    // 肩与脖子
    ctx.beginPath();
    ctx.moveTo(fx - fh * 0.085, shoulderY);
    ctx.quadraticCurveTo(fx, shoulderY - fh * 0.05, fx + fh * 0.085, shoulderY);
    ctx.lineTo(fx + fh * 0.04, shoulderY - fh * 0.11);
    ctx.lineTo(fx - fh * 0.04, shoulderY - fh * 0.11);
    ctx.closePath();
    ctx.fill();

    // 头发与头
    ctx.beginPath();
    ctx.ellipse(fx, headY + headR * 0.25, headR * 1.3, headR * 1.55, 0, 0, Math.PI * 2);
    ctx.fillStyle = mixc(dark, pal[1], 0.2);
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(fx, headY, headR, headR * 1.12, 0, 0, Math.PI * 2);
    ctx.fillStyle = mixc(dark, pal[2], 0.12);
    ctx.fill();

    // 手臂
    ctx.strokeStyle = dark;
    ctx.lineWidth = Math.max(1.5, fh * 0.018);
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(fx - fh * 0.08, shoulderY + fh * 0.01);
    ctx.quadraticCurveTo(fx - fh * 0.1, feet - fh * 0.4, fx - fh * 0.065, feet - fh * 0.28);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(fx + fh * 0.08, shoulderY + fh * 0.01);
    ctx.quadraticCurveTo(fx + fh * 0.1, feet - fh * 0.4, fx + fh * 0.07, feet - fh * 0.28);
    ctx.stroke();

    // 逆光轮廓
    ctx.save();
    ctx.strokeStyle = rgba(pal[4], 0.35);
    ctx.lineWidth = Math.max(1, fh * 0.008);
    ctx.beginPath();
    ctx.ellipse(fx, headY + headR * 0.25, headR * 1.3, headR * 1.55, 0, Math.PI * 0.8, Math.PI * 1.7);
    ctx.stroke();
    ctx.restore();

    // 水面的倒影
    ctx.save();
    ctx.globalAlpha = 0.12;
    ctx.translate(fx, feet);
    ctx.scale(1, -0.35);
    ctx.translate(-fx, -feet);
    ctx.beginPath();
    ctx.moveTo(fx - fh * 0.085, shoulderY);
    ctx.bezierCurveTo(fx - fh * 0.12, feet - fh * 0.35, fx - hemW / 2, feet - fh * 0.1, fx - hemW / 2, feet);
    ctx.lineTo(fx + hemW / 2, feet);
    ctx.bezierCurveTo(fx + hemW / 2, feet - fh * 0.1, fx + fh * 0.12, feet - fh * 0.35, fx + fh * 0.085, shoulderY);
    ctx.closePath();
    ctx.fillStyle = dark;
    ctx.fill();
    ctx.restore();

    // 几只飞鸟
    for (let i = 0; i < 3; i++) {
      const bx = W * (0.3 + rnd() * 0.4);
      const by = H * (0.2 + rnd() * 0.1);
      const s = W * (0.008 + rnd() * 0.006);
      ctx.strokeStyle = rgba(pal[0], 0.55);
      ctx.lineWidth = 1.1;
      ctx.beginPath();
      ctx.moveTo(bx - s, by);
      ctx.quadraticCurveTo(bx, by - s * 0.7, bx, by);
      ctx.quadraticCurveTo(bx, by - s * 0.7, bx + s, by);
      ctx.stroke();
    }
  }

  /* ---------- 手绘手稿 ---------- */
  function sketchEllipse(cx, cy, rx, ry, rnd, amp = 0.02) {
    const p = new Path2D();
    const n = 36;
    for (let i = 0; i <= n; i++) {
      const a = (i / n) * Math.PI * 2;
      const j = 1 + (rnd() - 0.5) * amp;
      const x = cx + Math.cos(a) * rx * j;
      const y = cy + Math.sin(a) * ry * j;
      if (i) p.lineTo(x, y);
      else p.moveTo(x, y);
    }
    p.closePath();
    return p;
  }

  function sketchPoly(points, rnd, amp = 2) {
    const p = new Path2D();
    points.forEach((pt, i) => {
      const x = pt[0] + (rnd() - 0.5) * amp;
      const y = pt[1] + (rnd() - 0.5) * amp;
      if (i) p.lineTo(x, y);
      else p.moveTo(x, y);
    });
    p.closePath();
    return p;
  }

  function handStroke(path, color, width, alpha, rnd, passes = 2) {
    ctx.save();
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    for (let k = 0; k < passes; k++) {
      ctx.save();
      ctx.translate((rnd() - 0.5) * 2.6, (rnd() - 0.5) * 2.6);
      ctx.strokeStyle = rgba(color, alpha * (k ? 0.45 : 1));
      ctx.lineWidth = width * (k ? 0.65 : 1);
      ctx.stroke(path);
      ctx.restore();
    }
    ctx.restore();
  }

  function pencilHatch(path, color, alpha, bbox, rnd, angle = -0.75) {
    const [x0, y0, x1, y1] = bbox;
    ctx.save();
    ctx.clip(path);
    const n = Math.round(((x1 - x0) * (y1 - y0)) / 620);
    for (let i = 0; i < n; i++) {
      const x = x0 + rnd() * (x1 - x0);
      const y = y0 + rnd() * (y1 - y0);
      const len = 5 + rnd() * 15;
      const a = angle + (rnd() - 0.5) * 0.35;
      ctx.strokeStyle = rgba(color, alpha * (0.14 + rnd() * 0.2));
      ctx.lineWidth = 0.8 + rnd() * 1.2;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + Math.cos(a) * len, y + Math.sin(a) * len);
      ctx.stroke();
    }
    ctx.restore();
  }

  function pencilFill(path, color, alpha, bbox, rnd, angle = -0.75) {
    ctx.save();
    ctx.clip(path);
    ctx.fillStyle = rgba(color, alpha * 0.5);
    ctx.fill(path);
    ctx.restore();
    pencilHatch(path, color, alpha, bbox, rnd, angle);
  }

  function starPoints(cx, cy, r, inner, rnd) {
    const pts = [];
    for (let i = 0; i < 10; i++) {
      const a = -Math.PI / 2 + (i * Math.PI) / 5;
      const rad = i % 2 ? inner : r;
      pts.push([cx + Math.cos(a) * rad, cy + Math.sin(a) * rad]);
    }
    return pts;
  }

  function heartPath(cx, cy, s, rnd) {
    const p = new Path2D();
    p.moveTo(cx, cy + s * 0.38);
    p.bezierCurveTo(cx - s * 1.0, cy - s * 0.22, cx - s * 0.62, cy - s * 0.92, cx, cy - s * 0.36);
    p.bezierCurveTo(cx + s * 0.62, cy - s * 0.92, cx + s * 1.0, cy - s * 0.22, cx, cy + s * 0.38);
    p.closePath();
    return p;
  }

  function paintSketch(P) {
    const { W, H, pal, rnd, prompt } = P;
    const pen = P.style === "pen";
    const xrh = P.style === "xrh";
    const blue = "#3d6fa5";
    const ink = pal[0];
    const accent = pen ? pal[1] : pal[1];
    const second = pen ? pal[2] : pal[2];
    const third = pen ? pal[2] : pal[3];
    const paper = pal[5];
    const skin = mixc(paper, pen ? "#e6c8b8" : "#e9b695", 0.4);
    const hair = pen ? pal[1] : mixc(pal[0], "#2f1d17", 0.55);
    const sweater = pen ? pal[2] : mixc(second, paper, 0.18);
    const blush = pen ? pal[2] : accent;

    const cx = W * 0.5;
    const headR = W * 0.19;
    const headY = H * 0.43;
    const headRy = headR * 1.18;
    const shoulderY = H * 0.78;

    const rainbowStroke = (path, width, alpha) => {
      const cols = [ink, accent, blue, third, second];
      for (let k = 0; k < 2; k++) {
        const col = cols[(k + Math.floor(rnd() * cols.length)) % cols.length];
        ctx.save();
        ctx.translate((rnd() - 0.5) * 3.4, (rnd() - 0.5) * 3.4);
        ctx.strokeStyle = rgba(col, alpha * (k ? 0.5 : 0.9));
        ctx.lineWidth = width * (k ? 0.7 : 1);
        ctx.stroke(path);
        ctx.restore();
      }
    };
    const outline = (path, width, alpha) => {
      if (xrh) rainbowStroke(path, width, alpha);
      else handStroke(path, ink, width, alpha, rnd, 2);
    };

    /* 纸张 */
    ctx.fillStyle = paper;
    ctx.fillRect(0, 0, W, H);
    for (let i = 0; i < 5; i++) {
      const x = rnd() * W;
      const y = rnd() * H;
      const r = Math.min(W, H) * (0.2 + rnd() * 0.4);
      const g = ctx.createRadialGradient(x, y, 0, x, y, r);
      g.addColorStop(0, rgba(pal[4], 0.06));
      g.addColorStop(1, rgba(paper, 0));
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, W, H);
    }
    // 速写本的红边线
    ctx.strokeStyle = rgba("#b45a4a", 0.14);
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(W * 0.07, H * 0.06);
    ctx.lineTo(W * 0.07, H * 0.94);
    ctx.stroke();

    /* 胶带 */
    ctx.save();
    ctx.translate(W * 0.13, H * 0.065);
    ctx.rotate(-0.22);
    ctx.fillStyle = rgba(third, 0.28);
    ctx.fillRect(-W * 0.1, -H * 0.018, W * 0.2, H * 0.036);
    ctx.strokeStyle = rgba(third, 0.35);
    ctx.lineWidth = 1;
    for (let i = -4; i < 5; i++) {
      ctx.beginPath();
      ctx.moveTo(i * W * 0.025, -H * 0.018);
      ctx.lineTo(i * W * 0.025, H * 0.018);
      ctx.stroke();
    }
    ctx.restore();

    /* 头发（后层） */
    const hairBack = sketchEllipse(cx, headY + headRy * 0.08, headR * 1.3, headRy * 1.16, rnd, 0.018);

    const addHairTexture = (path, bbox) => {
      const [x0, y0, x1, y1] = bbox;
      ctx.save();
      ctx.clip(path);
      const cols = xrh ? [ink, accent, blue, third, second] : [accent, second, third, paper];
      const count = xrh ? 280 : 130;
      for (let i = 0; i < count; i++) {
        const x = x0 + rnd() * (x1 - x0);
        const y = y0 + rnd() * (y1 - y0);
        const len = 16 + rnd() * 62;
        const col = cols[i % cols.length];
        ctx.strokeStyle = rgba(col, (xrh ? 0.14 : 0.1) + rnd() * 0.2);
        ctx.lineWidth = 1.2 + rnd() * 2.4;
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.quadraticCurveTo(x + 6, y + len * 0.5, x + (rnd() - 0.5) * 26, y + len);
        ctx.stroke();
      }
      ctx.restore();
    };

    if (xrh) {
      ctx.save();
      ctx.fillStyle = rgba(mixc(paper, "#d3b596", 0.55), 0.68);
      ctx.fill(hairBack);
      ctx.restore();
      pencilHatch(hairBack, mixc(ink, "#8a5a3f", 0.45), 0.55, [cx - headR * 1.4, headY - headRy * 1.1, cx + headR * 1.4, shoulderY], rnd, -1.1);
      addHairTexture(hairBack, [cx - headR * 1.4, headY - headRy * 1.1, cx + headR * 1.4, shoulderY]);
      ctx.save();
      ctx.clip(hairBack);
      const strandCols = [ink, accent, blue, third, second];
      for (let i = 0; i < 58; i++) {
        const sx = cx + (rnd() - 0.5) * headR * 2.2;
        const sy = headY - headRy * 0.85 + rnd() * headRy * 0.2;
        const ex = sx + (rnd() - 0.5) * headR * 0.7;
        const ey = shoulderY + H * 0.01;
        ctx.strokeStyle = rgba(strandCols[i % strandCols.length], 0.18 + rnd() * 0.22);
        ctx.lineWidth = 1.3 + rnd() * 2.2;
        ctx.beginPath();
        ctx.moveTo(sx, sy);
        ctx.quadraticCurveTo(sx + (rnd() - 0.5) * headR * 0.5, headY + headRy * 0.4, ex, ey);
        ctx.stroke();
      }
      ctx.restore();
      rainbowStroke(hairBack, 2.6, 0.8);

      // 两侧的发片，把脸框起来
      for (const side of [-1, 1]) {
        const panel = new Path2D();
        panel.moveTo(cx + side * headR * 0.6, headY - headRy * 0.85);
        panel.bezierCurveTo(
          cx + side * headR * 1.12,
          headY - headRy * 0.4,
          cx + side * headR * 1.16,
          headY + headRy * 0.45,
          cx + side * headR * 0.85,
          shoulderY
        );
        panel.lineTo(cx + side * headR * 0.98, shoulderY);
        panel.bezierCurveTo(
          cx + side * headR * 1.02,
          headY + headRy * 0.5,
          cx + side * headR * 0.96,
          headY - headRy * 0.2,
          cx + side * headR * 0.6,
          headY - headRy * 0.85
        );
        panel.closePath();
        ctx.fillStyle = rgba(mixc(paper, "#d3b596", 0.55), 0.6);
        ctx.fill(panel);
        addHairTexture(panel, [
          cx + side * headR * 0.6,
          headY - headRy * 0.85,
          cx + side * headR * 1.18,
          shoulderY,
        ]);
        rainbowStroke(panel, 2.2, 0.7);
      }
    } else {
      ctx.save();
      ctx.fillStyle = rgba(hair, 0.82);
      ctx.fill(hairBack);
      ctx.restore();
      pencilHatch(hairBack, hair, 1.0, [cx - headR * 1.4, headY - headRy * 1.15, cx + headR * 1.4, shoulderY], rnd, -1.1);
      addHairTexture(hairBack, [cx - headR * 1.4, headY - headRy * 1.1, cx + headR * 1.4, shoulderY]);
      handStroke(hairBack, ink, 2.6, 0.8, rnd, 2);
    }
    // 彩铅挑染：几缕珊瑚 / 芥末 / 灰绿
    ctx.save();
    ctx.clip(hairBack);
    for (let i = 0; i < 55; i++) {
      const x = cx + (rnd() - 0.5) * headR * 2.5;
      const y = headY + (rnd() - 0.5) * headRy * 2.0;
      const len = 18 + rnd() * 46;
      ctx.strokeStyle = rgba([accent, second, third][i % 3], 0.08 + rnd() * 0.1);
      ctx.lineWidth = 1 + rnd() * 1.6;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.quadraticCurveTo(x + 8, y + len * 0.5, x + (rnd() - 0.5) * 20, y + len);
      ctx.stroke();
    }
    ctx.restore();

    // 两侧长发
    for (const side of [-1, 1]) {
      const lock = new Path2D();
      lock.moveTo(cx + side * headR * 0.95, headY - headRy * 0.55);
      lock.bezierCurveTo(
        cx + side * headR * 1.32,
        headY,
        cx + side * headR * 1.28,
        headY + headRy * 0.7,
        cx + side * headR * 0.78,
        shoulderY + H * 0.015
      );
      if (xrh) {
        handStroke(lock, mixc(paper, "#d3b596", 0.55), 16, 0.55, rnd, 1);
        rainbowStroke(lock, 2.2, 0.45);
      } else {
        handStroke(lock, hair, 9, 0.55, rnd, 1);
        handStroke(lock, ink, 1.6, 0.35, rnd, 1);
      }
    }

    /* 脖子 */
    const neck = new Path2D();
    neck.moveTo(cx - headR * 0.2, headY + headRy * 0.72);
    neck.lineTo(cx - headR * 0.16, shoulderY - H * 0.1);
    neck.lineTo(cx + headR * 0.16, shoulderY - H * 0.1);
    neck.lineTo(cx + headR * 0.2, headY + headRy * 0.72);
    neck.closePath();
    ctx.fillStyle = skin;
    ctx.fill(neck);
    outline(neck, 2.2, 0.65);

    /* 肩膀与毛衣 */
    const body = new Path2D();
    body.moveTo(cx - W * 0.29, H);
    body.bezierCurveTo(cx - W * 0.28, shoulderY + H * 0.03, cx - W * 0.2, shoulderY + H * 0.01, cx - W * 0.1, shoulderY - H * 0.01);
    body.lineTo(cx - W * 0.05, shoulderY - H * 0.1);
    body.lineTo(cx + W * 0.05, shoulderY - H * 0.1);
    body.lineTo(cx + W * 0.1, shoulderY - H * 0.01);
    body.bezierCurveTo(cx + W * 0.2, shoulderY + H * 0.01, cx + W * 0.28, shoulderY + H * 0.03, cx + W * 0.29, H);
    body.closePath();
    if (xrh) {
      ctx.fillStyle = rgba(mixc(paper, "#e5d1bd", 0.3), 0.35);
      ctx.fill(body);
      pencilHatch(body, third, 0.7, [cx - W * 0.3, shoulderY - H * 0.1, cx + W * 0.3, H], rnd, -0.6);
    } else {
      pencilFill(body, sweater, 0.55, [cx - W * 0.3, shoulderY - H * 0.1, cx + W * 0.3, H], rnd, -0.6);
    }
    outline(body, 2.4, 0.75);

    // 领口
    const collar = new Path2D();
    collar.moveTo(cx - W * 0.05, shoulderY - H * 0.1);
    collar.quadraticCurveTo(cx, shoulderY - H * 0.13, cx + W * 0.05, shoulderY - H * 0.1);
    handStroke(collar, ink, 2, 0.6, rnd, 1);

    // 肩线与衣褶
    ctx.save();
    ctx.strokeStyle = rgba(ink, 0.28);
    ctx.lineWidth = 1.4;
    for (const side of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(cx + side * W * 0.21, shoulderY + H * 0.01);
      ctx.quadraticCurveTo(cx + side * W * 0.18, shoulderY + H * 0.1, cx + side * W * 0.15, H);
      ctx.stroke();
    }
    ctx.restore();

    // 毛衣上的小爱心
    const patch = heartPath(cx + W * 0.13, shoulderY + H * 0.075, 14, rnd);
    ctx.fillStyle = rgba(accent, 0.28);
    ctx.fill(patch);
    handStroke(patch, accent, 1.4, 0.55, rnd, 1);

    // 手臂轮廓
    for (const side of [-1, 1]) {
      const arm = new Path2D();
      arm.moveTo(cx + side * W * 0.24, shoulderY + H * 0.015);
      arm.bezierCurveTo(
        cx + side * W * 0.265,
        shoulderY + H * 0.09,
        cx + side * W * 0.27,
        H * 0.92,
        cx + side * W * 0.245,
        H
      );
      handStroke(arm, ink, 1.8, 0.42, rnd, 1);
    }

    // 毛衣条纹
    ctx.save();
    ctx.clip(body);
    for (let i = 0; i < 4; i++) {
      const y = shoulderY + H * (0.03 + i * 0.045);
      ctx.strokeStyle = rgba(third, 0.16);
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(cx - W * 0.3, y);
      ctx.quadraticCurveTo(cx, y + 8, cx + W * 0.3, y);
      ctx.stroke();
    }
    ctx.restore();

    // 项链
    const chain = new Path2D();
    chain.moveTo(cx - W * 0.075, shoulderY - H * 0.075);
    chain.quadraticCurveTo(cx, shoulderY - H * 0.025, cx + W * 0.075, shoulderY - H * 0.075);
    handStroke(chain, second, 1.2, 0.5, rnd, 1);
    const pend = heartPath(cx, shoulderY + H * 0.005, 7, rnd);
    ctx.fillStyle = rgba(accent, 0.5);
    ctx.fill(pend);
    handStroke(pend, accent, 1, 0.5, rnd, 1);

    if (xrh) {
      ctx.save();
      ctx.translate(cx, shoulderY + H * 0.13);
      ctx.rotate(-0.05);
      ctx.font = `700 ${Math.round(H * 0.05)}px "Segoe Print","KaiTi",cursive`;
      ctx.textAlign = "center";
      const word = "me";
      const cols = [blue, accent];
      let total = 0;
      for (const ch of word) total += ctx.measureText(ch).width + 4;
      let wx = -total / 2;
      for (let i = 0; i < word.length; i++) {
        const ch = word[i];
        ctx.fillStyle = rgba(cols[i % cols.length], 0.7);
        ctx.fillText(ch, wx + ctx.measureText(ch).width / 2, 0);
        wx += ctx.measureText(ch).width + 4;
      }
      ctx.restore();
    }

    /* 脸 */
    const faceY = headY + headRy * 0.1;
    const face = sketchEllipse(cx, faceY, headR * 0.98, headRy * 0.98, rnd, 0.016);
    ctx.fillStyle = skin;
    ctx.fill(face);
    pencilHatch(face, mixc(skin, "#d99b7d", 0.4), 0.5, [cx - headR, faceY - headRy, cx + headR, faceY + headRy], rnd, -0.9);
    outline(face, 2.4, 0.8);

    /* 刘海：一片有弧度的发片 + 几根发丝 */
    const fringe = new Path2D();
    const fl = cx - headR * 1.0;
    const fr = cx + headR * 1.0;
    const ftop = headY - headRy * 1.0;
    const fbot = headY - headRy * 0.2;
    fringe.moveTo(fl, headY - headRy * 0.1);
    fringe.quadraticCurveTo(cx - headR * 1.15, headY - headRy * 0.86, cx - headR * 0.35, ftop);
    fringe.quadraticCurveTo(cx, ftop - headRy * 0.05, cx + headR * 0.35, ftop);
    fringe.quadraticCurveTo(cx + headR * 1.15, headY - headRy * 0.86, fr, headY - headRy * 0.1);
    const fsteps = 5;
    for (let i = 0; i < fsteps; i++) {
      const x1 = fr - (i / fsteps) * (fr - fl);
      const x2 = fr - ((i + 1) / fsteps) * (fr - fl);
      fringe.quadraticCurveTo((x1 + x2) / 2, fbot + (i % 2 ? 40 : 4), x2, fbot + (i % 2 ? 0 : 24));
    }
    fringe.closePath();
    if (xrh) {
      ctx.fillStyle = rgba(mixc(paper, "#d3b596", 0.55), 0.68);
      ctx.fill(fringe);
      addHairTexture(fringe, [cx - headR * 1.05, headY - headRy * 1.02, cx + headR * 1.05, fbot + 20]);
    } else {
      ctx.fillStyle = rgba(hair, 0.88);
      ctx.fill(fringe);
      pencilHatch(fringe, hair, 1.1, [cx - headR * 1.1, headY - headRy * 1.05, cx + headR * 1.1, fbot + 25], rnd, -1.2);
      addHairTexture(fringe, [cx - headR * 1.05, headY - headRy * 1.02, cx + headR * 1.05, fbot + 20]);
    }
    outline(fringe, 2.6, 0.82);

    // 几根翘起来的头发
    for (let i = 0; i < 6; i++) {
      const side = i % 2 ? 1 : -1;
      const fly = new Path2D();
      const sx = cx + side * headR * (0.2 + rnd() * 0.5);
      const sy = headY - headRy * (0.92 + rnd() * 0.12);
      fly.moveTo(sx, sy);
      fly.quadraticCurveTo(sx + side * 22, sy - 34, sx + side * (34 + rnd() * 22), sy - 52);
      if (xrh) rainbowStroke(fly, 1.4, 0.4);
      else handStroke(fly, ink, 1.4, 0.35, rnd, 1);
    }

    for (let i = 0; i < 8; i++) {
      const t = i / 7 - 0.5;
      const strand = new Path2D();
      strand.moveTo(cx + t * headR * 0.5, ftop + 12);
      strand.quadraticCurveTo(cx + t * headR * 1.0, headY - headRy * 0.55, cx + t * headR * 1.3, fbot + 18 + rnd() * 12);
      handStroke(strand, i % 3 ? ink : accent, 1.2, i % 3 ? 0.3 : 0.22, rnd, 1);
    }

    // 刘海在额头上的浅影
    ctx.save();
    ctx.fillStyle = rgba(ink, 0.06);
    ctx.beginPath();
    ctx.ellipse(cx, fbot + 18, headR * 0.9, 18, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // 中分线
    const part = new Path2D();
    part.moveTo(cx, headY - headRy * 0.98);
    part.quadraticCurveTo(cx + 4, headY - headRy * 0.75, cx, headY - headRy * 0.5);
    handStroke(part, ink, 1.4, 0.45, rnd, 1);

    /* 五官 */
    const eyeY = faceY - headRy * 0.02;
    const eyeDX = headR * 0.36;
    for (const side of [-1, 1]) {
      const ex = cx + side * eyeDX;
      const eye = sketchEllipse(ex, eyeY, 11.5, 16, rnd, 0.1);
      ctx.fillStyle = rgba(ink, 0.9);
      ctx.fill(eye);
      ctx.fillStyle = rgba(paper, 0.92);
      ctx.beginPath();
      ctx.arc(ex + 3, eyeY - 5, 2.6, 0, Math.PI * 2);
      ctx.fill();

      // 上眼睑
      const lid = new Path2D();
      lid.moveTo(ex - 13, eyeY - 4);
      lid.quadraticCurveTo(ex, eyeY - 28, ex + 13, eyeY - 4);
      handStroke(lid, ink, 2, 0.55, rnd, 1);

      // 睫毛
      const lash = new Path2D();
      lash.moveTo(ex + side * 10, eyeY - 5);
      lash.lineTo(ex + side * 16, eyeY - 10);
      handStroke(lash, ink, 1.6, 0.6, rnd, 1);

      // 眉毛
      const brow = new Path2D();
      brow.moveTo(ex - 14, eyeY - 34);
      brow.quadraticCurveTo(ex, eyeY - 43, ex + 14, eyeY - 32);
      handStroke(brow, ink, 2.2, 0.55, rnd, 1);

      // 腮红
      const b = sketchEllipse(cx + side * headR * 0.56, eyeY + headRy * 0.2, 25, 15, rnd, 0.2);
      ctx.fillStyle = rgba(blush, 0.08);
      ctx.fill(b);
      pencilHatch(b, blush, 0.9, [cx + side * headR * 0.3, eyeY, cx + side * headR * 0.8, eyeY + headRy * 0.4], rnd, -1);
      handStroke(b, blush, 1, 0.25, rnd, 1);
    }

    // 鼻子
    const noseY = eyeY + headRy * 0.18;
    const nose = new Path2D();
    nose.moveTo(cx - 1, noseY);
    nose.quadraticCurveTo(cx + 6, noseY + 8, cx - 2, noseY + 12);
    handStroke(nose, ink, 1.8, 0.55, rnd, 1);

    // 微笑
    const mouthY = eyeY + headRy * 0.38;
    const mouth = new Path2D();
    mouth.moveTo(cx - headR * 0.15, mouthY);
    mouth.quadraticCurveTo(cx, mouthY + headRy * 0.1, cx + headR * 0.15, mouthY);
    mouth.quadraticCurveTo(cx, mouthY + headRy * 0.045, cx - headR * 0.15, mouthY);
    mouth.closePath();
    ctx.fillStyle = rgba(accent, 0.16);
    ctx.fill(mouth);
    handStroke(mouth, ink, 2.3, 0.75, rnd, 1);

    /* 发夹 */
    const clipX = cx + headR * 0.86;
    const clipY = headY - headRy * 0.5;
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2;
      const petal = sketchEllipse(clipX + Math.cos(a) * 11, clipY + Math.sin(a) * 11, 7, 9, rnd, 0.15);
      ctx.fillStyle = rgba(accent, 0.25);
      ctx.fill(petal);
      handStroke(petal, accent, 1.3, 0.55, rnd, 1);
    }
    ctx.fillStyle = rgba(second, 0.8);
    ctx.beginPath();
    ctx.arc(clipX, clipY, 5, 0, Math.PI * 2);
    ctx.fill();

    /* 标题 */
    const title = /生日/.test(prompt)
      ? "Happy Birthday!"
      : /加油/.test(prompt)
      ? "Go!!"
      : rnd() > 0.5
      ? "Hi!"
      : "Go!!";
    ctx.save();
    ctx.translate(W * 0.09, H * 0.12);
    ctx.rotate(-0.06);
    const tsize = title.length > 6 ? H * 0.06 : H * 0.085;
    ctx.font = `700 ${Math.round(tsize)}px "Segoe Print","Comic Sans MS","KaiTi",cursive`;
    ctx.textAlign = "left";
    if (xrh) {
      const cols = [ink, accent, blue, third, second];
      let tx = 0;
      for (let i = 0; i < title.length; i++) {
        const ch = title[i];
        ctx.fillStyle = rgba(cols[i % cols.length], 0.85);
        ctx.fillText(ch, tx, (rnd() - 0.5) * 3);
        tx += ctx.measureText(ch).width + 2;
      }
    } else {
      ctx.fillStyle = rgba(accent, 0.5);
      ctx.fillText(title, 4, 4);
      ctx.fillStyle = rgba(ink, 0.82);
      ctx.fillText(title, 0, 0);
    }
    // 下划线
    ctx.strokeStyle = rgba(second, 0.6);
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(0, 12);
    ctx.quadraticCurveTo(ctx.measureText(title).width * 0.5, 18, ctx.measureText(title).width + 8, 10);
    ctx.stroke();
    ctx.restore();

    /* 对白气泡 */
    const phrase = /生日/.test(prompt)
      ? ["生日快乐！", "新的一岁"]
      : /加油/.test(prompt)
      ? ["加油呀！", "你可以的"]
      : rnd() > 0.5
      ? ["今天也要", "开心呀"]
      : ["慢慢来", "也很好"];
    const bx = W * 0.73;
    const by = H * 0.2;
    const brx = W * 0.14;
    const bry = H * 0.07;
    const bub = sketchEllipse(bx, by, brx, bry, rnd, 0.03);
    ctx.fillStyle = rgba(paper, 0.96);
    ctx.fill(bub);
    outline(bub, 2.2, 0.7);

    // 气泡尾巴
    const tail = new Path2D();
    tail.moveTo(bx - brx * 0.55, by + bry * 0.55);
    tail.quadraticCurveTo(cx + headR * 0.9, headY - headRy * 0.35, cx + headR * 0.82, headY - headRy * 0.05);
    handStroke(tail, ink, 1.8, 0.6, rnd, 1);

    ctx.fillStyle = rgba(ink, 0.82);
    ctx.font = `${Math.round(H * 0.032)}px "KaiTi","STKaiti","SimSun",serif`;
    ctx.textAlign = "center";
    ctx.fillText(phrase[0], bx, by - 4);
    ctx.fillText(phrase[1], bx, by + H * 0.042);

    // 气泡里的小爱心
    const bh = heartPath(bx + brx * 0.68, by - bry * 0.5, 9, rnd);
    ctx.fillStyle = rgba(accent, 0.35);
    ctx.fill(bh);
    handStroke(bh, accent, 1.2, 0.6, rnd, 1);

    /* 星星、爱心、闪光 */
    const starCols = [accent, second, third, ink];
    for (let i = 0; i < 7; i++) {
      const x = W * (0.08 + rnd() * 0.84);
      const y = H * (0.16 + rnd() * 0.7);
      if (Math.abs(x - cx) < headR * 1.1 && Math.abs(y - headY) < headRy * 1.2) continue;
      const r = W * (0.012 + rnd() * 0.02);
      const st = sketchPoly(starPoints(x, y, r, r * 0.45, rnd), rnd, 2);
      handStroke(st, starCols[i % starCols.length], 1.7, 0.5, rnd, 1);
    }
    for (let i = 0; i < 3; i++) {
      const x = W * (i < 2 ? 0.12 + rnd() * 0.12 : 0.8 + rnd() * 0.1);
      const y = H * (0.48 + rnd() * 0.25);
      const hp = heartPath(x, y, W * (0.016 + rnd() * 0.01), rnd);
      ctx.fillStyle = rgba(accent, 0.15);
      ctx.fill(hp);
      handStroke(hp, accent, 1.5, 0.55, rnd, 1);
    }
    for (let i = 0; i < 12; i++) {
      const x = W * rnd();
      const y = H * rnd();
      ctx.strokeStyle = rgba(second, 0.25 + rnd() * 0.2);
      ctx.lineWidth = 1.2;
      const s = W * 0.005;
      ctx.beginPath();
      ctx.moveTo(x - s, y);
      ctx.lineTo(x + s, y);
      ctx.moveTo(x, y - s);
      ctx.lineTo(x, y + s);
      ctx.stroke();
    }

    /* 左下角的小猫 */
    const catX = W * 0.15;
    const catY = H * 0.845;
    const cs = W * 0.048;
    const catBody = sketchEllipse(catX + cs * 0.15, catY + cs * 0.78, cs * 0.9, cs * 0.5, rnd, 0.08);
    ctx.fillStyle = rgba(mixc(second, paper, 0.6), 0.9);
    ctx.fill(catBody);
    handStroke(catBody, ink, 1.8, 0.65, rnd, 1);
    const catHead = sketchEllipse(catX, catY, cs, cs * 0.86, rnd, 0.07);
    ctx.fillStyle = rgba(mixc(second, paper, 0.55), 0.95);
    ctx.fill(catHead);
    handStroke(catHead, ink, 1.9, 0.7, rnd, 1);
    // 耳朵
    for (const side of [-1, 1]) {
      const ear = sketchPoly(
        [
          [catX + side * cs * 0.55, catY - cs * 0.5],
          [catX + side * cs * 0.95, catY - cs * 1.15],
          [catX + side * cs * 0.2, catY - cs * 0.82],
        ],
        rnd,
        2
      );
      ctx.fillStyle = rgba(mixc(second, paper, 0.55), 0.95);
      ctx.fill(ear);
      handStroke(ear, ink, 1.5, 0.65, rnd, 1);
    }
    // 眼睛 / 鼻子 / 胡须
    for (const side of [-1, 1]) {
      ctx.fillStyle = rgba(ink, 0.8);
      ctx.beginPath();
      ctx.arc(catX + side * cs * 0.32, catY - cs * 0.05, 2.4, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = rgba(ink, 0.4);
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(catX + side * cs * 0.35, catY + cs * 0.3);
      ctx.lineTo(catX + side * cs * 0.95, catY + cs * 0.22);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(catX + side * cs * 0.35, catY + cs * 0.36);
      ctx.lineTo(catX + side * cs * 0.9, catY + cs * 0.42);
      ctx.stroke();
    }
    const catNose = sketchPoly(
      [
        [catX - 4, catY + cs * 0.2],
        [catX + 4, catY + cs * 0.2],
        [catX, catY + cs * 0.32],
      ],
      rnd,
      1
    );
    ctx.fillStyle = rgba(accent, 0.65);
    ctx.fill(catNose);
    // 尾巴
    const catTail = new Path2D();
    catTail.moveTo(catX + cs * 0.9, catY + cs * 0.9);
    catTail.bezierCurveTo(catX + cs * 1.6, catY + cs * 0.8, catX + cs * 1.55, catY + cs * 0.3, catX + cs * 1.1, catY + cs * 0.45);
    handStroke(catTail, ink, 2, 0.6, rnd, 1);

    if (/生日/.test(prompt)) {
      const hatX = cx + headR * 0.6;
      const hatY = headY - headRy * 0.98;
      const hat = new Path2D();
      hat.moveTo(hatX - 38, hatY + 42);
      hat.lineTo(hatX, hatY - 70);
      hat.lineTo(hatX + 38, hatY + 42);
      hat.closePath();
      ctx.fillStyle = rgba(second, 0.45);
      ctx.fill(hat);
      outline(hat, 2, 0.7);
      for (let i = 0; i < 3; i++) {
        ctx.strokeStyle = rgba(accent, 0.35);
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(hatX - 26 + i * 12, hatY + 20 - i * 8);
        ctx.lineTo(hatX + 26 - i * 12, hatY + 20 - i * 8);
        ctx.stroke();
      }
      ctx.fillStyle = rgba(accent, 0.7);
      ctx.beginPath();
      ctx.arc(hatX, hatY - 76, 9, 0, Math.PI * 2);
      ctx.fill();
    }

    if (xrh) {
      // 右侧的笔：让画面像一张摊开的速写本
      ctx.save();
      ctx.translate(W * 0.94, H * 0.46);
      ctx.rotate(0.28);
      const pw = 26;
      const pl = H * 0.42;
      const pen = new Path2D();
      if (typeof pen.roundRect === "function") pen.roundRect(-pw / 2, -pl / 2, pw, pl, 7);
      else pen.rect(-pw / 2, -pl / 2, pw, pl);
      ctx.fillStyle = "rgba(232,162,58,0.9)";
      ctx.fill(pen);
      outline(pen, 2, 0.65);
      // 笔帽
      ctx.fillStyle = "rgba(58,52,46,0.85)";
      ctx.fillRect(-pw / 2, -pl / 2, pw, pl * 0.28);
      ctx.fillStyle = "rgba(201,168,124,0.8)";
      ctx.fillRect(-pw / 2, -pl / 2 + pl * 0.28, pw, 5);
      // 笔夹
      ctx.strokeStyle = "rgba(40,36,32,0.8)";
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(-pw / 2, -pl / 2 + 10);
      ctx.lineTo(-pw / 2 - 8, -pl / 2 + 10);
      ctx.lineTo(-pw / 2 - 8, -pl / 2 + pl * 0.2);
      ctx.stroke();
      // 笔尖
      ctx.fillStyle = "rgba(201,168,124,0.9)";
      ctx.beginPath();
      ctx.moveTo(-pw / 2, pl / 2 - 6);
      ctx.lineTo(pw / 2, pl / 2 - 6);
      ctx.lineTo(0, pl / 2 + 18);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }

    /* 彩铅颗粒 */
    const texCols = [hair, accent, second, third];
    for (let i = 0; i < 700; i++) {
      const x = rnd() * W;
      const y = rnd() * H;
      const len = 5 + rnd() * 18;
      const a = -0.8 + (rnd() - 0.5) * 0.5;
      ctx.strokeStyle = rgba(texCols[i % texCols.length], 0.012 + rnd() * 0.025);
      ctx.lineWidth = 0.8 + rnd();
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + Math.cos(a) * len, y + Math.sin(a) * len);
      ctx.stroke();
    }

    /* 右下角手写日期 */
    ctx.fillStyle = rgba(ink, 0.4);
    ctx.font = `${Math.round(H * 0.022)}px "Segoe Print","KaiTi",cursive`;
    ctx.textAlign = "right";
    ctx.fillText("sketch · 2026", W * 0.93, H * 0.955);
  }

  /* ---------- 本地画笔手稿（无 API） ---------- */
  function paintBrush(P) {
    const { W, H, pal, rnd, prompt } = P;
    const paper = pal[5];
    const ink = pal[0];
    const accent = pal[1];
    const second = pal[2];
    const third = pal[3];
    const skin = mixc(paper, "#f0c6a8", 0.45);
    const hair = mixc(ink, "#3a241b", 0.55);
    const blue = "#3d6fa5";
    const cx = W * 0.48;
    const headR = W * 0.155;
    const headY = H * 0.33;
    const headRy = headR * 1.05;
    const shoulderY = H * 0.52;
    const hipY = H * 0.72;

    const q = (x0, y0, qx, qy, x1, y1, n = 14) => {
      const out = [];
      for (let i = 0; i <= n; i++) {
        const t = i / n;
        const u = 1 - t;
        out.push([u * u * x0 + 2 * u * t * qx + t * t * x1, u * u * y0 + 2 * u * t * qy + t * t * y1]);
      }
      return out;
    };
    const ell = (ex, ey, rx, ry, n = 44, rot = 0) => {
      const out = [];
      for (let i = 0; i <= n; i++) {
        const a = (i / n) * Math.PI * 2;
        out.push([ex + Math.cos(a) * rx * Math.cos(rot) - Math.sin(a) * ry * Math.sin(rot), ey + Math.cos(a) * rx * Math.sin(rot) + Math.sin(a) * ry * Math.cos(rot)]);
      }
      return out;
    };
    const poly = (pts) => {
      const p = new Path2D();
      pts.forEach(([x, y], i) => (i ? p.lineTo(x, y) : p.moveTo(x, y)));
      p.closePath();
      return p;
    };
    const wash = (pts, color, alpha) => {
      ctx.fillStyle = rgba(color, alpha);
      ctx.fill(poly(pts));
    };
    const strokeLine = (pts, color, w, alpha) => {
      ctx.strokeStyle = rgba(color, alpha);
      ctx.lineWidth = w;
      ctx.beginPath();
      pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
      ctx.stroke();
    };
    const brush = (pts, color, width, alpha, passes = 1) => {
      if (pts.length < 2) return;
      for (let pass = 0; pass < passes; pass++) {
        const col = pass === 0 ? color : [accent, blue, third][pass % 3];
        ctx.save();
        ctx.translate((rnd() - 0.5) * 3, (rnd() - 0.5) * 3);
        ctx.fillStyle = rgba(col, pass === 0 ? alpha : alpha * 0.45);
        ctx.beginPath();
        const left = [];
        const right = [];
        for (let i = 0; i < pts.length; i++) {
          const p = pts[i];
          const prev = pts[Math.max(0, i - 1)];
          const next = pts[Math.min(pts.length - 1, i + 1)];
          let dx = next[0] - prev[0];
          let dy = next[1] - prev[1];
          const len = Math.hypot(dx, dy) || 1;
          dx /= len;
          dy /= len;
          const t = i / (pts.length - 1);
          const profile = 0.25 + 0.75 * Math.sin(Math.PI * Math.min(1, t * 1.04));
          const w = (width * (0.75 + rnd() * 0.35) * profile) / 2;
          left.push([p[0] - dy * w, p[1] + dx * w]);
          right.push([p[0] + dy * w, p[1] - dx * w]);
        }
        left.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
        right.reverse().forEach(([x, y]) => ctx.lineTo(x, y));
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      }
      // 笔芯
      strokeLine(pts, color, Math.max(1, width * 0.18), Math.min(0.9, alpha * 1.15));
    };

    /* 纸张 */
    ctx.fillStyle = paper;
    ctx.fillRect(0, 0, W, H);
    for (let i = 0; i < 6; i++) {
      const x = rnd() * W;
      const y = rnd() * H;
      const r = Math.min(W, H) * (0.2 + rnd() * 0.5);
      const g = ctx.createRadialGradient(x, y, 0, x, y, r);
      g.addColorStop(0, rgba(pal[4], 0.05));
      g.addColorStop(1, rgba(paper, 0));
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, W, H);
    }
    ctx.strokeStyle = rgba("#b45a4a", 0.1);
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(W * 0.07, H * 0.06);
    ctx.lineTo(W * 0.07, H * 0.94);
    ctx.stroke();

    // 胶带
    ctx.save();
    ctx.translate(W * 0.12, H * 0.07);
    ctx.rotate(-0.2);
    ctx.fillStyle = rgba(third, 0.26);
    ctx.fillRect(-W * 0.09, -H * 0.015, W * 0.18, H * 0.03);
    ctx.strokeStyle = rgba(third, 0.3);
    for (let i = -3; i < 4; i++) {
      ctx.beginPath();
      ctx.moveTo(i * W * 0.025, -H * 0.015);
      ctx.lineTo(i * W * 0.025, H * 0.015);
      ctx.stroke();
    }
    ctx.restore();

    /* 后层头发：松散的长线 + 丸子头 */
    for (let i = 0; i < 34; i++) {
      const sx = cx + (rnd() - 0.5) * headR * 1.2;
      const sy = headY - headRy * 0.85 + rnd() * headRy * 0.3;
      const ex = cx + (rnd() - 0.5) * headR * 2.0;
      const ey = headY + headRy * (0.7 + rnd() * 0.8);
      brush(q(sx, sy, sx + (rnd() - 0.5) * headR, sy + headRy * 0.5, ex, ey, 10), hair, 3.4 + rnd() * 2, 0.3 + rnd() * 0.2, 1);
    }
    // 丸子头
    const bunX = cx + headR * 0.5;
    const bunY = headY - headRy * 1.05;
    for (let i = 0; i < 14; i++) {
      const a = rnd() * Math.PI * 2;
      const r = 18 + rnd() * 22;
      brush(
        q(bunX - 30, bunY - 12, bunX + Math.cos(a) * r, bunY + Math.sin(a) * r, bunX + 30, bunY + 14, 8),
        i % 5 ? hair : accent,
        2.4,
        0.35,
        1
      );
    }

    /* T 恤 + 肩膀（半身） */
    const torso = [
      ...q(cx - headR * 0.55, shoulderY, cx - W * 0.2, shoulderY + H * 0.1, cx - W * 0.17, H, 14),
      [cx + W * 0.17, H],
      ...q(cx + W * 0.17, H, cx + W * 0.2, shoulderY + H * 0.1, cx + headR * 0.55, shoulderY, 14).slice(1),
    ];
    wash(torso, "#f3e6d4", 0.92);
    brush(torso, ink, 3.2, 0.6, 2);
    // 领口
    strokeLine(q(cx - headR * 0.3, shoulderY - H * 0.005, cx, shoulderY + H * 0.03, cx + headR * 0.3, shoulderY - H * 0.005, 10), ink, 2.4, 0.55);
    // 袖子
    brush(q(cx - headR * 0.62, shoulderY + 4, cx - W * 0.2, shoulderY + H * 0.09, cx - W * 0.21, shoulderY + H * 0.14, 10), ink, 2.6, 0.45, 1);
    brush(q(cx + headR * 0.62, shoulderY + 4, cx + W * 0.2, shoulderY + H * 0.09, cx + W * 0.21, shoulderY + H * 0.14, 10), ink, 2.6, 0.45, 1);
    // 衣服上的字
    ctx.save();
    ctx.translate(cx, shoulderY + H * 0.17);
    ctx.rotate(-0.04);
    ctx.font = `700 ${Math.round(H * 0.05)}px "Segoe Print","KaiTi",cursive`;
    ctx.textAlign = "center";
    ctx.fillStyle = rgba(ink, 0.65);
    ctx.fillText("me", 0, 0);
    ctx.restore();
    // 两条手臂
    brush(q(cx - headR * 0.78, shoulderY + H * 0.02, cx - W * 0.22, shoulderY + H * 0.14, cx - W * 0.24, H * 0.95, 14), ink, 3, 0.5, 1);
    brush(q(cx + headR * 0.78, shoulderY + H * 0.02, cx + W * 0.22, shoulderY + H * 0.14, cx + W * 0.24, H * 0.95, 14), ink, 3, 0.5, 1);

    /* 脖子 */
    brush(q(cx - headR * 0.28, headY + headRy * 0.9, cx - headR * 0.2, shoulderY, cx, shoulderY + 6, 8), ink, 2.4, 0.5, 1);
    brush(q(cx + headR * 0.28, headY + headRy * 0.9, cx + headR * 0.2, shoulderY, cx, shoulderY + 6, 8), ink, 2.4, 0.5, 1);

    /* 头 */
    const hairHalo = ell(cx, headY - headRy * 0.06, headR * 1.14, headRy * 1.14, 44);
    wash(hairHalo, hair, 0.12);
    const face = ell(cx, headY, headR, headRy, 52);
    wash(face, skin, 0.96);
    brush(face, ink, 3.8, 0.65, 2);

    /* 头发：不铺满，用一圈松散发丝 */
    for (let i = 0; i < 26; i++) {
      const side = i % 2 ? 1 : -1;
      const sx = cx + side * headR * (0.1 + rnd() * 0.5);
      const sy = headY - headRy * (0.85 + rnd() * 0.2);
      const ex = cx + side * headR * (0.95 + rnd() * 0.25);
      const ey = headY + headRy * (0.3 + rnd() * 0.7);
      brush(q(sx, sy, cx + side * headR * (0.75 + rnd() * 0.2), headY - headRy * 0.2, ex, ey, 10), i % 5 ? hair : [accent, blue][i % 2], 2 + rnd() * 2, 0.28 + rnd() * 0.14, 1);
    }

    /* 头发：刘海（只到额头） */
    for (const side of [-1, 1]) {
      for (let k = 0; k < 4; k++) {
        const sx = cx + side * headR * (0.05 + k * 0.1);
        const sy = headY - headRy * (0.95 - k * 0.03);
        const ex = cx + side * headR * (0.95 - k * 0.2);
        const ey = headY - headRy * (0.34 - k * 0.04);
        brush(q(sx, sy, cx + side * headR * 0.4, headY - headRy * 0.65, ex, ey, 10), k % 2 ? hair : ink, 2.6 + rnd() * 1.2, 0.38, 1);
      }
    }
    // 头顶碎发
    for (let i = 0; i < 6; i++) {
      const sx = cx + (rnd() - 0.5) * headR;
      brush(q(sx, headY - headRy * 0.95, sx + (rnd() - 0.5) * 40, headY - headRy * 1.2, sx + (rnd() - 0.5) * 65, headY - headRy * 1.32, 8), i % 3 ? hair : accent, 1.8, 0.35, 1);
    }

    /* 五官：小豆眼 + 笑嘴 + 腮红 */
    const eyeY = headY + headRy * 0.02;
    for (const side of [-1, 1]) {
      const ex = cx + side * headR * 0.34;
      strokeLine(q(ex - 12, eyeY, ex, eyeY - 7, ex + 12, eyeY, 6), ink, 3, 0.7);
      ctx.fillStyle = rgba(ink, 0.75);
      ctx.beginPath();
      ctx.arc(ex + 2, eyeY + 5, 2.6, 0, Math.PI * 2);
      ctx.fill();
      // 眉毛
      strokeLine(q(ex - 18, eyeY - 30, ex, eyeY - 38, ex + 18, eyeY - 30, 6), ink, 2, 0.3);
      // 腮红
      for (let k = 0; k < 4; k++) {
        const bx = cx + side * headR * 0.55 + k * 6;
        const by = eyeY + 35;
        strokeLine(q(bx, by, bx + 3, by + 14, bx + 1, by + 24, 3), accent, 2.2, 0.35);
      }
    }
    // 鼻子
    strokeLine(q(cx - 2, eyeY + 30, cx + 4, eyeY + 38, cx - 4, eyeY + 40, 4), ink, 2, 0.4);
    // 嘴
    const mouth = q(cx - headR * 0.18, eyeY + 58, cx, eyeY + 74, cx + headR * 0.18, eyeY + 56, 10);
    strokeLine(mouth, ink, 3, 0.65);
    // 下唇
    strokeLine(q(cx - 10, eyeY + 64, cx, eyeY + 70, cx + 10, eyeY + 63, 4), accent, 1.6, 0.25);

    /* 头发：侧边和丸子头的线 */
    for (let i = 0; i < 8; i++) {
      const side = i % 2 ? 1 : -1;
      const sx = cx + side * headR * 1.02;
      brush(q(sx, headY - headRy * 0.3, sx + side * 26, headY + headRy * 0.5, sx + side * 14, headY + headRy * 1.25, 10), i % 4 ? hair : blue, 2, 0.3, 1);
    }

    /* 标题 */
    const title = /生日/.test(prompt) ? "Happy Birthday!" : "Go!!";
    ctx.save();
    ctx.translate(W * 0.08, H * 0.1);
    ctx.rotate(-0.05);
    const tsize = title.length > 6 ? H * 0.055 : H * 0.08;
    ctx.font = `700 ${Math.round(tsize)}px "Segoe Print","Comic Sans MS","KaiTi",cursive`;
    const cols = [ink, accent, blue, third, second];
    let tx = 0;
    for (let i = 0; i < title.length; i++) {
      const ch = title[i];
      ctx.fillStyle = rgba(cols[i % cols.length], 0.75);
      ctx.fillText(ch, tx, (rnd() - 0.5) * 4);
      tx += ctx.measureText(ch).width + 3;
    }
    ctx.restore();

    /* 对白气泡 */
    const phrase = /生日/.test(prompt) ? ["生日快乐！", "新的一岁"] : /加油/.test(prompt) ? ["加油呀！", "你可以的"] : ["今天也要", "开心呀"];
    const bx = W * 0.73;
    const by = H * 0.2;
    const bub = ell(bx, by, W * 0.14, H * 0.065, 40, 0.03);
    ctx.fillStyle = rgba(paper, 0.9);
    ctx.fill(poly(bub));
    brush(bub, ink, 2.4, 0.55, 1);
    strokeLine(q(bx - W * 0.08, by + H * 0.05, cx + headR * 1.1, headY - headRy * 0.5, cx + headR * 0.85, headY - headRy * 0.1, 8), ink, 1.8, 0.4);
    ctx.fillStyle = rgba(ink, 0.7);
    ctx.font = `${Math.round(H * 0.028)}px "KaiTi","STKaiti","SimSun",serif`;
    ctx.textAlign = "center";
    ctx.fillText(phrase[0], bx, by - 2);
    ctx.fillText(phrase[1], bx, by + H * 0.037);

    /* 涂鸦 */
    for (let i = 0; i < 8; i++) {
      const x = W * (0.1 + rnd() * 0.8);
      const y = H * (0.18 + rnd() * 0.65);
      if (Math.abs(x - cx) < headR * 1.2 && Math.abs(y - headY) < headRy * 1.4) continue;
      const pts = starPoints(x, y, W * (0.008 + rnd() * 0.012), W * (0.003 + rnd() * 0.005), rnd);
      brush(pts.concat([pts[0]]), [accent, blue, third, second][i % 4], 1.8, 0.35, 1);
    }
    // 小猫
    const catX = W * 0.14;
    const catY = H * 0.86;
    const cs = W * 0.035;
    const catHead = ell(catX, catY, cs, cs * 0.85, 24);
    wash(catHead, second, 0.3);
    brush(catHead, ink, 2, 0.5, 1);
    for (const side of [-1, 1]) {
      const ear = [[catX + side * cs * 0.55, catY - cs * 0.5], [catX + side * cs * 0.95, catY - cs * 1.15], [catX + side * cs * 0.25, catY - cs * 0.8]];
      wash(ear, second, 0.3);
      brush(ear.concat([ear[0]]), ink, 1.8, 0.5, 1);
      ctx.fillStyle = rgba(ink, 0.7);
      ctx.beginPath();
      ctx.arc(catX + side * cs * 0.3, catY - 2, 2, 0, Math.PI * 2);
      ctx.fill();
    }
    strokeLine(q(catX - cs * 0.7, catY + cs * 0.5, catX, catY + cs * 0.9, catX + cs * 0.7, catY + cs * 0.5, 8), ink, 2, 0.4);

    /* 颗粒 */
    for (let i = 0; i < 500; i++) {
      const x = rnd() * W;
      const y = rnd() * H;
      const len = 4 + rnd() * 14;
      const a = -0.8 + (rnd() - 0.5) * 0.5;
      ctx.strokeStyle = rgba([hair, accent, second, third][i % 4], 0.012 + rnd() * 0.02);
      ctx.lineWidth = 0.8 + rnd();
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + Math.cos(a) * len, y + Math.sin(a) * len);
      ctx.stroke();
    }

    ctx.fillStyle = rgba(ink, 0.35);
    ctx.font = `${Math.round(H * 0.02)}px "Segoe Print","KaiTi",cursive`;
    ctx.textAlign = "right";
    ctx.fillText("sketch · 2026", W * 0.93, H * 0.96);
  }

  /* ---------- 本地动画手绘（无 API） ---------- */
  function paintAnime(P) {
    const { W, H, pal, rnd, prompt } = P;
    const paper = pal[5];
    const ink = pal[0];
    const accent = pal[1];
    const second = pal[2];
    const third = pal[3];
    const skin = mixc(paper, "#f2cfb4", 0.55);
    const skinShade = mixc(skin, "#d99777", 0.35);
    const hair = mixc(ink, "#43281e", 0.5);
    const hairLight = mixc(hair, "#b07a55", 0.4);
    const cx = W * 0.5;
    const headR = W * 0.19;
    const headY = H * 0.4;
    const headRy = headR * 1.12;
    const shoulderY = H * 0.8;

    /* 纸张 */
    ctx.fillStyle = paper;
    ctx.fillRect(0, 0, W, H);
    for (let i = 0; i < 5; i++) {
      const x = rnd() * W;
      const y = rnd() * H;
      const r = Math.min(W, H) * (0.2 + rnd() * 0.4);
      const g = ctx.createRadialGradient(x, y, 0, x, y, r);
      g.addColorStop(0, rgba(pal[4], 0.06));
      g.addColorStop(1, rgba(paper, 0));
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, W, H);
    }
    ctx.strokeStyle = rgba("#b45a4a", 0.12);
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(W * 0.07, H * 0.06);
    ctx.lineTo(W * 0.07, H * 0.94);
    ctx.stroke();

    /* 胶带 */
    ctx.save();
    ctx.translate(W * 0.13, H * 0.065);
    ctx.rotate(-0.22);
    ctx.fillStyle = rgba(third, 0.3);
    ctx.fillRect(-W * 0.1, -H * 0.018, W * 0.2, H * 0.036);
    ctx.strokeStyle = rgba(third, 0.35);
    ctx.lineWidth = 1;
    for (let i = -4; i < 5; i++) {
      ctx.beginPath();
      ctx.moveTo(i * W * 0.025, -H * 0.018);
      ctx.lineTo(i * W * 0.025, H * 0.018);
      ctx.stroke();
    }
    ctx.restore();

    /* 后层头发 */
    const hb = new Path2D();
    hb.moveTo(cx, headY - headRy * 1.18);
    hb.bezierCurveTo(cx + headR * 1.18, headY - headRy * 1.06, cx + headR * 1.32, headY + headRy * 0.22, cx + headR * 1.12, shoulderY + H * 0.02);
    hb.lineTo(cx - headR * 1.12, shoulderY + H * 0.02);
    hb.bezierCurveTo(cx - headR * 1.32, headY + headRy * 0.22, cx - headR * 1.18, headY - headRy * 1.06, cx, headY - headRy * 1.18);
    hb.closePath();
    const hg = ctx.createLinearGradient(0, headY - headRy, 0, shoulderY);
    hg.addColorStop(0, mixc(hair, "#000000", 0.18));
    hg.addColorStop(0.6, hair);
    hg.addColorStop(1, mixc(hair, "#000000", 0.28));
    ctx.fillStyle = hg;
    ctx.fill(hb);
    handStroke(hb, ink, 2.6, 0.85, rnd, 2);

    // 后发里的挑染
    ctx.save();
    ctx.clip(hb);
    for (let i = 0; i < 60; i++) {
      const x = cx + (rnd() - 0.5) * headR * 2.5;
      const y = headY + (rnd() - 0.5) * headRy * 2.2;
      const len = 20 + rnd() * 60;
      ctx.strokeStyle = rgba([hairLight, accent, third][i % 3], 0.1 + rnd() * 0.12);
      ctx.lineWidth = 1 + rnd() * 2;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.quadraticCurveTo(x + 10, y + len * 0.5, x + (rnd() - 0.5) * 30, y + len);
      ctx.stroke();
    }
    ctx.restore();

    // 头顶的高光
    ctx.save();
    ctx.clip(hb);
    const gloss = ctx.createLinearGradient(0, headY - headRy * 0.9, 0, headY - headRy * 0.2);
    gloss.addColorStop(0, rgba(hairLight, 0.22));
    gloss.addColorStop(1, rgba(hairLight, 0));
    ctx.fillStyle = gloss;
    ctx.beginPath();
    ctx.ellipse(cx - headR * 0.2, headY - headRy * 0.55, headR * 0.7, headRy * 0.25, -0.1, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    /* 身体 */
    const body = new Path2D();
    body.moveTo(cx - W * 0.3, H);
    body.bezierCurveTo(cx - W * 0.29, shoulderY + H * 0.02, cx - W * 0.2, shoulderY - H * 0.005, cx - W * 0.095, shoulderY - H * 0.025);
    body.lineTo(cx - W * 0.045, shoulderY - H * 0.12);
    body.lineTo(cx + W * 0.045, shoulderY - H * 0.12);
    body.lineTo(cx + W * 0.095, shoulderY - H * 0.025);
    body.bezierCurveTo(cx + W * 0.2, shoulderY - H * 0.005, cx + W * 0.29, shoulderY + H * 0.02, cx + W * 0.3, H);
    body.closePath();
    const bg = ctx.createLinearGradient(0, shoulderY - H * 0.1, 0, H);
    bg.addColorStop(0, "#f4e5d2");
    bg.addColorStop(1, "#e4cdb2");
    ctx.fillStyle = bg;
    ctx.fill(body);
    handStroke(body, ink, 2.4, 0.8, rnd, 2);
    // 毛衣阴影
    ctx.save();
    ctx.clip(body);
    ctx.fillStyle = rgba(skinShade, 0.12);
    ctx.beginPath();
    ctx.ellipse(cx, shoulderY + H * 0.1, W * 0.2, H * 0.1, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // V 领
    const vneck = new Path2D();
    vneck.moveTo(cx - W * 0.1, shoulderY - H * 0.11);
    vneck.quadraticCurveTo(cx, shoulderY - H * 0.015, cx + W * 0.1, shoulderY - H * 0.11);
    handStroke(vneck, ink, 2, 0.55, rnd, 1);
    ctx.save();
    ctx.clip(body);
    ctx.fillStyle = rgba(skinShade, 0.1);
    ctx.beginPath();
    ctx.ellipse(cx, shoulderY - H * 0.04, W * 0.06, H * 0.05, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    // 领结
    const bowL = heartPath(cx - W * 0.035, shoulderY - H * 0.02, 12, rnd);
    const bowR = heartPath(cx + W * 0.035, shoulderY - H * 0.02, 12, rnd);
    ctx.fillStyle = rgba(accent, 0.55);
    ctx.fill(bowL);
    ctx.fill(bowR);
    handStroke(bowL, accent, 1.2, 0.6, rnd, 1);
    handStroke(bowR, accent, 1.2, 0.6, rnd, 1);

    /* 脖子 */
    const neck = new Path2D();
    neck.moveTo(cx - headR * 0.22, headY + headRy * 0.72);
    neck.lineTo(cx - headR * 0.16, shoulderY - H * 0.09);
    neck.lineTo(cx + headR * 0.16, shoulderY - H * 0.09);
    neck.lineTo(cx + headR * 0.22, headY + headRy * 0.72);
    neck.closePath();
    ctx.fillStyle = skin;
    ctx.fill(neck);
    ctx.fillStyle = rgba(skinShade, 0.3);
    ctx.beginPath();
    ctx.ellipse(cx, headY + headRy * 0.78, headR * 0.2, 18, 0, 0, Math.PI * 2);
    ctx.fill();
    handStroke(neck, ink, 2.2, 0.6, rnd, 2);

    /* 耳朵 */
    for (const side of [-1, 1]) {
      const ear = sketchEllipse(cx + side * headR * 0.96, headY + headRy * 0.12, 18, 30, rnd, 0.08);
      ctx.fillStyle = skin;
      ctx.fill(ear);
      handStroke(ear, ink, 1.8, 0.55, rnd, 1);
    }

    /* 脸 */
    const face = new Path2D();
    face.moveTo(cx, headY - headRy * 0.98);
    face.bezierCurveTo(cx + headR * 0.86, headY - headRy * 0.82, cx + headR * 1.02, headY - headRy * 0.14, cx + headR * 0.84, headY + headRy * 0.38);
    face.bezierCurveTo(cx + headR * 0.68, headY + headRy * 0.76, cx + headR * 0.32, headY + headRy * 1.0, cx, headY + headRy * 1.02);
    face.bezierCurveTo(cx - headR * 0.32, headY + headRy * 1.0, cx - headR * 0.68, headY + headRy * 0.76, cx - headR * 0.84, headY + headRy * 0.38);
    face.bezierCurveTo(cx - headR * 1.02, headY - headRy * 0.14, cx - headR * 0.86, headY - headRy * 0.82, cx, headY - headRy * 0.98);
    face.closePath();
    const fg = ctx.createLinearGradient(0, headY - headRy, 0, headY + headRy);
    fg.addColorStop(0, mixc(skin, "#ffffff", 0.18));
    fg.addColorStop(0.6, skin);
    fg.addColorStop(1, mixc(skin, skinShade, 0.25));
    ctx.fillStyle = fg;
    ctx.fill(face);
    handStroke(face, ink, 2.6, 0.8, rnd, 2);

    // 脸颊阴影
    ctx.save();
    ctx.clip(face);
    const cheekShade = ctx.createRadialGradient(cx, headY + headRy * 0.9, 0, cx, headY + headRy * 0.9, headR * 1.1);
    cheekShade.addColorStop(0, rgba(skinShade, 0.18));
    cheekShade.addColorStop(1, rgba(skinShade, 0));
    ctx.fillStyle = cheekShade;
    ctx.fillRect(cx - headR, headY - headRy, headR * 2, headRy * 2.2);
    ctx.restore();

    /* 眼睛 */
    const ey = headY + headRy * 0.04;
    const exOff = headR * 0.36;
    const ew = headR * 0.42;
    const eh = headR * 0.38;
    for (const side of [-1, 1]) {
      const ex = cx + side * exOff;
      const eye = new Path2D();
      eye.moveTo(ex - ew / 2, ey);
      eye.quadraticCurveTo(ex, ey - eh * 0.58, ex + ew / 2, ey);
      eye.quadraticCurveTo(ex, ey + eh * 0.44, ex - ew / 2, ey);
      eye.closePath();
      ctx.fillStyle = "rgba(255,250,242,0.96)";
      ctx.fill(eye);

      // 虹膜
      ctx.save();
      ctx.clip(eye);
      const iris = ctx.createLinearGradient(0, ey - eh * 0.5, 0, ey + eh * 0.45);
      iris.addColorStop(0, "#3b2419");
      iris.addColorStop(0.55, "#8a5336");
      iris.addColorStop(1, "#d9a06a");
      ctx.fillStyle = iris;
      ctx.beginPath();
      ctx.ellipse(ex, ey - 2, ew * 0.28, eh * 0.44, 0, 0, Math.PI * 2);
      ctx.fill();
      // 虹膜纹理
      for (let k = 0; k < 10; k++) {
        const a = (k / 10) * Math.PI * 2;
        ctx.strokeStyle = rgba("#f0c08a", 0.16);
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(ex + Math.cos(a) * ew * 0.1, ey - 2 + Math.sin(a) * eh * 0.16);
        ctx.lineTo(ex + Math.cos(a) * ew * 0.24, ey - 2 + Math.sin(a) * eh * 0.42);
        ctx.stroke();
      }
      // 瞳孔
      ctx.fillStyle = "rgba(22,14,10,0.92)";
      ctx.beginPath();
      ctx.ellipse(ex, ey - 2, ew * 0.11, eh * 0.24, 0, 0, Math.PI * 2);
      ctx.fill();
      // 高光
      ctx.fillStyle = "rgba(255,255,255,0.92)";
      ctx.beginPath();
      ctx.arc(ex - ew * 0.12, ey - eh * 0.18, ew * 0.09, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "rgba(255,255,255,0.65)";
      ctx.beginPath();
      ctx.arc(ex + ew * 0.12, ey + eh * 0.12, ew * 0.045, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      // 上睫毛
      const lash = new Path2D();
      lash.moveTo(ex - ew / 2, ey);
      lash.quadraticCurveTo(ex, ey - eh * 0.68, ex + ew / 2, ey);
      handStroke(lash, "#2a1a14", 4.2, 0.92, rnd, 1);
      // 外眼角
      const outer = new Path2D();
      outer.moveTo(ex + side * ew / 2, ey);
      outer.lineTo(ex + side * (ew / 2 + 10), ey - 8);
      handStroke(outer, "#2a1a14", 3.2, 0.85, rnd, 1);
      // 下睫毛
      const low = new Path2D();
      low.moveTo(ex - ew * 0.34, ey + eh * 0.16);
      low.quadraticCurveTo(ex, ey + eh * 0.36, ex + ew * 0.34, ey + eh * 0.12);
      handStroke(low, ink, 1.3, 0.35, rnd, 1);
      // 双眼皮
      const crease = new Path2D();
      crease.moveTo(ex - ew * 0.4, ey - eh * 0.35);
      crease.quadraticCurveTo(ex, ey - eh * 0.62, ex + ew * 0.42, ey - eh * 0.32);
      handStroke(crease, ink, 1.1, 0.3, rnd, 1);
      // 眉毛
      const brow = new Path2D();
      brow.moveTo(ex - ew * 0.44, ey - eh * 0.86);
      brow.quadraticCurveTo(ex, ey - eh * 1.02, ex + ew * 0.44, ey - eh * 0.8);
      handStroke(brow, ink, 2.2, 0.5, rnd, 1);
    }

    /* 鼻子 */
    const noseY = ey + headRy * 0.2;
    const nose = new Path2D();
    nose.moveTo(cx - 1, noseY);
    nose.quadraticCurveTo(cx + 5, noseY + 8, cx - 3, noseY + 12);
    handStroke(nose, ink, 1.6, 0.5, rnd, 1);
    ctx.fillStyle = rgba(skinShade, 0.2);
    ctx.beginPath();
    ctx.ellipse(cx + 2, noseY + 10, 10, 4, 0, 0, Math.PI * 2);
    ctx.fill();

    /* 嘴 */
    const mouthY = ey + headRy * 0.42;
    const mouth = new Path2D();
    mouth.moveTo(cx - headR * 0.14, mouthY);
    mouth.quadraticCurveTo(cx, mouthY + headRy * 0.08, cx + headR * 0.14, mouthY);
    mouth.quadraticCurveTo(cx, mouthY + headRy * 0.035, cx - headR * 0.14, mouthY);
    mouth.closePath();
    ctx.fillStyle = rgba(accent, 0.2);
    ctx.fill(mouth);
    handStroke(mouth, "#7a3e34", 2.2, 0.75, rnd, 1);

    /* 腮红 */
    for (const side of [-1, 1]) {
      const bx = cx + side * headR * 0.55;
      const by = ey + headRy * 0.22;
      const rg = ctx.createRadialGradient(bx, by, 0, bx, by, 40);
      rg.addColorStop(0, rgba(accent, 0.22));
      rg.addColorStop(1, rgba(accent, 0));
      ctx.fillStyle = rg;
      ctx.beginPath();
      ctx.ellipse(bx, by, 42, 24, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    /* 刘海：两片侧分 + 细发丝 */
    const partX = cx + headR * 0.12;
    const partY = headY - headRy * 1.0;
    const leftBang = new Path2D();
    leftBang.moveTo(partX, partY);
    leftBang.bezierCurveTo(cx - headR * 0.05, headY - headRy * 0.82, cx - headR * 0.6, headY - headRy * 0.68, cx - headR * 0.98, headY - headRy * 0.05);
    leftBang.quadraticCurveTo(cx - headR * 0.7, headY - headRy * 0.12, cx - headR * 0.45, headY - headRy * 0.4);
    leftBang.bezierCurveTo(cx - headR * 0.25, headY - headRy * 0.6, cx - headR * 0.05, headY - headRy * 0.8, partX, partY);
    leftBang.closePath();

    const rightBang = new Path2D();
    rightBang.moveTo(partX, partY);
    rightBang.bezierCurveTo(cx + headR * 0.35, headY - headRy * 0.8, cx + headR * 0.75, headY - headRy * 0.55, cx + headR * 0.92, headY - headRy * 0.08);
    rightBang.quadraticCurveTo(cx + headR * 0.62, headY - headRy * 0.16, cx + headR * 0.42, headY - headRy * 0.4);
    rightBang.bezierCurveTo(cx + headR * 0.3, headY - headRy * 0.62, cx + headR * 0.18, headY - headRy * 0.82, partX, partY);
    rightBang.closePath();

    for (const bang of [leftBang, rightBang]) {
      ctx.fillStyle = hair;
      ctx.fill(bang);
      handStroke(bang, ink, 2.2, 0.75, rnd, 2);
      // 发丝
      ctx.save();
      ctx.clip(bang);
      for (let k = 0; k < 9; k++) {
        const sx = partX + (rnd() - 0.5) * headR * 0.3;
        const sy = partY + 8;
        const ex = sx + (rnd() - 0.5) * headR * 0.8;
        const eyy = headY - headRy * 0.15 + rnd() * headRy * 0.2;
        ctx.strokeStyle = rgba([hairLight, accent, "#3d6fa5"][k % 3], 0.16 + rnd() * 0.14);
        ctx.lineWidth = 1.4 + rnd() * 2;
        ctx.beginPath();
        ctx.moveTo(sx, sy);
        ctx.quadraticCurveTo((sx + ex) / 2, (sy + eyy) / 2 - 18, ex, eyy);
        ctx.stroke();
      }
      ctx.restore();
    }
    // 发缝
    const part = new Path2D();
    part.moveTo(partX, partY);
    part.lineTo(partX - 2, partY + headRy * 0.25);
    handStroke(part, ink, 1.2, 0.3, rnd, 1);

    // 刘海阴影
    ctx.save();
    ctx.fillStyle = rgba(ink, 0.08);
    ctx.beginPath();
    ctx.ellipse(cx, headY - headRy * 0.05, headR * 0.9, 26, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    /* 发夹 */
    const clipX = cx + headR * 0.82;
    const clipY = headY - headRy * 0.45;
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2;
      const petal = sketchEllipse(clipX + Math.cos(a) * 13, clipY + Math.sin(a) * 13, 8, 10, rnd, 0.12);
      ctx.fillStyle = rgba(accent, 0.35);
      ctx.fill(petal);
      handStroke(petal, accent, 1.2, 0.55, rnd, 1);
    }
    ctx.fillStyle = rgba(second, 0.9);
    ctx.beginPath();
    ctx.arc(clipX, clipY, 6, 0, Math.PI * 2);
    ctx.fill();

    /* 标题 */
    if (/生日/.test(prompt)) {
      const hatX = cx + headR * 0.55;
      const hatY = headY - headRy * 1.02;
      const hat = new Path2D();
      hat.moveTo(hatX - 40, hatY + 38);
      hat.lineTo(hatX, hatY - 72);
      hat.lineTo(hatX + 40, hatY + 38);
      hat.closePath();
      ctx.fillStyle = rgba(second, 0.5);
      ctx.fill(hat);
      handStroke(hat, ink, 2, 0.65, rnd, 1);
      for (let i = 0; i < 3; i++) {
        ctx.strokeStyle = rgba(accent, 0.4);
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(hatX - 26 + i * 12, hatY + 18 - i * 8);
        ctx.lineTo(hatX + 26 - i * 12, hatY + 18 - i * 8);
        ctx.stroke();
      }
      ctx.fillStyle = rgba(accent, 0.8);
      ctx.beginPath();
      ctx.arc(hatX, hatY - 78, 9, 0, Math.PI * 2);
      ctx.fill();
    }
    const title = /生日/.test(prompt) ? "Happy Birthday!" : rnd() > 0.5 ? "Hi!" : "Go!!";
    ctx.save();
    ctx.translate(W * 0.09, H * 0.12);
    ctx.rotate(-0.06);
    const tsize = title.length > 6 ? H * 0.055 : H * 0.08;
    ctx.font = `700 ${Math.round(tsize)}px "Segoe Print","Comic Sans MS","KaiTi",cursive`;
    const cols = [ink, accent, "#3d6fa5", third, second];
    let tx = 0;
    for (let i = 0; i < title.length; i++) {
      const ch = title[i];
      ctx.fillStyle = rgba(cols[i % cols.length], 0.85);
      ctx.fillText(ch, tx, (rnd() - 0.5) * 3);
      tx += ctx.measureText(ch).width + 2;
    }
    ctx.restore();

    /* 气泡 */
    const phrase = /生日/.test(prompt)
      ? ["生日快乐！", "新的一岁"]
      : /加油/.test(prompt)
      ? ["加油呀！", "你可以的"]
      : rnd() > 0.5
      ? ["今天也要", "开心呀"]
      : ["慢慢来", "也很好"];
    const bx = W * 0.73;
    const by = H * 0.19;
    const brx = W * 0.14;
    const bry = H * 0.065;
    const bub = sketchEllipse(bx, by, brx, bry, rnd, 0.025);
    ctx.fillStyle = rgba(paper, 0.96);
    ctx.fill(bub);
    handStroke(bub, ink, 2, 0.7, rnd, 2);
    const tail = new Path2D();
    tail.moveTo(bx - brx * 0.5, by + bry * 0.6);
    tail.quadraticCurveTo(cx + headR * 0.9, headY - headRy * 0.4, cx + headR * 0.8, headY - headRy * 0.08);
    handStroke(tail, ink, 1.6, 0.55, rnd, 1);
    ctx.fillStyle = rgba(ink, 0.82);
    ctx.font = `${Math.round(H * 0.03)}px "KaiTi","STKaiti","SimSun",serif`;
    ctx.textAlign = "center";
    ctx.fillText(phrase[0], bx, by - 2);
    ctx.fillText(phrase[1], bx, by + H * 0.038);

    /* 涂鸦 */
    const starCols = [accent, second, third, ink];
    for (let i = 0; i < 7; i++) {
      const x = W * (0.08 + rnd() * 0.84);
      const y = H * (0.16 + rnd() * 0.68);
      if (Math.abs(x - cx) < headR * 1.1 && Math.abs(y - headY) < headRy * 1.3) continue;
      const r = W * (0.01 + rnd() * 0.016);
      const st = sketchPoly(starPoints(x, y, r, r * 0.45, rnd), rnd, 2);
      handStroke(st, starCols[i % starCols.length], 1.4, 0.45, rnd, 1);
    }
    for (let i = 0; i < 3; i++) {
      const x = W * (i < 2 ? 0.12 + rnd() * 0.1 : 0.8 + rnd() * 0.08);
      const y = H * (0.5 + rnd() * 0.2);
      const hp = heartPath(x, y, W * (0.014 + rnd() * 0.008), rnd);
      ctx.fillStyle = rgba(accent, 0.15);
      ctx.fill(hp);
      handStroke(hp, accent, 1.3, 0.5, rnd, 1);
    }

    /* 左下角的猫 */
    const catX = W * 0.15;
    const catY = H * 0.85;
    const cs = W * 0.045;
    const catBody = sketchEllipse(catX + cs * 0.15, catY + cs * 0.75, cs * 0.85, cs * 0.45, rnd, 0.06);
    ctx.fillStyle = rgba(second, 0.35);
    ctx.fill(catBody);
    handStroke(catBody, ink, 1.6, 0.55, rnd, 1);
    const catHead = sketchEllipse(catX, catY, cs, cs * 0.85, rnd, 0.06);
    ctx.fillStyle = rgba(second, 0.45);
    ctx.fill(catHead);
    handStroke(catHead, ink, 1.7, 0.6, rnd, 1);
    for (const side of [-1, 1]) {
      const ear = sketchPoly(
        [
          [catX + side * cs * 0.55, catY - cs * 0.5],
          [catX + side * cs * 0.95, catY - cs * 1.1],
          [catX + side * cs * 0.2, catY - cs * 0.8],
        ],
        rnd,
        2
      );
      ctx.fillStyle = rgba(second, 0.45);
      ctx.fill(ear);
      handStroke(ear, ink, 1.4, 0.55, rnd, 1);
      ctx.fillStyle = rgba(ink, 0.8);
      ctx.beginPath();
      ctx.arc(catX + side * cs * 0.3, catY - cs * 0.05, 2.2, 0, Math.PI * 2);
      ctx.fill();
    }
    const catNose = sketchPoly(
      [
        [catX - 3, catY + cs * 0.18],
        [catX + 3, catY + cs * 0.18],
        [catX, catY + cs * 0.28],
      ],
      rnd,
      1
    );
    ctx.fillStyle = rgba(accent, 0.7);
    ctx.fill(catNose);

    /* 彩铅颗粒 */
    for (let i = 0; i < 450; i++) {
      const x = rnd() * W;
      const y = rnd() * H;
      const len = 5 + rnd() * 16;
      const a = -0.8 + (rnd() - 0.5) * 0.5;
      ctx.strokeStyle = rgba([hairLight, accent, second, third][i % 4], 0.012 + rnd() * 0.02);
      ctx.lineWidth = 0.8 + rnd();
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + Math.cos(a) * len, y + Math.sin(a) * len);
      ctx.stroke();
    }

    /* 日期 */
    ctx.fillStyle = rgba(ink, 0.4);
    ctx.font = `${Math.round(H * 0.021)}px "Segoe Print","KaiTi",cursive`;
    ctx.textAlign = "right";
    ctx.fillText("sketch · 2026", W * 0.93, H * 0.96);
  }

  function paintUkiyoe(P) {
    const { W, H, pal, rnd } = P;
    ctx.fillStyle = pal[4];
    ctx.fillRect(0, 0, W, H);
    const horizon = H * 0.56;

    // 天空色带
    const sky = ctx.createLinearGradient(0, 0, 0, horizon);
    sky.addColorStop(0, mixc(pal[4], pal[1], 0.12));
    sky.addColorStop(1, mixc(pal[4], pal[2], 0.18));
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, W, horizon);

    // 红日
    ctx.fillStyle = rgba(pal[2], 0.9);
    ctx.beginPath();
    ctx.arc(W * 0.72, H * 0.24, Math.min(W, H) * 0.075, 0, Math.PI * 2);
    ctx.fill();

    // 富士山
    const fx = W * 0.38;
    const fw = W * 0.34;
    const fh = H * 0.3;
    ctx.beginPath();
    ctx.moveTo(fx - fw, horizon);
    ctx.quadraticCurveTo(fx - fw * 0.28, horizon - fh * 0.72, fx, horizon - fh);
    ctx.quadraticCurveTo(fx + fw * 0.28, horizon - fh * 0.72, fx + fw, horizon);
    ctx.closePath();
    ctx.fillStyle = mixc(pal[1], pal[2], 0.18);
    ctx.fill();
    ctx.strokeStyle = rgba(pal[0], 0.55);
    ctx.lineWidth = 2;
    ctx.stroke();

    // 雪顶
    ctx.beginPath();
    ctx.moveTo(fx - fw * 0.3, horizon - fh * 0.62);
    ctx.quadraticCurveTo(fx - fw * 0.12, horizon - fh * 0.8, fx, horizon - fh);
    ctx.quadraticCurveTo(fx + fw * 0.12, horizon - fh * 0.8, fx + fw * 0.3, horizon - fh * 0.62);
    ctx.lineTo(fx + fw * 0.22, horizon - fh * 0.56);
    ctx.quadraticCurveTo(fx, horizon - fh * 0.68, fx - fw * 0.22, horizon - fh * 0.56);
    ctx.closePath();
    ctx.fillStyle = pal[4];
    ctx.fill();
    ctx.strokeStyle = rgba(pal[0], 0.35);
    ctx.stroke();

    // 海
    ctx.fillStyle = mixc(pal[1], pal[0], 0.08);
    ctx.fillRect(0, horizon, W, H - horizon);
    ctx.strokeStyle = rgba(pal[0], 0.55);
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(0, horizon);
    ctx.lineTo(W, horizon);
    ctx.stroke();

    // 青海波
    ctx.save();
    const rows = 9;
    for (let r = 0; r < rows; r++) {
      const y = horizon + (H - horizon) * (r / rows) * 0.98;
      const rad = (H - horizon) * 0.03 + r * 1.2;
      const step = rad * 1.75;
      for (let x = -step; x < W + step; x += step) {
        const offset = r % 2 ? step / 2 : 0;
        ctx.strokeStyle = rgba(pal[4], 0.2);
        ctx.lineWidth = 1.1;
        ctx.beginPath();
        ctx.arc(x + offset, y, rad, Math.PI, Math.PI * 2);
        ctx.stroke();
        ctx.strokeStyle = rgba(pal[0], 0.14);
        ctx.beginPath();
        ctx.arc(x + offset, y, rad * 0.72, Math.PI, Math.PI * 2);
        ctx.stroke();
      }
    }
    ctx.restore();

    // 大浪
    const wave = ctx.createLinearGradient(0, H * 0.6, 0, H);
    wave.addColorStop(0, mixc(pal[1], pal[4], 0.15));
    wave.addColorStop(1, pal[1]);
    ctx.beginPath();
    ctx.moveTo(-W * 0.02, H);
    ctx.lineTo(-W * 0.02, H * 0.74);
    ctx.bezierCurveTo(W * 0.12, H * 0.6, W * 0.24, H * 0.55, W * 0.33, H * 0.66);
    ctx.bezierCurveTo(W * 0.24, H * 0.72, W * 0.16, H * 0.84, W * 0.17, H);
    ctx.closePath();
    ctx.fillStyle = wave;
    ctx.fill();
    ctx.strokeStyle = rgba(pal[0], 0.5);
    ctx.lineWidth = 2;
    ctx.stroke();

    // 浪花
    for (let i = 0; i < 70; i++) {
      const t = rnd();
      const x = W * (0.03 + t * 0.26);
      const y = H * (0.6 + t * 0.1) + (rnd() - 0.5) * H * 0.05;
      ctx.fillStyle = rgba(pal[4], 0.55 + rnd() * 0.4);
      ctx.beginPath();
      ctx.arc(x, y, (1.5 + rnd() * 5) * (0.6 + t), 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function paintAbstract(P) {
    const { W, H, pal, rnd } = P;
    ctx.fillStyle = pal[0];
    ctx.fillRect(0, 0, W, H);

    const blocks = 5;
    let y = H * 0.05;
    for (let i = 0; i < blocks; i++) {
      const h = H * (0.12 + rnd() * 0.16);
      const inset = W * (0.04 + rnd() * 0.1);
      const c = [pal[1], pal[2], pal[3], pal[4], pal[5]][i % 5];
      ctx.save();
      try {
        ctx.filter = `blur(${Math.round(H * 0.007)}px)`;
      } catch (e) {
        /* ignore */
      }
      ctx.fillStyle = rgba(c, 0.72);
      ctx.fillRect(W * 0.06 + inset * 0.4, y, W * 0.88 - inset * 0.8, h);
      ctx.restore();

      // 边缘的细光带
      ctx.fillStyle = rgba(mixc(c, "#ffffff", 0.4), 0.18);
      ctx.fillRect(W * 0.1, y + h - 1, W * 0.8, 1.5);
      y += h + H * (0.02 + rnd() * 0.03);
    }

    // 一层柔光
    const g = ctx.createRadialGradient(W * 0.4, H * 0.3, 0, W * 0.4, H * 0.3, W * 0.8);
    g.addColorStop(0, rgba(pal[4], 0.12));
    g.addColorStop(1, rgba(pal[4], 0));
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);
  }

  function brushwork(P) {
    const { W, H, pal, rnd, style, paper, horizon } = P;
    if (style === "abstract" || style === "dune" || style === "ukiyoe") return;

    const density = state.stroke / 100;
    let n = Math.round(420 + density * 1900 + P.detail * 150);
    if (paper) n = Math.round(300 + density * 900);

    ctx.save();
    for (let i = 0; i < n; i++) {
      const x = rnd() * W;
      const y = rnd() * H;
      const above = y < horizon;
      let c;
      if (paper) {
        c = rnd() > 0.15 ? pal[0] : pal[1];
      } else if (above) {
        c = pick([pal[4], pal[3], pal[2], pal[4]], rnd);
      } else {
        c = pick([pal[1], pal[2], pal[0], pal[5]], rnd);
      }
      const a = (paper ? 0.025 : 0.018) + rnd() * (paper ? 0.035 : 0.05);
      ctx.globalAlpha = a;
      ctx.strokeStyle = c;
      ctx.fillStyle = c;

      if (style === "impression") {
        const r = 1.8 + rnd() * (state.detail > 3 ? 6 : 4);
        ctx.beginPath();
        ctx.ellipse(x, y, r, r * (0.6 + rnd() * 0.6), rnd() * Math.PI, 0, Math.PI * 2);
        ctx.fill();
      } else if (style === "oil") {
        ctx.lineWidth = 2 + rnd() * 4;
        ctx.lineCap = "round";
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(x + (rnd() - 0.5) * 22, y + (rnd() - 0.5) * 10);
        ctx.stroke();
      } else if (paper) {
        const len = 18 + rnd() * 70;
        ctx.lineWidth = 0.7 + rnd() * 1.8;
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.quadraticCurveTo(x + len / 2, y - 2, x + len, y);
        ctx.stroke();
      } else {
        const len = 4 + rnd() * 16;
        const ang = (rnd() - 0.5) * 0.5 + (above ? -0.12 : 0.1);
        ctx.lineWidth = 0.6 + rnd() * 1.6;
        ctx.lineCap = "round";
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(x + Math.cos(ang) * len, y + Math.sin(ang) * len);
        ctx.stroke();
      }
    }
    ctx.restore();
    ctx.globalAlpha = 1;
  }

  function finish(P) {
    const { W, H, pal, rnd, style, paper } = P;

    if (style === "cyber") {
      ctx.save();
      ctx.fillStyle = "rgba(0,0,0,0.16)";
      for (let y = 0; y < H; y += 4) ctx.fillRect(0, y, W, 1);
      ctx.restore();
    }

    // 颗粒
    try {
      const img = ctx.getImageData(0, 0, W, H);
      const d = img.data;
      const amt = paper ? 7 : 5;
      for (let i = 0; i < d.length; i += 4) {
        const n = (rnd() - 0.5) * amt * 2;
        d[i] = clamp(d[i] + n, 0, 255);
        d[i + 1] = clamp(d[i + 1] + n, 0, 255);
        d[i + 2] = clamp(d[i + 2] + n, 0, 255);
      }
      ctx.putImageData(img, 0, 0);
    } catch (e) {
      /* 在线图跨域时忽略 */
    }

    // 暗角 / 旧纸边
    const v = ctx.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.25, W / 2, H / 2, Math.max(W, H) * 0.78);
    v.addColorStop(0, "rgba(0,0,0,0)");
    v.addColorStop(1, paper ? "rgba(60,40,25,0.18)" : "rgba(0,0,0,0.42)");
    ctx.fillStyle = v;
    ctx.fillRect(0, 0, W, H);

    // 纸纤维
    if (paper) {
      ctx.save();
      for (let i = 0; i < 120; i++) {
        const x = rnd() * W;
        const y = rnd() * H;
        ctx.strokeStyle = rgba(pal[2], 0.03 + rnd() * 0.04);
        ctx.lineWidth = 0.5;
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(x + (rnd() - 0.5) * 30, y + (rnd() - 0.5) * 3);
        ctx.stroke();
      }
      ctx.restore();
    }
  }

  function seal(P) {
    const { W, H, paper } = P;
    const s = Math.min(W, H) * 0.034;
    const x = W - s - W * 0.032;
    const y = H - s - H * 0.028;
    const c = paper ? "#a53a2c" : "#c9a87c";
    ctx.save();
    ctx.globalAlpha = 0.6;
    ctx.strokeStyle = c;
    ctx.lineWidth = 1;
    ctx.strokeRect(x, y, s, s);
    ctx.fillStyle = c;
    ctx.font = `${Math.round(s * 0.62)}px "Songti SC", "SimSun", serif`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText("姚", x + s / 2, y + s * 0.54);
    ctx.restore();
  }

  function drawLocal() {
    const [W, H] = sizeFor(state.ratio);
    cv.width = W;
    cv.height = H;
    ctx.setTransform(1, 0, 0, 1, 0, 0);

    const style = STYLES[state.style];
    const prompt = state.prompt;
    const scene = inferScene(prompt, state.style);
    const seed = state.seed;
    const rnd = mulberry32(hashStr(prompt + "|" + state.style + "|" + seed + "|" + state.ratio));

    const P = {
      W,
      H,
      pal: buildPalette(),
      rnd,
      style: state.style,
      paper: !!style.paper,
      prompt,
      scene,
      detail: state.detail,
      horizon: H * 0.6,
      sun: null,
    };

    if (scene === "abstract") {
      paintAbstract(P);
    } else if (state.style === "sketch" || state.style === "pen") {
      paintSketch(P);
    } else if (state.style === "xrh") {
      paintBrush(P);
    } else if (state.style === "ukiyoe") {
      paintUkiyoe(P);
    } else {
      const horizonMap = {
        city: 0.68,
        person: 0.74,
        dune: 0.58,
        water: 0.56,
        flower: 0.63,
        forest: 0.68,
        mountain: 0.6,
      };
      P.horizon = H * (horizonMap[scene] || 0.6);

      if (P.paper) paintPaper(P);
      else paintSky(P, P.horizon);

      // 夜色 / 星空
      if (
        !P.paper &&
        /夜|星|月|银河|极光|深夜/.test(prompt) &&
        !/日出|日落|黄昏|清晨|晨光|正午/.test(prompt) &&
        !/雨/.test(prompt)
      ) {
        drawStars(P, P.horizon);
      }

      P.sun = drawSun(P, P.horizon);
      if (!P.paper) drawClouds(P, P.horizon);

      if (scene === "person") {
        drawFigure(P, P.horizon);
      } else if (scene === "city") {
        drawCity(P, P.horizon);
      } else if (scene === "dune") {
        drawDunes(P, P.horizon);
      } else if (scene === "town") {
        drawMountains(P, P.horizon);
        drawWater(P, P.horizon, scene);
        drawTown(P, P.horizon);
      } else if (scene === "flower") {
        drawHills(P, P.horizon);
        drawFlowers(P, P.horizon);
        if (/樱|桃|花树|树下|花瓣/.test(prompt)) drawBlossomTree(P, P.horizon);
      } else if (scene === "forest") {
        drawMountains(P, P.horizon);
        drawForest(P, P.horizon);
      } else if (scene === "water") {
        drawMountains(P, P.horizon);
        drawWater(P, P.horizon, scene);
        // 近处礁石
        for (let i = 0; i < 5; i++) {
          const x = i < 2 ? W * (i * 0.06 + 0.02) : W * (0.92 + rnd() * 0.06);
          const y = H * (0.86 + rnd() * 0.1);
          ctx.fillStyle = rgba(mixc(P.pal[0], "#000000", 0.3), 0.9);
          ctx.beginPath();
          ctx.ellipse(x, y, W * (0.04 + rnd() * 0.07), H * (0.02 + rnd() * 0.04), rnd(), 0, Math.PI * 2);
          ctx.fill();
        }
      } else {
        drawMountains(P, P.horizon);
        drawWater(P, P.horizon, scene);
        if (scene === "mountain" && rnd() > 0.45) {
          for (let i = 0; i < 3; i++) {
            drawPine(P, W * (0.06 + rnd() * 0.88), H * (0.9 + rnd() * 0.1), H * (0.12 + rnd() * 0.14), P.pal[0], 0.75);
          }
        }
      }
    }

    if (state.style !== "sketch" && state.style !== "pen" && state.style !== "xrh") brushwork(P);
    finish(P);
    seal(P);
  }

  /* ---------- 4. 参考图取色 ---------- */
  function extractPalette(img, k = 5) {
    const c = document.createElement("canvas");
    const size = 120;
    c.width = size;
    c.height = size;
    const x = c.getContext("2d", { willReadFrequently: true });
    const scale = Math.max(size / img.width, size / img.height);
    const dw = img.width * scale;
    const dh = img.height * scale;
    x.drawImage(img, (size - dw) / 2, (size - dh) / 2, dw, dh);
    const data = x.getImageData(0, 0, size, size).data;

    const pts = [];
    for (let i = 0; i < data.length; i += 12) {
      const a = data[i + 3];
      if (a < 160) continue;
      const r = data[i];
      const g = data[i + 1];
      const b = data[i + 2];
      // 去掉过曝与死黑，保留有颜色的部分
      const mx = Math.max(r, g, b);
      const mn = Math.min(r, g, b);
      if (mx > 250 && mn > 245) continue;
      if (mx < 12) continue;
      pts.push([r, g, b]);
    }
    if (pts.length < k) return ["#1b1b1f", "#4a4a52", "#8a8a93", "#c9c2b5", "#f0e9dd"];

    let centers = [];
    for (let i = 0; i < k; i++) {
      centers.push(pts[Math.floor((i + 0.5) * pts.length / k) % pts.length].slice());
    }

    for (let it = 0; it < 9; it++) {
      const sums = Array.from({ length: k }, () => [0, 0, 0, 0]);
      for (const p of pts) {
        let bi = 0;
        let bd = Infinity;
        for (let i = 0; i < k; i++) {
          const c0 = centers[i];
          const d = (p[0] - c0[0]) ** 2 + (p[1] - c0[1]) ** 2 + (p[2] - c0[2]) ** 2;
          if (d < bd) {
            bd = d;
            bi = i;
          }
        }
        sums[bi][0] += p[0];
        sums[bi][1] += p[1];
        sums[bi][2] += p[2];
        sums[bi][3]++;
      }
      for (let i = 0; i < k; i++) {
        if (sums[i][3]) {
          centers[i] = [
            sums[i][0] / sums[i][3],
            sums[i][1] / sums[i][3],
            sums[i][2] / sums[i][3],
          ];
        }
      }
    }

    const hexes = centers.map(rgb2hex);
    const uniq = [];
    for (const h of hexes) {
      if (!uniq.some((u) => {
        const A = hex2rgb(u);
        const B = hex2rgb(h);
        return Math.hypot(A[0] - B[0], A[1] - B[1], A[2] - B[2]) < 18;
      })) uniq.push(h);
    }
    while (uniq.length < k) uniq.push(uniq[uniq.length - 1] || "#888888");
    return uniq.sort((a, b) => lum(a) - lum(b));
  }

  function paletteFromRef(ref) {
    const sorted = ref.slice().sort((a, b) => lum(a) - lum(b));
    const n = sorted.length;
    const pickAt = (t) => sorted[clamp(Math.round(t * (n - 1)), 0, n - 1)];
    const dark = mixc(pickAt(0), "#000000", 0.3);
    const light = mixc(pickAt(1), "#ffffff", 0.18);
    return [
      dark,
      mixc(pickAt(0.15), "#000000", 0.08),
      pickAt(0.45),
      mixc(pickAt(0.72), light, 0.15),
      mixc(pickAt(0.9), "#ffffff", 0.22),
      mixc(pickAt(0.55), light, 0.35),
    ];
  }

  /* ---------- 5. 在线模型 ---------- */
  async function drawOnline(W, H) {
    const style = STYLES[state.style];
    const full = `${state.prompt}，${style.desc}，构图完整，高质量`;
    const url =
      "https://image.pollinations.ai/prompt/" +
      encodeURIComponent(full) +
      `?width=${W}&height=${H}&seed=${state.seed}&nologo=true`;

    const img = await loadImg(url, 55000);

    // Pollinations 在免费额度用尽时会返回一张米色的“Free limit reached”卡片。
    // 它仍然是 HTTP 200，所以这里做一次颜色检测，避免把提示卡当成画。
    try {
      const probe = document.createElement("canvas");
      probe.width = 96;
      probe.height = 96;
      const pctx = probe.getContext("2d", { willReadFrequently: true });
      pctx.drawImage(img, 0, 0, 96, 96);
      const d = pctx.getImageData(0, 0, 96, 96).data;
      let hit = 0;
      let total = 0;
      for (let y = 64; y < 96; y += 2) {
        for (let x = 0; x < 96; x += 2) {
          const i = (y * 96 + x) * 4;
          const r = d[i];
          const g = d[i + 1];
          const b = d[i + 2];
          if (r > 232 && g > 224 && b > 212 && r - b > 8) hit++;
          total++;
        }
      }
      if (total && hit / total > 0.6) throw new Error("limit-card");
    } catch (err) {
      if (err.message === "limit-card") throw err;
      /* 读不到像素就不拦 */
    }

    cv.width = W;
    cv.height = H;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, W, H);

    // cover
    const scale = Math.max(W / img.width, H / img.height);
    const dw = img.width * scale;
    const dh = img.height * scale;
    ctx.drawImage(img, (W - dw) / 2, (H - dh) / 2, dw, dh);

    // 轻微统一色调
    ctx.fillStyle = rgba(buildPalette()[3], 0.05);
    ctx.fillRect(0, 0, W, H);
  }

  /* ---------- 6. 界面 ---------- */
  function renderStyles() {
    stylesBox.innerHTML = Object.entries(STYLES)
      .filter(([, s]) => !s.special)
      .map(
        ([k, s]) => `
        <button type="button" class="style-btn${k === state.style ? " is-on" : ""}" data-s="${k}">
          <span class="sw" style="--a:${s.palette[2]};--b:${s.palette[3]}"></span>
          <span class="nm">${s.name}<em>${k}</em></span>
        </button>`
      )
      .join("");
  }

  function setStyle(k, rerun) {
    if (!STYLES[k]) return;
    state.style = k;
    $$(".style-btn").forEach((b) => b.classList.toggle("is-on", b.dataset.s === k));
    const xb = document.getElementById("xrhBtn");
    if (xb) xb.classList.toggle("is-on", k === "xrh");
    if (rerun && state.hasArt) run();
  }

  function setRatio(r) {
    state.ratio = r;
    $$("#ratios button").forEach((b) => b.classList.toggle("is-on", b.dataset.r === r));
    if (state.hasArt) run();
  }

  function syncSeed() {
    state.seed = parseInt(seedEl.value, 10) || 1;
    seedEl.value = String(state.seed);
  }

  function setLoading(on, text) {
    const el = $("#loading");
    el.hidden = !on;
    if (text) $("#loadingText").textContent = text;
    $("#generateBtn").disabled = on;
  }

  function updateMeta(engine, ms) {
    $("#metaSeed").textContent = "seed " + state.seed;
    $("#metaTime").textContent = (ms / 1000).toFixed(1) + " s";
    const sname = STYLES[state.style].name;
    $("#status").textContent =
      engine === "online" ? `在线模型 · ${sname}` : `本地引擎 · ${sname} · ${state.ratio}`;
  }

  function addHistory(src, meta) {
    state.history.unshift({ src, ...meta });
    if (state.history.length > 8) state.history.length = 8;
    historyBox.innerHTML = "";
    state.history.forEach((h, i) => {
      const b = document.createElement("button");
      b.type = "button";
      b.title = h.prompt;
      b.innerHTML = `<img src="${h.src}" alt="历史画作 ${i + 1}" />`;
      b.addEventListener("click", () => restore(h));
      historyBox.appendChild(b);
    });
    $("#histCount").textContent = state.history.length + " / 8";
  }

  function restore(h) {
    const img = new Image();
    img.onload = () => {
      cv.width = img.width;
      cv.height = img.height;
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, cv.width, cv.height);
      ctx.drawImage(img, 0, 0);
      state.hasArt = true;
      state.lastOnlineUrl = null;
      $("#empty").hidden = true;
      $("#download").disabled = false;
      $("#status").textContent = "历史作品 · " + STYLES[h.style].name;
      $("#metaSeed").textContent = "seed " + h.seed;
      $("#metaTime").textContent = h.time;
      $("#generateLabel").textContent = "再画一张 →";
    };
    img.src = h.src;
  }

  function drawSealForOnline() {
    // 在线图不盖印章，保留模型原图
  }

  async function run() {
    if (state.busy) return;
    state.busy = true;
    state.lastOnlineUrl = null;
    state.prompt = (promptEl.value.trim() || "雪山日出，云海翻涌，山脚下有一片安静的湖").slice(0, 120);
    promptEl.value = state.prompt;
    syncSeed();
    state.stroke = +$("#stroke").value;
    state.sat = +$("#sat").value;
    state.detail = +$("#detail").value;

    const t0 = performance.now();
    const [W, H] = sizeFor(state.ratio);
    setLoading(true, state.engine === "online" ? "正在请求在线模型…" : "正在起稿…");

    try {
      if (state.engine === "online") {
        // 先让加载层出现，避免主线程卡住
        await new Promise((r) => setTimeout(r, 120));
        try {
          await drawOnline(W, H);
        } catch (err) {
          toast(
            err && err.message === "limit-card"
              ? "在线模型免费额度用完了，已用本地引擎补画一张。"
              : "在线模型暂时不可用，已用本地引擎补画一张。",
            4200
          );
          await new Promise((r) => setTimeout(r, 150));
          drawLocal();
          state.engine = "local";
          $$('input[name="engine"]').forEach((e) => (e.checked = e.value === "local"));
        }
      } else {
        await new Promise((r) => setTimeout(r, 160));
        drawLocal();
      }

      const ms = performance.now() - t0;
      state.hasArt = true;
      $("#empty").hidden = true;
      $("#download").disabled = false;
      $("#generateLabel").textContent = "再画一张 →";
      updateMeta(state.engine, ms);

      try {
        const thumb = cv.toDataURL("image/jpeg", 0.62);
        addHistory(thumb, {
          prompt: state.prompt,
          style: state.style,
          seed: state.seed,
          time: (ms / 1000).toFixed(1) + " s",
        });
      } catch (e) {
        /* 跨域图无法导出时跳过历史 */
      }

      if (window.innerWidth <= 1040) {
        $("#canvasShell").scrollIntoView({ behavior: "smooth", block: "center" });
      }
    } catch (e) {
      toast("生成失败：" + (e.message || "未知错误"));
    } finally {
      state.busy = false;
      setLoading(false);
    }
  }

  /* 绑定 */
  renderStyles();

  stylesBox.addEventListener("click", (e) => {
    const b = e.target.closest(".style-btn");
    if (b) setStyle(b.dataset.s, true);
  });

  $$("#ratios button").forEach((b) => b.addEventListener("click", () => setRatio(b.dataset.r)));

  $$(".chips button").forEach((b) =>
    b.addEventListener("click", () => {
      promptEl.value = b.dataset.p;
      updateCount();
      if (state.hasArt) run();
    })
  );

  /* ---------- 真模型：SiliconFlow ---------- */
  const SF_URL = "https://api.siliconflow.cn/v1/images/generations";
  const SF_KEY_STORE = "sf_img_key";
  const aiPanel = $("#aiPanel");
  const aiStatus = $("#aiStatus");
  const sfKey = $("#sfKey");
  const sfModel = $("#sfModel");
  const sfRef = $("#sfRef");
  const aiGenerate = $("#aiGenerate");
  const aiClear = $("#aiClear");

  function setAiStatus(text) {
    if (aiStatus) aiStatus.textContent = text;
  }
  function storedKey() {
    try {
      return localStorage.getItem(SF_KEY_STORE) || "";
    } catch (e) {
      return "";
    }
  }
  function currentKey() {
    return (sfKey && sfKey.value.trim()) || storedKey();
  }
  function rememberKey(k) {
    try {
      localStorage.setItem(SF_KEY_STORE, k);
    } catch (e) {
      /* ignore */
    }
  }
  function forgetKey() {
    try {
      localStorage.removeItem(SF_KEY_STORE);
    } catch (e) {
      /* ignore */
    }
  }

  function openAiPanel() {
    if (!aiPanel) return;
    aiPanel.hidden = false;
    if (xrhBtn) xrhBtn.setAttribute("aria-expanded", "true");
    const k = storedKey();
    if (k) setAiStatus("已保存 Key（尾号 " + k.slice(-4) + "）；可直接生成，或换模型 / 参考图。");
    setTimeout(() => {
      try {
        sfKey.focus();
      } catch (e) {
        /* ignore */
      }
    }, 50);
  }
  function closeAiPanel() {
    if (!aiPanel) return;
    aiPanel.hidden = true;
    if (xrhBtn) xrhBtn.setAttribute("aria-expanded", "false");
  }

  function apiSize() {
    if (state.ratio === "1:1") return "1024x1024";
    if (state.ratio === "16:9") return "1280x720";
    return "960x1280";
  }
  function modelLabel(m) {
    return m.indexOf("Qwen") >= 0 ? "Qwen Edit" : "Kolors";
  }

  function imageFileToDataURL(file) {
    return new Promise((resolve, reject) => {
      const url = URL.createObjectURL(file);
      const img = new Image();
      img.onload = () => {
        try {
          const max = 1024;
          const sc = Math.min(1, max / Math.max(img.width, img.height));
          const c = document.createElement("canvas");
          c.width = Math.max(1, Math.round(img.width * sc));
          c.height = Math.max(1, Math.round(img.height * sc));
          c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
          URL.revokeObjectURL(url);
          resolve(c.toDataURL("image/jpeg", 0.88));
        } catch (e) {
          URL.revokeObjectURL(url);
          reject(e);
        }
      };
      img.onerror = () => {
        URL.revokeObjectURL(url);
        reject(new Error("参考图读取失败"));
      };
      img.src = url;
    });
  }

  async function apiError(res) {
    let text = "";
    try {
      text = await res.text();
    } catch (e) {
      /* ignore */
    }
    let msg = text;
    try {
      const j = JSON.parse(text);
      msg = j.message || (j.error && j.error.message) || j.msg || text;
    } catch (e) {
      /* ignore */
    }
    const map = {
      401: "API Key 无效或已过期",
      402: "额度不足",
      429: "额度或频率限制，稍后再试",
      503: "模型排队 / 服务暂不可用",
    };
    return (map[res.status] || "HTTP " + res.status) + (msg ? " · " + String(msg).slice(0, 140) : "");
  }

  async function generateAnime() {
    if (state.busy) return;
    const key = currentKey();
    if (!key) {
      openAiPanel();
      setAiStatus("先填 SiliconFlow API Key，再点「用真模型生成」。");
      toast("先填 API Key，再生成。", 2600);
      return;
    }
    rememberKey(key);
    const model = sfModel.value;
    const ref = sfRef.files && sfRef.files[0];
    if (model.indexOf("Qwen") >= 0 && !ref) {
      setAiStatus("Qwen Edit 需要先选一张参考手稿；或者切回 Kolors。");
      return;
    }

    state.prompt = (promptEl.value.trim() || "一个可爱的女孩，坐在窗边，温柔地微笑").slice(0, 120);
    const subject = state.prompt.replace(/[，,]\s*$/, "");
    const style =
      "anime illustration, 2D animation style, hand-drawn colored pencil and ink, soft pastel palette, wobbly colorful outlines, sketchbook paper texture, handwritten title and speech bubble, doodle stars and hearts, big expressive eyes, gentle smile, cozy sweater, high quality";
    const promptText =
      model.indexOf("Qwen") >= 0
        ? `参考这张手稿的画风，重绘成一张完整的动画风插画：保留彩色铅笔线条、纸张颗粒、手写标题与对白气泡；主体是${subject}；不要照片质感，不要 3D，不要写实。`
        : `${subject}, ${style}`;

    const body = {
      model,
      prompt: promptText,
      negative_prompt:
        "photo, photorealistic, 3D render, CGI, blurry, low quality, deformed hands, extra fingers, bad anatomy, watermark, logo, signature",
      num_inference_steps: 30,
      seed: state.seed,
    };

    state.busy = true;
    setLoading(true, "正在调用真模型…");
    if (aiGenerate) aiGenerate.disabled = true;
    setAiStatus("请求已发出，通常 15–60 秒；请不要关页面。");
    const t0 = performance.now();

    try {
      if (model.indexOf("Qwen") >= 0) {
        body.image = await imageFileToDataURL(ref);
      } else {
        body.image_size = apiSize();
        body.guidance_scale = 7.5;
      }

      const res = await fetch(SF_URL, {
        method: "POST",
        headers: {
          Authorization: "Bearer " + key,
          "Content-Type": "application/json",
        },
        body: JSON.stringify(body),
      });
      if (!res.ok) throw new Error(await apiError(res));

      const data = await res.json();
      const url =
        (data.images && data.images[0] && data.images[0].url) ||
        (data.data && data.data[0] && data.data[0].url);
      if (!url) throw new Error("接口没有返回图片 URL");

      let img;
      try {
        img = await loadImg(url, 90000, true);
      } catch (e) {
        img = await loadImg(url, 90000, false);
      }

      const [W, H] = sizeFor(state.ratio);
      cv.width = W;
      cv.height = H;
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, W, H);
      const sc = Math.max(W / img.width, H / img.height);
      const dw = img.width * sc;
      const dh = img.height * sc;
      ctx.drawImage(img, (W - dw) / 2, (H - dh) / 2, dw, dh);

      state.hasArt = true;
      state.lastOnlineUrl = url;
      $("#empty").hidden = true;
      $("#download").disabled = false;
      $("#generateLabel").textContent = "再画一张 →";
      const secs = ((performance.now() - t0) / 1000).toFixed(1);
      $("#status").textContent = "在线动画 · " + modelLabel(model) + " · " + state.ratio;
      $("#metaSeed").textContent = "seed " + state.seed;
      $("#metaTime").textContent = secs + " s";
      setAiStatus("生成完成；图片链接 1 小时后过期，请及时下载。");
      toast("真模型生成完成。", 2600);

      try {
        const thumb = cv.toDataURL("image/jpeg", 0.68);
        addHistory(thumb, {
          prompt: state.prompt,
          style: "xrh",
          seed: state.seed,
          time: secs + " s",
        });
      } catch (e) {
        /* 跨域图无法导出时跳过历史 */
      }
    } catch (err) {
      setAiStatus("失败：" + (err.message || "未知错误"));
      toast("真模型生成失败：" + (err.message || "未知错误"), 5200);
    } finally {
      state.busy = false;
      setLoading(false);
      if (aiGenerate) aiGenerate.disabled = false;
    }
  }

  let brushGallery = [];
  fetch("assets/brush/manifest.json", { cache: "no-store" })
    .then((r) => (r.ok ? r.json() : []))
    .then((list) => {
      brushGallery = Array.isArray(list) ? list.filter((x) => typeof x === "string" && /\.(jpe?g|png|webp)$/i.test(x)) : [];
    })
    .catch(() => {
      brushGallery = [];
    });

  async function tryBrushGallery() {
    if (!brushGallery.length) return false;
    const file = brushGallery[Math.floor(Math.random() * brushGallery.length)];
    try {
      const img = await loadImg("assets/brush/" + file, 30000);
      const [W, H] = sizeFor(state.ratio);
      cv.width = W;
      cv.height = H;
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, W, H);
      const sc = Math.max(W / img.width, H / img.height);
      const dw = img.width * sc;
      const dh = img.height * sc;
      ctx.drawImage(img, (W - dw) / 2, (H - dh) / 2, dw, dh);
      state.hasArt = true;
      state.lastOnlineUrl = null;
      $("#empty").hidden = true;
      $("#download").disabled = false;
      $("#generateLabel").textContent = "再画一张 →";
      $("#status").textContent = "本地画笔图库 · " + state.ratio;
      $("#metaSeed").textContent = "seed " + state.seed;
      $("#metaTime").textContent = "0.1 s";
      try {
        const thumb = cv.toDataURL("image/jpeg", 0.68);
        addHistory(thumb, { prompt: state.prompt, style: "xrh", seed: state.seed, time: "0.1 s" });
      } catch (e) {
        /* ignore */
      }
      toast("从画笔图库里抽了一张。", 2200);
      return true;
    } catch (e) {
      return false;
    }
  }

  const xrhBtn = $("#xrhBtn");
  if (xrhBtn) {
    xrhBtn.addEventListener("click", async () => {
      setStyle("xrh", false);
      const p = promptEl.value.trim();
      if (!p || /雪山|江南|雨夜|海边|樱花|沙漠|星空|城市|山水/.test(p)) {
        promptEl.value = "手绘女孩，彩色铅笔，手账涂鸦，可爱风";
      }
      state.prompt = promptEl.value.trim();
      state.ratio = "4:5";
      $$("#ratios button").forEach((b) => b.classList.toggle("is-on", b.dataset.r === "4:5"));
      state.engine = "local";
      $$('input[name="engine"]').forEach((r) => (r.checked = r.value === "local"));
      updateCount();
      if (await tryBrushGallery()) return;
      toast("徐若晗画风：本地画笔手稿，正在画。", 2200);
      run();
    });
  }

  const aiSettings = $("#aiSettings");
  if (aiSettings) aiSettings.addEventListener("click", openAiPanel);
  if (aiGenerate) aiGenerate.addEventListener("click", generateAnime);
  if (aiClear) {
    aiClear.addEventListener("click", () => {
      forgetKey();
      if (sfKey) sfKey.value = "";
      setAiStatus("Key 已清除。");
      toast("已清除本机保存的 API Key。", 2200);
    });
  }
  if (sfKey) {
    sfKey.addEventListener("change", () => {
      const k = sfKey.value.trim();
      if (k) {
        rememberKey(k);
        setAiStatus("已保存 Key（尾号 " + k.slice(-4) + "）。");
      }
    });
    sfKey.addEventListener("keydown", (e) => {
      if (e.key === "Enter") {
        e.preventDefault();
        generateAnime();
      }
    });
  }
  if (sfRef) {
    sfRef.addEventListener("change", () => {
      const f = sfRef.files && sfRef.files[0];
      if (f) {
        if (sfModel) sfModel.value = "Qwen/Qwen-Image-Edit-2509";
        setAiStatus("已选参考手稿：将用 Qwen Edit 按这张图的画风重绘。");
      }
    });
  }
  if (storedKey()) setAiStatus("已保存 Key（尾号 " + storedKey().slice(-4) + "）。");

  function updateCount() {
    $("#promptCount").textContent = promptEl.value.length + " / 120";
  }
  promptEl.addEventListener("input", updateCount);
  updateCount();

  promptEl.addEventListener("keydown", (e) => {
    if ((e.metaKey || e.ctrlKey) && e.key === "Enter") {
      e.preventDefault();
      run();
    }
  });

  ["stroke", "sat", "detail"].forEach((id) => {
    const el = $("#" + id);
    const out = $("#v" + id.charAt(0).toUpperCase() + id.slice(1));
    el.addEventListener("input", () => {
      out.textContent = el.value;
      state[id] = +el.value;
    });
  });

  $("#seed").addEventListener("change", syncSeed);

  $("#dice").addEventListener("click", () => {
    seedEl.value = String(Math.floor(Math.random() * 999999));
    syncSeed();
    if (state.hasArt) run();
  });

  $$('input[name="engine"]').forEach((r) =>
    r.addEventListener("change", () => {
      state.engine = r.value;
      if (state.hasArt) run();
    })
  );

  $("#studio").addEventListener("submit", (e) => {
    e.preventDefault();
    run();
  });

  $("#download").addEventListener("click", () => {
    if (!state.hasArt) return;
    cv.toBlob(
      (blob) => {
        if (!blob) {
          if (state.lastOnlineUrl) {
            window.open(state.lastOnlineUrl, "_blank", "noopener");
            toast("已打开在线原图，请在图片上右键保存。", 3200);
          } else {
            toast("这张画暂时无法导出，试试用本地引擎重画。");
          }
          return;
        }
        const a = document.createElement("a");
        a.href = URL.createObjectURL(blob);
        a.download = `yao-art-${state.seed}.png`;
        a.click();
        setTimeout(() => URL.revokeObjectURL(a.href), 4000);
      },
      "image/png",
      0.95
    );
  });

  // 参考图
  const refFile = $("#refFile");
  const drop = $("#drop");

  async function handleRef(file) {
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      toast("请上传一张图片（jpg / png / webp）。");
      return;
    }
    const url = URL.createObjectURL(file);
    try {
      const img = await loadImg(url, 15000);
      const pal = extractPalette(img);
      state.refPalette = pal;
      $("#refThumb").src = url;
      $("#refName").textContent = file.name;
      $("#refPalette").innerHTML = pal.map((c) => `<i style="background:${c}" title="${c}"></i>`).join("");
      $("#dropEmpty").hidden = true;
      $("#dropFilled").hidden = false;
      $("#clearRef").hidden = false;
      $("#useRef").checked = true;
      state.useRef = true;
      toast("已提取 5 种主色，正在用这套配色重画。", 2600);
      if (state.hasArt) run();
    } catch (e) {
      toast("这张图读取失败，换一张试试。");
    }
  }

  refFile.addEventListener("change", (e) => handleRef(e.target.files[0]));

  ["dragenter", "dragover"].forEach((ev) =>
    drop.addEventListener(ev, (e) => {
      e.preventDefault();
      drop.classList.add("is-drag");
    })
  );
  ["dragleave", "drop"].forEach((ev) =>
    drop.addEventListener(ev, (e) => {
      e.preventDefault();
      drop.classList.remove("is-drag");
    })
  );
  drop.addEventListener("drop", (e) => {
    const f = e.dataTransfer.files && e.dataTransfer.files[0];
    if (f) handleRef(f);
  });

  $("#clearRef").addEventListener("click", (e) => {
    e.preventDefault();
    e.stopPropagation();
    state.refPalette = null;
    $("#dropEmpty").hidden = false;
    $("#dropFilled").hidden = true;
    $("#clearRef").hidden = true;
    refFile.value = "";
    toast("已清除参考图，回到画风本身的配色。");
    if (state.hasArt) run();
  });

  $("#useRef").addEventListener("change", (e) => {
    state.useRef = e.target.checked;
    if (state.hasArt) run();
  });

  // URL 参数：方便分享某一次生成
  const params = new URLSearchParams(location.search);
  if (params.get("style") && STYLES[params.get("style")]) setStyle(params.get("style"), false);
  if (params.get("ratio")) {
    const r = params.get("ratio");
    if (["1:1", "4:5", "16:9"].includes(r)) {
      state.ratio = r;
      $$("#ratios button").forEach((b) => b.classList.toggle("is-on", b.dataset.r === r));
    }
  }
  if (params.get("prompt")) promptEl.value = params.get("prompt").slice(0, 120);
  if (params.get("seed")) seedEl.value = params.get("seed");
  if (params.get("engine") === "online") {
    state.engine = "online";
    $$('input[name="engine"]').forEach((r) => (r.checked = r.value === "online"));
  }
  if (params.get("xrh") === "1" && xrhBtn) {
    setTimeout(() => xrhBtn.click(), 500);
  }
  if (params.get("ai") === "1") {
    setTimeout(openAiPanel, 450);
  }
  updateCount();
  if (params.get("play") === "1") setTimeout(run, 600);
})();