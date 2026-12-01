/**
 * 把编辑器内某个块级节点滚动到可视区顶部，并在短时间内持续校正。
 *
 * 代码块（CodeMirror）、表格列宽、KaTeX、图片等会在首帧之后才完成测量，
 * 导致一次性 scrollIntoView 后目标仍会漂移；这里在目标位置稳定前逐帧校正，
 * 用户一旦手动滚动立即停止。
 */
export function scrollNodeToTop(scroller: HTMLElement, getTarget: () => HTMLElement | null, offset = 16) {
  const desired = () => {
    const el = getTarget();
    if (!el) return null;
    return el.getBoundingClientRect().top - scroller.getBoundingClientRect().top + scroller.scrollTop - offset;
  };

  let cancelled = false;
  const cancel = () => {
    cancelled = true;
  };
  for (const evt of ["wheel", "touchstart", "mousedown", "keydown"] as const) {
    scroller.addEventListener(evt, cancel, { once: true, passive: true });
  }

  const start = performance.now();
  let stableFrames = 0;
  const step = () => {
    if (cancelled) return;
    const top = desired();
    if (top === null) return;
    const clamped = Math.max(0, Math.min(top, scroller.scrollHeight - scroller.clientHeight));
    if (Math.abs(scroller.scrollTop - clamped) > 1) {
      scroller.scrollTop = clamped;
      stableFrames = 0;
    } else {
      stableFrames += 1;
    }
    // 连续 6 帧未漂移视为稳定；无论如何最多校正 800ms
    if (stableFrames < 6 && performance.now() - start < 800) requestAnimationFrame(step);
  };
  step();
}
