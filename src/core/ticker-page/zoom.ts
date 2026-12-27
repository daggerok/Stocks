/// <reference lib="esnext" />
/**
 * ⤢ of a single chart: the chart itself is laid over the window by a class, never moved in the page, because a frame that moves
 * loads again. One chart at a time, a second press or Esc brings it back. DOM only
 */
let zoomed: any = null;

export function closeZoom(): boolean {
  if (!zoomed) return false;
  const box = zoomed;
  zoomed = null;
  box.classList.remove('is-zoomed');
  const button = box.querySelector('[data-tp-zoom]');
  if (button) { button.setAttribute('aria-pressed', 'false'); button.textContent = '\u2922'; }
  document.documentElement.classList.remove('tp-zooming');
  return box.isConnected; // a chart that was drawn again meanwhile was no zoom any more
}

export function toggleZoom(button: any): void {
  const box = button.closest('.tp-zoomable');
  const same = box === zoomed;
  closeZoom();
  if (!box || same) return;
  zoomed = box;
  box.classList.add('is-zoomed');
  button.setAttribute('aria-pressed', 'true');
  button.textContent = '\u2921';
  document.documentElement.classList.add('tp-zooming');
}

/** After a section was drawn again (another period of the price chart): the same chart is laid over the window again */
export function restoreZoom(root: any): void {
  if (!zoomed || zoomed.isConnected) return;
  const id = zoomed.dataset.tpChart;
  closeZoom();
  const button = id ? root.querySelector(`[data-tp-chart="${id}"] [data-tp-zoom]`) : null;
  if (button) toggleZoom(button);
}
