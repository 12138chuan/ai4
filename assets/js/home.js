/* 首页壁纸轮播：六张照片，自动切换 + 手动控制 */
(function () {
  const slides = Array.from(document.querySelectorAll(".wall-slide"));
  const dotsBox = document.getElementById("wallDots");
  const now = document.getElementById("wallNow");
  const prev = document.getElementById("wallPrev");
  const next = document.getElementById("wallNext");
  if (!slides.length) return;

  let index = 0;
  let timer = null;
  const INTERVAL = 7000;
  const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  const dots = slides.map((_, i) => {
    const b = document.createElement("button");
    b.type = "button";
    b.setAttribute("aria-label", "第 " + (i + 1) + " 张壁纸");
    b.addEventListener("click", () => go(i, true));
    dotsBox.appendChild(b);
    return b;
  });

  function render() {
    slides.forEach((s, i) => s.classList.toggle("is-on", i === index));
    dots.forEach((d, i) => d.classList.toggle("is-on", i === index));
    now.textContent = String(index + 1).padStart(2, "0");
  }

  function go(i, manual) {
    index = (i + slides.length) % slides.length;
    render();
    if (manual) restart();
  }

  function start() {
    if (reduce) return;
    stop();
    timer = setInterval(() => go(index + 1), INTERVAL);
  }
  function stop() {
    if (timer) clearInterval(timer);
    timer = null;
  }
  function restart() {
    stop();
    start();
  }

  prev && prev.addEventListener("click", () => go(index - 1, true));
  next && next.addEventListener("click", () => go(index + 1, true));

  document.addEventListener("visibilitychange", () => {
    document.hidden ? stop() : start();
  });

  // 悬停在介绍面板上时暂停，移开继续
  const intro = document.querySelector(".intro");
  if (intro) {
    intro.addEventListener("mouseenter", stop);
    intro.addEventListener("mouseleave", start);
  }

  render();
  start();
})();
