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

  function loadImg(src, timeout = 80000) {
    return new Promise((resolve, reject) => {
      const img = new Image();
      img.crossOrigin = "anonymous";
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

    brushwork(P);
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
          toast("这张画暂时无法导出，试试用本地引擎重画。");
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
  updateCount();
  if (params.get("play") === "1") setTimeout(run, 600);
})();