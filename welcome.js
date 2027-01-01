"use strict";

/* 欢迎页：木偶人物 —— 持杖手臂随光标摆动 */

const arm = document.getElementById("guide-arm");

// 手臂绕肘部 pivot 旋转，让杖顶朝鼠标方向摆动
function followCursor(e) {
  if (!arm) return;

  const rect = arm.getBoundingClientRect();
  // pivot = 肘部（CSS transform-origin: 29.75% 97.44%）
  const pivotX = rect.left + rect.width * 0.2975;
  const pivotY = rect.top + rect.height * 0.9744;

  const dx = e.clientX - pivotX;
  const dy = e.clientY - pivotY;
  if (Math.abs(dx) < 2 && Math.abs(dy) < 2) return;

  // 杖顶默认方向：从肘部指向右上方（约 -81°）
  const defaultAngle = Math.atan2(-451, 69);
  const mouseAngle = Math.atan2(dy, dx);

  let rot = (mouseAngle - defaultAngle) * (180 / Math.PI);
  // 归一化到 (-180, 180]，避免跨过 ±180° 时方向反跳
  rot = ((rot + 180) % 360 + 360) % 360 - 180;
  // 以肘部为轴，允许更大摆动幅度，但不翻折
  rot = Math.max(-360, Math.min(360, rot));

  arm.style.transform = `rotate(${rot.toFixed(2)}deg)`;
}

document.addEventListener("mousemove", followCursor, { passive: true });

// 鼠标离开窗口时，手臂回到默认位
document.addEventListener("mouseleave", () => {
  if (arm) arm.style.transform = "rotate(0deg)";
});
