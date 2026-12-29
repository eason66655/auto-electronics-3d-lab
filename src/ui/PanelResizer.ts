import { workspaceSettings } from './WorkspaceSettings';

/**
 * Attaches a crisp 4px industrial drag-to-resize splitter to any docked left or right panel.
 * Double-clicking the handle resets panel width to the default CAD proportion.
 */
export function attachPanelResizer(
  panelEl: HTMLElement,
  side: 'left' | 'right'
): HTMLElement {
  const handle = document.createElement('div');
  handle.className = `panel-resize-handle side-${side}`;
  handle.title = '拖动调整面板宽度 · 双击恢复默认';
  panelEl.appendChild(handle);

  let dragging = false;
  let startX = 0;
  let startW = 0;

  handle.addEventListener('pointerdown', (e) => {
    if (panelEl.classList.contains('collapsed') || panelEl.classList.contains('hidden')) return;
    e.preventDefault();
    dragging = true;
    startX = e.clientX;
    startW = panelEl.getBoundingClientRect().width;
    handle.classList.add('dragging');
    handle.setPointerCapture(e.pointerId);
    document.body.classList.add('resizing-panels');
  });

  handle.addEventListener('pointermove', (e) => {
    if (!dragging) return;
    const dx = e.clientX - startX;
    const nextW = side === 'left' ? startW + dx : startW - dx;
    if (side === 'left') {
      workspaceSettings.update({ leftWidth: Math.round(nextW) });
    } else {
      workspaceSettings.update({ rightWidth: Math.round(nextW) });
    }
    window.dispatchEvent(new Event('resize'));
  });

  const endDrag = () => {
    if (!dragging) return;
    dragging = false;
    handle.classList.remove('dragging');
    document.body.classList.remove('resizing-panels');
    window.dispatchEvent(new Event('resize'));
  };

  handle.addEventListener('pointerup', endDrag);
  handle.addEventListener('pointercancel', endDrag);

  handle.addEventListener('dblclick', () => {
    if (side === 'left') workspaceSettings.update({ leftWidth: 256 });
    else workspaceSettings.update({ rightWidth: 316 });
    window.dispatchEvent(new Event('resize'));
  });

  return handle;
}
