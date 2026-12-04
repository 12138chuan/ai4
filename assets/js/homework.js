/* 作业页：两份作业的切换 + hash 深链接 */
(function () {
  "use strict";

  const tabs = Array.from(document.querySelectorAll(".hw-switch button"));
  const panels = {
    hw1: document.getElementById("hw1"),
    hw2: document.getElementById("hw2"),
  };

  function open(id, scroll) {
    if (!panels[id]) id = "hw1";
    tabs.forEach((t) => {
      const on = t.dataset.hw === id;
      t.classList.toggle("is-on", on);
      t.setAttribute("aria-selected", on ? "true" : "false");
    });
    Object.keys(panels).forEach((k) => {
      panels[k].hidden = k !== id;
      panels[k].classList.toggle("is-on", k === id);
    });
    if (history.replaceState) history.replaceState(null, "", "#" + id);
    if (scroll) {
      const y = panels[id].getBoundingClientRect().top + window.scrollY - 92;
      window.scrollTo({ top: Math.max(0, y), behavior: "smooth" });
    }
  }

  tabs.forEach((t) => {
    t.addEventListener("click", () => open(t.dataset.hw, false));
  });

  const hash = (location.hash || "").replace("#", "");
  if (hash === "hw2") {
    open("hw2", false);
    setTimeout(() => {
      const y = panels.hw2.getBoundingClientRect().top + window.scrollY - 92;
      window.scrollTo({ top: Math.max(0, y), behavior: "auto" });
    }, 60);
  } else {
    open("hw1", false);
  }

  window.addEventListener("hashchange", () => {
    const h = (location.hash || "").replace("#", "");
    if (h === "hw1" || h === "hw2") open(h, false);
  });

  // 实验室 iframe：加载后自动跳到 #lab，省得再滚一遍
  const frame = document.querySelector(".lab-frame iframe");
  if (frame) {
    frame.addEventListener("load", () => {
      try {
        const doc = frame.contentDocument;
        const lab = doc && doc.getElementById("lab");
        if (lab) lab.scrollIntoView({ block: "start" });
      } catch (e) {
        /* 忽略跨域或加载失败 */
      }
    });
  }
})();
