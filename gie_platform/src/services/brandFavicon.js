/**
 * Favicon GIE : logo KP (identique quelle que soit la palette marque).
 * Les fonctions sont conservées pour compatibilité avec le Topbar.
 */

const FAVICON_SELECTOR = 'link[rel="icon"]';
const FAVICON_HREF = "/kp-favicon.png";

export const BRAND_FAVICON_DELAY_MS = 0;

function ensureIconLink() {
  let link = document.querySelector(FAVICON_SELECTOR);
  if (!link) {
    link = document.createElement("link");
    link.rel = "icon";
    document.head.appendChild(link);
  }
  return link;
}

/** Applique le favicon KP (la palette n'a plus d'effet). */
export function applyBrandFavicon() {
  const link = ensureIconLink();
  link.type = "image/png";
  if (link.getAttribute("href") !== FAVICON_HREF) link.href = FAVICON_HREF;
}

/** Conservé pour compatibilité : le favicon ne change plus avec la palette. */
export function scheduleBrandFavicon() {
  applyBrandFavicon();
}
