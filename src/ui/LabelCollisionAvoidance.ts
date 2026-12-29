/**
 * Screen-space 2D Callout Label De-Overlap Pass:
 * Runs gently after CSS2DRenderer positions labels, nudging colliding boxes
 * vertically so engineering part callouts stay crisp and readable without stacking.
 */
export function resolveLabelCollisions(labelLayer: HTMLElement, minGapY = 22): void {
  const nodes = Array.from(
    labelLayer.querySelectorAll<HTMLElement>('.part-tag, .cl-tag, .comp-label')
  ).filter((el) => el.style.display !== 'none' && el.offsetWidth > 0 && el.offsetHeight > 0);

  if (nodes.length < 2) return;

  interface Box {
    el: HTMLElement;
    x: number;
    y: number;
    w: number;
    h: number;
    offsetY: number;
  }

  const boxes: Box[] = [];
  for (const el of nodes) {
    el.style.marginTop = '0px';
    const rect = el.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) continue;
    boxes.push({
      el,
      x: rect.left,
      y: rect.top,
      w: rect.width,
      h: Math.max(rect.height, minGapY),
      offsetY: 0,
    });
  }

  boxes.sort((a, b) => a.y - b.y);

  for (let i = 1; i < boxes.length; i++) {
    const cur = boxes[i];
    for (let j = i - 1; j >= 0; j--) {
      const prev = boxes[j];
      const prevY = prev.y + prev.offsetY;
      const curY = cur.y + cur.offsetY;
      const overlapX = cur.x < prev.x + prev.w + 4 && cur.x + cur.w + 4 > prev.x;
      if (!overlapX) continue;
      const dy = curY - prevY;
      if (dy < prev.h + 2) {
        cur.offsetY += prev.h + 2 - dy;
      }
    }
    if (cur.offsetY > 0 && cur.offsetY < 140) {
      cur.el.style.marginTop = `${Math.round(cur.offsetY)}px`;
    }
  }
}
