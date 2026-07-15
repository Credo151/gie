import { API_BASE_URL, USE_MOCK_JSON } from "./dataConfig";
import { formatLineMontantHTDisplay, parseAmountFr } from "../utils/invoiceAmounts";

/**
 * Charge les factures depuis JSON (dev) ou API (prod).
 * @returns {Promise<Array>}
 */
export async function getFactures() {
  if (USE_MOCK_JSON) {
    const res = await fetch("/data/factures.json");
    if (!res.ok) throw new Error("Impossible de charger les factures");
    return res.json();
  }

  const token = localStorage.getItem("authToken");
  const res = await fetch(`${API_BASE_URL}/factures`, {
    headers: token ? { Authorization: `Bearer ${token}` } : {},
  });
  if (!res.ok) throw new Error("Erreur API factures");
  return res.json();
}

let detailCache = null;

async function loadFacturesDetail() {
  if (!USE_MOCK_JSON) return {};
  if (detailCache) return detailCache;
  try {
    const res = await fetch("/data/factures-detail.json");
    detailCache = res.ok ? await res.json() : {};
  } catch {
    detailCache = {};
  }
  return detailCache;
}

function buildDefaultLigne(base) {
  const totalStr = String(base.total || "").replace(/\s*FCFA\s*/gi, "").trim();
  const totalNum = parseAmountFr(totalStr);
  const row = {
    nom: base.nom || "Article",
    quantite: "1",
    prixUnitaire: String(totalNum),
    tva: "0",
    montantHT: "",
  };
  row.montantHT = formatLineMontantHTDisplay(row);
  return row;
}

function normalizeLignes(rawLignes, factureId) {
  return rawLignes.map((r, i) => {
    const id = r.id ?? `row-${factureId}-${i}-${Date.now()}`;
    const next = {
      id,
      nom: r.nom ?? "",
      prixUnitaire: String(r.prixUnitaire ?? r.prix ?? "").trim(),
      quantite: String(r.quantite ?? "").trim(),
      tva: String(r.tva ?? r.taxe ?? "18").trim(),
      montantHT: "",
    };
    next.montantHT = formatLineMontantHTDisplay(next);
    return next;
  });
}

/**
 * Détail facture (lignes + description) pour édition / PDF.
 * @param {number|string} id
 * @returns {Promise<Object|null>}
 */
export async function getFactureById(id) {
  const list = await getFactures();
  const base = list.find((f) => f.id === id || String(f.id) === String(id));
  if (!base) return null;

  if (!USE_MOCK_JSON) {
    const token = localStorage.getItem("authToken");
    const res = await fetch(`${API_BASE_URL}/factures/${id}`, {
      headers: token ? { Authorization: `Bearer ${token}` } : {},
    });
    if (!res.ok) return { ...base, description: "", lignes: normalizeLignes([buildDefaultLigne(base)], id) };
    const data = await res.json();
    const lignes = Array.isArray(data.lignes) ? data.lignes : data.lines;
    if (lignes?.length) {
      return {
        ...base,
        ...data,
        description: data.description ?? "",
        lignes: normalizeLignes(lignes, id),
      };
    }
    return { ...base, description: data.description ?? "", lignes: normalizeLignes([buildDefaultLigne(base)], id) };
  }

  const details = await loadFacturesDetail();
  const d = details[String(id)] || {};
  const lignes =
    Array.isArray(d.lignes) && d.lignes.length > 0
      ? normalizeLignes(d.lignes, id)
      : normalizeLignes([buildDefaultLigne(base)], id);

  return {
    ...base,
    description: d.description ?? "",
    lignes,
  };
}
