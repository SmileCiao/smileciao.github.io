"use strict";

/* 欢迎页：人物随入口悬停倾斜 + 箭头指向对应入口 */

const img = document.getElementById("guide-img");
const pointer = document.getElementById("guide-pointer");
const stage = document.getElementById("guide-stage");
const entries = document.querySelectorAll(".portal-entry");

let hovered = null;

// 计算人物中心到目标入口的角度和距离
function pointTo(target) {
  hovered = target;
  if (!img) return;

  if (!target) {
    // 恢复默认：人物正立（恢复浮动动画），箭头隐藏
    img.style.transform = "";
    if (stage) stage.classList.add("idle");
    if (pointer) pointer.style.opacity = "0";
    return;
  }

  if (stage) stage.classList.remove("idle");
  const imgRect = img.getBoundingClientRect();
  const imgCX = imgRect.left + imgRect.width / 2;
  const imgCY = imgRect.top + imgRect.height / 2;
  const rect = target.getBoundingClientRect();
  const tx = rect.left + rect.width / 2;
  const ty = rect.top + rect.height / 2;

  const dx = tx - imgCX;
  const dy = ty - imgCY;
  const angle = Math.atan2(dy, dx) * (180 / Math.PI);

  // 人物倾斜：向目标方向倾斜（范围限制在 ±8 度，微倾更自然）
  // 目标在右侧则正倾，左侧则负倾；上下也微调
  const tiltX = Math.max(-8, Math.min(8, dx / 40));
  const tiltY = Math.max(-3, Math.min(3, dy / 80));
  img.style.transform = `rotate(${tiltX.toFixed(1)}deg) translateY(${(-tiltY).toFixed(1)}px)`;

  // 箭头：从人物中心指向目标
  if (pointer) {
    pointer.style.opacity = "1";
    const dist = Math.sqrt(dx * dx + dy * dy);
    // 箭头 SVG 原始指向右（0deg），旋转到目标角度
    pointer.style.transform = `rotate(${angle.toFixed(1)}deg)`;
    // 箭头起点放在人物中心偏目标一侧
    const startOffset = 0.28; // 从人物中心向外偏移一点
    const sx = imgCX + dx * startOffset / dist * 40;
    const sy = imgCY + dy * startOffset / dist * 40;
    // 箭头长度按距离缩放
    const len = Math.max(60, Math.min(240, dist * 0.55));
    pointer.style.width = len + "px";
    // 用 left/top 定位箭头起点（相对 guide-stage）
    const stageRect = stage.getBoundingClientRect();
    pointer.style.left = (sx - stageRect.left) + "px";
    pointer.style.top = (sy - stageRect.top) + "px";
  }
}

entries.forEach((entry) => {
  entry.addEventListener("mouseenter", () => pointTo(entry));
  entry.addEventListener("mouseleave", () => pointTo(null));
  entry.addEventListener("focus", () => pointTo(entry));
  entry.addEventListener("blur", () => pointTo(null));
});

window.addEventListener("resize", () => pointTo(hovered));
