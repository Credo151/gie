/**
 * Position fixe d’un panneau flottant (menu) par rapport à un trigger,
 * avec retournement vertical si le menu ne tient pas sous le bouton.
 *
 * @param {DOMRectReadOnly} triggerRect
 * @param {number} panelWidth
 * @param {number} panelHeight
 * @param {object} [options]
 * @param {'left'|'right'} [options.horizontalAlign='right'] — droite : bord droit du panneau aligné sur le bord droit du trigger ; gauche : bord gauche sur bord gauche du trigger.
 * @param {number} [options.margin=12]
 * @param {number} [options.gap=6]
 * @param {number} [options.minPanelHeight=72]
 * @param {number} [options.minPanelWidth=160]
 */
export function computeFloatingPanelPosition(triggerRect, panelWidth, panelHeight, options = {}) {
  const {
    horizontalAlign = "right",
    margin = 12,
    gap = 6,
    minPanelHeight = 72,
    minPanelWidth = 160,
  } = options;

  const vh = window.innerHeight;
  const vw = window.innerWidth;
  const ph = Math.max(panelHeight, minPanelHeight);
  const pw = Math.max(panelWidth, minPanelWidth);

  const bottomIfBelow = triggerRect.bottom + gap + ph;
  const fitsEntirelyBelow = bottomIfBelow <= vh - margin;

  let top;
  if (fitsEntirelyBelow) {
    top = triggerRect.bottom + gap;
  } else {
    top = triggerRect.top - gap - ph;
    top = Math.max(margin, top);
    if (top + ph > vh - margin) {
      top = Math.max(margin, vh - margin - ph);
    }
  }

  let left =
    horizontalAlign === "right" ? triggerRect.right - pw : triggerRect.left;
  left = Math.max(margin, Math.min(left, vw - pw - margin));
  return { top, left };
}
