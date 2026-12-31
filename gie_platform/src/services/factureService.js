import { API_BASE_URL, USE_MOCK_JSON } from "./dataConfig";
import { formatLineMontantHTDisplay, parseAmountFr } from "../utils/invoiceAmounts";
import { operationalScopeHeaders } from "./subsidiaryContext";
import { getDefaultTaxRate } from "./fiscalConfigService";

const STORAGE_KEY = "gie_factures_created";
const HIDDEN_KEY = "gie_factures_hidden";

function authHeaders() {
  return operationalScopeHeaders();
}

function readHidden() {
  try {
    const raw = localStorage.getItem(HIDDEN_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed.map(String) : [];
  } catch {
    return [];
  }
}

function writeHidden(ids) {
  localStorage.setItem(HIDDEN_KEY, JSON.stringify(ids));
}

function readCreated() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function writeCreated(list) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(list));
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
  return (Array.isArray(rawLignes) ? rawLignes : []).map((r, i) => {
    const id = r.id ?? `row-${factureId}-${i}-${Date.now()}`;
    const next = {
      id,
      nom: r.nom ?? "",
      prixUnitaire: String(r.prixUnitaire ?? r.prix ?? "").trim(),
      quantite: String(r.quantite ?? "").trim(),
      taxId: r.taxId || "",
      taxNom: r.taxNom || "",
      tva: String(r.tva ?? r.taxe ?? getDefaultTaxRate()).trim(),
      montantHT: "",
    };
    next.montantHT = formatLineMontantHTDisplay(next);
    return next;
  });
}

function toIsoDate(raw) {
  const s = String(raw || "").trim();
  if (!s) return "";
  let m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);
  if (m) return `${m[1]}-${m[2].padStart(2, "0")}-${m[3].padStart(2, "0")}`;
  m = s.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})$/);
  if (m) return `${m[3]}-${m[2].padStart(2, "0")}-${m[1].padStart(2, "0")}`;
  return "";
}

function isoToFr(iso) {
  if (!iso || !/^\d{4}-\d{2}-\d{2}$/.test(iso)) return "";
  const [y, m, d] = iso.split("-");
  return `${d}-${m}-${y}`;
}

function addDaysIso(iso, days) {
  if (!iso) return "";
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d + (Number(days) || 0))).toISOString().slice(0, 10);
}

function enrichFacture(facture) {
  if (!facture) return null;
  const lignes = facture.lignes
    ? normalizeLignes(facture.lignes, facture.id)
    : undefined;
  const paiement = facture.paiement && typeof facture.paiement === "object"
    ? facture.paiement
    : null;
  const dateIso = facture.dateIso || toIsoDate(facture.date);
  const delai = Number(String(paiement?.conditionDelai || "").match(/\d+/)?.[0] || 0);
  const dateEcheance =
    facture.dateEcheance ||
    toIsoDate(facture.dateEcheanceAffiche) ||
    (dateIso ? addDaysIso(dateIso, delai) : "");
  const todayIso = new Date().toISOString().slice(0, 10);
  const statut = facture.statut || "En attente";
  const open = !["Payé", "Créditée", "Brouillon", "Refusée"].includes(statut);
  const enRetard =
    typeof facture.enRetard === "boolean"
      ? facture.enRetard
      : Boolean(open && dateEcheance && dateEcheance < todayIso);
  const joursRetard =
    typeof facture.joursRetard === "number"
      ? facture.joursRetard
      : enRetard
        ? Math.max(
            0,
            Math.round(
              (Date.parse(`${todayIso}T00:00:00Z`) - Date.parse(`${dateEcheance}T00:00:00Z`)) / 86400000,
            ),
          )
        : 0;
  return {
    ...facture,
    date: facture.date || (dateIso ? isoToFr(dateIso) : ""),
    dateIso,
    dateEcheance,
    dateEcheanceAffiche: facture.dateEcheanceAffiche || (dateEcheance ? isoToFr(dateEcheance) : ""),
    enRetard,
    joursRetard,
    ...(lignes ? { lignes } : {}),
    paiement,
  };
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

/**
 * @returns {Promise<Array>}
 */
export async function getFactures() {
  if (USE_MOCK_JSON) {
    const res = await fetch("/data/factures.json");
    if (!res.ok) throw new Error("Impossible de charger les factures");
    const base = await res.json();
    const hidden = new Set(readHidden());
    const created = readCreated();
    return [...base, ...created]
      .filter((f) => !hidden.has(String(f.id)))
      .map(enrichFacture);
  }

  const res = await fetch(`${API_BASE_URL}/factures`, {
    headers: authHeaders(),
  });
  if (!res.ok) throw new Error("Erreur API factures");
  const data = await res.json();
  return (Array.isArray(data) ? data : []).map(enrichFacture);
}

/**
 * @param {number|string} id
 * @returns {Promise<Object|null>}
 */
export async function getFactureById(id) {
  if (USE_MOCK_JSON) {
    const list = await getFactures();
    const base = list.find((f) => f.id === id || String(f.id) === String(id));
    if (!base) return null;

    if (Array.isArray(base.lignes) && base.lignes.length) {
      return enrichFacture(base);
    }

    const details = await loadFacturesDetail();
    const d = details[String(id)] || {};
    const lignes =
      Array.isArray(d.lignes) && d.lignes.length > 0
        ? normalizeLignes(d.lignes, id)
        : normalizeLignes([buildDefaultLigne(base)], id);

    return {
      ...base,
      description: d.description ?? base.description ?? "",
      lignes,
    };
  }

  const res = await fetch(`${API_BASE_URL}/factures/${id}`, {
    headers: authHeaders(),
  });
  if (!res.ok) {
    if (res.status === 404) return null;
    throw new Error("Erreur API facture");
  }
  const data = await res.json();
  const lignes = Array.isArray(data.lignes) ? data.lignes : data.lines;
  return enrichFacture({
    ...data,
    description: data.description ?? "",
    lignes:
      lignes?.length > 0
        ? normalizeLignes(lignes, id)
        : normalizeLignes([buildDefaultLigne(data)], id),
  });
}

/**
 * @param {object} payload
 * @returns {Promise<object>}
 */
export async function createFacture(payload) {
  if (USE_MOCK_JSON) {
    const list = readCreated();
    const nextId = Date.now();
    const next = enrichFacture({
      id: nextId,
      nom: payload.nom || `Facture${nextId}`,
      facture: payload.facture || String(1000 + list.length + 1),
      client: payload.client || payload.clientName || "",
      clientId: payload.clientId ?? null,
      date:
        payload.date ||
        new Date().toLocaleDateString("fr-FR").replace(/\//g, "-"),
      total: payload.total || "0 FCFA",
      statut: payload.statut || "En attente",
      description: payload.description || "",
      codePromo: payload.codePromo || "",
      rabaisFcfa: payload.rabaisFcfa || "",
      lignes: payload.lignes || payload.rows || [],
      paiement: payload.paiement || null,
      createdAt: new Date().toISOString(),
    });
    list.unshift(next);
    writeCreated(list);
    return next;
  }

  const res = await fetch(`${API_BASE_URL}/factures`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      ...authHeaders(),
    },
    body: JSON.stringify(payload),
  });

  if (!res.ok) {
    const error = await res
      .json()
      .catch(() => ({ message: "Erreur création facture" }));
    throw new Error(error.message || "Erreur création facture");
  }

  return enrichFacture(await res.json());
}

/**
 * @param {number|string} id
 * @param {object} payload
 * @returns {Promise<object>}
 */
export async function updateFacture(id, payload) {
  if (USE_MOCK_JSON) {
    const list = readCreated();
    const idStr = String(id);
    const idx = list.findIndex((f) => String(f.id) === idStr);
    if (idx !== -1) {
      const merged = enrichFacture({ ...list[idx], ...payload, id: list[idx].id });
      list[idx] = merged;
      writeCreated(list);
      return merged;
    }
    const created = enrichFacture({ ...payload, id });
    list.unshift(created);
    writeCreated(list);
    return created;
  }

  const res = await fetch(`${API_BASE_URL}/factures/${id}`, {
    method: "PATCH",
    headers: {
      "Content-Type": "application/json",
      ...authHeaders(),
    },
    body: JSON.stringify(payload),
  });

  if (!res.ok) {
    const error = await res
      .json()
      .catch(() => ({ message: "Erreur mise à jour facture" }));
    throw new Error(error.message || "Erreur mise à jour facture");
  }

  return enrichFacture(await res.json());
}

/**
 * @param {number|string} id
 */
export async function deleteFacture(id) {
  if (USE_MOCK_JSON) {
    const idStr = String(id);
    writeCreated(readCreated().filter((f) => String(f.id) !== idStr));
    const hidden = new Set(readHidden());
    hidden.add(idStr);
    writeHidden([...hidden]);
    return { id, deleted: true };
  }

  const res = await fetch(`${API_BASE_URL}/factures/${id}`, {
    method: "DELETE",
    headers: authHeaders(),
  });

  if (!res.ok) {
    const error = await res
      .json()
      .catch(() => ({ message: "Erreur suppression facture" }));
    throw new Error(error.message || "Erreur suppression facture");
  }

  return res.json();
}

function findByPayToken(list, token) {
  const tokenStr = String(token || "");
  if (!tokenStr) return null;
  return list.find((f) => String(f.paiement?.payToken || "") === tokenStr) || null;
}

export async function getFacturePaiementPublic(token, sessionId = "") {
  if (USE_MOCK_JSON) {
    const list = await getFactures();
    return findByPayToken(list, token);
  }

  const query = sessionId ? `?session=${encodeURIComponent(sessionId)}` : "";
  const res = await fetch(
    `${API_BASE_URL}/public/paiement/${encodeURIComponent(token)}${query}`,
  );
  if (!res.ok) {
    if (res.status === 404) return null;
    throw new Error("Lien de paiement introuvable");
  }
  return enrichFacture(await res.json());
}

export async function confirmFacturePaiement(token, payload = {}) {
  if (USE_MOCK_JSON) {
    const list = await getFactures();
    const facture = findByPayToken(list, token);
    if (!facture) throw new Error("Facture introuvable");
    return updateFacture(facture.id, { ...facture, statut: "Payé" });
  }

  const res = await fetch(
    `${API_BASE_URL}/public/paiement/${encodeURIComponent(token)}/confirmer`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    },
  );
  if (!res.ok) {
    const error = await res
      .json()
      .catch(() => ({ message: "Paiement impossible" }));
    throw new Error(error.message || "Paiement impossible");
  }
  return enrichFacture(await res.json());
}

export async function startPaiementSession(token) {
  const res = await fetch(
    `${API_BASE_URL}/public/paiement/${encodeURIComponent(token)}/session`,
    { method: "POST" },
  );
  if (!res.ok) {
    const error = await res.json().catch(() => ({ message: "Passerelle indisponible" }));
    throw new Error(error.message || "Passerelle indisponible");
  }
  return res.json();
}

export async function encaisserFacture(id, payload) {
  if (USE_MOCK_JSON) {
    return updateFacture(id, { statut: "Payé" });
  }
  const res = await fetch(`${API_BASE_URL}/factures/${id}/encaissements`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      ...authHeaders(),
    },
    body: JSON.stringify(payload),
  });
  if (!res.ok) {
    const error = await res.json().catch(() => ({ message: "Encaissement impossible" }));
    throw new Error(error.message || "Encaissement impossible");
  }
  return res.json();
}

export async function getEncaissements(id) {
  if (USE_MOCK_JSON) return [];
  const res = await fetch(`${API_BASE_URL}/factures/${id}/encaissements`, {
    headers: authHeaders(),
  });
  if (!res.ok) {
    const error = await res.json().catch(() => ({ message: "Paiements indisponibles" }));
    throw new Error(error.message || "Paiements indisponibles");
  }
  return res.json();
}

/** @param {"valider"|"rejeter"} decision */
export async function decideEncaissement(id, encaissementId, decision) {
  const res = await fetch(
    `${API_BASE_URL}/factures/${id}/encaissements/${encaissementId}/${decision}`,
    { method: "POST", headers: authHeaders() },
  );
  if (!res.ok) {
    const error = await res.json().catch(() => ({ message: "Action impossible" }));
    throw new Error(error.message || "Action impossible");
  }
  return res.json();
}

export async function sendFactureLienPaiement(id, { to, clientName } = {}) {
  if (USE_MOCK_JSON) {
    const facture = await getFactureById(id);
    const lien = facture?.paiement?.lienPaiement;
    console.info("[facture:lien-paiement] envoi simulé", {
      to,
      clientName,
      facture: facture?.facture,
      lien,
    });
    return {
      sent: false,
      simulated: true,
      lienPaiement: lien || "",
    };
  }

  const res = await fetch(`${API_BASE_URL}/factures/${id}/lien-paiement`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      ...authHeaders(),
    },
    body: JSON.stringify({ to, clientName }),
  });
  if (!res.ok) {
    const error = await res
      .json()
      .catch(() => ({ message: "Envoi du lien impossible" }));
    throw new Error(error.message || "Envoi du lien impossible");
  }
  return res.json();
}

export async function getFactureRelances(id) {
  if (USE_MOCK_JSON) return [];
  const res = await fetch(`${API_BASE_URL}/factures/${id}/relances`, {
    headers: authHeaders(),
  });
  if (!res.ok) {
    const error = await res.json().catch(() => ({ message: "Historique des relances indisponible" }));
    throw new Error(error.message || "Historique des relances indisponible");
  }
  return res.json();
}

export async function sendFactureRelance(id, payload = {}) {
  if (USE_MOCK_JSON) {
    return {
      relance: {
        id: Date.now(),
        factureId: id,
        canal: payload.canal || "mail",
        destinataire: payload.to || "—",
        statut: "simulée",
        message: payload.message || "",
        createdAt: new Date().toISOString(),
      },
      delivery: { sent: false, simulated: true },
    };
  }
  const res = await fetch(`${API_BASE_URL}/factures/${id}/relances`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      ...authHeaders(),
    },
    body: JSON.stringify(payload),
  });
  if (!res.ok) {
    const error = await res.json().catch(() => ({ message: "Envoi de la relance impossible" }));
    throw new Error(error.message || "Envoi de la relance impossible");
  }
  return res.json();
}

export async function relancerFacturesEnRetard(payload = {}) {
  if (USE_MOCK_JSON) {
    return { totalEnRetard: 0, envoyeesCount: 0, dejaRelanceesAujourdhui: 0, sansEmail: 0, relances: [] };
  }
  const res = await fetch(`${API_BASE_URL}/factures/relancer-retards`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      ...authHeaders(),
    },
    body: JSON.stringify(payload),
  });
  if (!res.ok) {
    const error = await res.json().catch(() => ({ message: "Relance groupée impossible" }));
    throw new Error(error.message || "Relance groupée impossible");
  }
  return res.json();
}
