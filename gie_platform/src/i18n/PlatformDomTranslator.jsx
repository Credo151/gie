import { useEffect } from "react";
import { translateDynamicString } from "./dynamicPatterns";

const SKIP_TAGS = new Set([
  "SCRIPT",
  "STYLE",
  "NOSCRIPT",
  "CODE",
  "PRE",
  "TEXTAREA",
]);

const TRANSLATED_ATTRS = ["placeholder", "title", "aria-label"];

const origTextMap = new WeakMap();
const writtenTextMap = new WeakMap();
const origAttrMap = new WeakMap();
const writtenAttrMap = new WeakMap();

function shouldSkipElement(el) {
  if (!el || el.nodeType !== 1) return true;
  if (SKIP_TAGS.has(el.tagName)) return true;
  if (
    el.closest?.(
      "[data-no-translate], .lang-switcher, [contenteditable='true']",
    )
  ) {
    return true;
  }
  return false;
}

function processTextNode(node, lang) {
  const parent = node.parentElement;
  if (!parent || shouldSkipElement(parent)) return;

  const current = node.data;
  if (!current || !current.trim()) return;

  let orig;
  if (!origTextMap.has(node)) {
    orig = current;
    origTextMap.set(node, orig);
  } else if (current !== writtenTextMap.get(node)) {
    orig = current;
    origTextMap.set(node, orig);
  } else {
    orig = origTextMap.get(node);
  }

  const next = lang === "fr" ? orig : translateDynamicString(orig, lang);
  writtenTextMap.set(node, next);
  if (node.data !== next) {
    node.data = next;
  }
}

function processElementAttrs(el, lang) {
  if (shouldSkipElement(el)) return;
  let origAttrs = origAttrMap.get(el);
  let writtenAttrs = writtenAttrMap.get(el);

  for (const attr of TRANSLATED_ATTRS) {
    if (!el.hasAttribute(attr)) continue;
    const current = el.getAttribute(attr);
    if (!current || !current.trim()) continue;

    if (!origAttrs) {
      origAttrs = {};
      origAttrMap.set(el, origAttrs);
    }
    if (!writtenAttrs) {
      writtenAttrs = {};
      writtenAttrMap.set(el, writtenAttrs);
    }

    let orig;
    if (!(attr in origAttrs)) {
      orig = current;
      origAttrs[attr] = orig;
    } else if (current !== writtenAttrs[attr]) {
      orig = current;
      origAttrs[attr] = orig;
    } else {
      orig = origAttrs[attr];
    }

    const next = lang === "fr" ? orig : translateDynamicString(orig, lang);
    writtenAttrs[attr] = next;
    if (current !== next) {
      el.setAttribute(attr, next);
    }
  }
}

function translateSubtree(root, lang) {
  if (!root) return;
  if (root.nodeType === 3) {
    processTextNode(root, lang);
    return;
  }
  if (root.nodeType !== 1 || shouldSkipElement(root)) return;

  processElementAttrs(root, lang);

  const walker = document.createTreeWalker(
    root,
    NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT,
  );
  let current = walker.nextNode();
  while (current) {
    if (current.nodeType === 3) {
      processTextNode(current, lang);
    } else if (current.nodeType === 1) {
      processElementAttrs(current, lang);
    }
    current = walker.nextNode();
  }
}

/**
 * Synchronise automatiquement les textes et attributs UI du DOM avec la langue active,
 * sans jamais modifier la structure d'éléments React (aucun nœud ajouté ou supprimé).
 */
export default function PlatformDomTranslator({ language }) {
  useEffect(() => {
    const body = document.body;
    if (!body) return undefined;

    translateSubtree(body, language);

    const observer = new MutationObserver((mutations) => {
      for (const m of mutations) {
        if (m.type === "characterData") {
          processTextNode(m.target, language);
        } else if (m.type === "attributes" && m.target.nodeType === 1) {
          processElementAttrs(m.target, language);
        } else if (m.type === "childList") {
          for (const added of m.addedNodes) {
            translateSubtree(added, language);
          }
        }
      }
    });

    observer.observe(body, {
      childList: true,
      subtree: true,
      characterData: true,
      attributes: true,
      attributeFilter: TRANSLATED_ATTRS,
    });

    return () => observer.disconnect();
  }, [language]);

  return null;
}
