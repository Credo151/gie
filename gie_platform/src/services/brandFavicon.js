/**
 * Favicon dynamique selon la palette marque (bleu / violet).
 * Au changement de thème : délai de 3 s avant d’appliquer la nouvelle couleur.
 */

const FAVICON_SELECTOR = 'link[rel="icon"]';
const DELAY_MS = 3000;

const BRAND_COLORS = {
  blue: "#2563EB",
  violet: "#7C3AED",
};

let pendingTimer = null;
let appliedBrand = null;

function svgForBrand(brand) {
  const fill = BRAND_COLORS[brand] || BRAND_COLORS.blue;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32">
  <rect width="32" height="32" rx="16" fill="${fill}"/>
  <text x="16" y="22" text-anchor="middle" font-family="DM Sans, Arial, sans-serif" font-size="16" font-weight="700" fill="#FFFFFF">G</text>
</svg>`;
}

function ensureIconLink() {
  let link = document.querySelector(FAVICON_SELECTOR);
  if (!link) {
    link = document.createElement("link");
    link.rel = "icon";
    link.type = "image/svg+xml";
    document.head.appendChild(link);
  }
  return link;
}

/** Applique immédiatement le favicon pour la palette donnée. */
export function applyBrandFavicon(brand, { force = false } = {}) {
  const next = brand === "violet" ? "violet" : "blue";
  if (!force && appliedBrand === next) return;

  const link = ensureIconLink();
  const href = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svgForBrand(next))}`;
  link.type = "image/svg+xml";
  link.href = href;
  appliedBrand = next;
}

/**
 * Programme le favicon après DELAY_MS (annule un délai précédent).
 * @param {string} brand
 * @param {{ immediate?: boolean }} [options] immediate = true au premier chargement
 */
export function scheduleBrandFavicon(brand, { immediate = false } = {}) {
  if (pendingTimer) {
    clearTimeout(pendingTimer);
    pendingTimer = null;
  }

  if (immediate) {
    applyBrandFavicon(brand, { force: true });
    return;
  }

  pendingTimer = window.setTimeout(() => {
    pendingTimer = null;
    applyBrandFavicon(brand, { force: true });
  }, DELAY_MS);
}

export const BRAND_FAVICON_DELAY_MS = DELAY_MS;
