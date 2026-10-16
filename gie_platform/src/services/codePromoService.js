import { API_BASE_URL, USE_MOCK_JSON } from "./dataConfig";
import { MOCK_CODES_PROMO } from "../mocks/facturesMocks";
import { subsidiaryAwareHeaders } from "./subsidiaryContext";

const STORAGE_KEY = "gie_codes_promo";

function authHeaders() {
  return subsidiaryAwareHeaders();
}

function readLocal() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) return parsed;
    }
  } catch {
    /* ignore */
  }
  return MOCK_CODES_PROMO.map((item) => ({ ...item }));
}

function writeLocal(list) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(list));
}

/**
 * @returns {Promise<Array>}
 */
export async function getCodesPromo() {
  if (USE_MOCK_JSON) {
    try {
      const res = await fetch("/data/codes-promo.json");
      if (res.ok) {
        const base = await res.json();
        if (Array.isArray(base) && base.length) {
          const local = readLocal();
          const baseIds = new Set(base.map((b) => String(b.id)));
          const extras = local.filter((l) => !baseIds.has(String(l.id)));
          return [...extras, ...base];
        }
      }
    } catch {
      /* fallback */
    }
    return readLocal();
  }

  const res = await fetch(`${API_BASE_URL}/factures/codes-promo`, {
    headers: authHeaders(),
  });
  if (!res.ok) throw new Error("Erreur API codes promo");
  const data = await res.json();
  return Array.isArray(data) ? data : [];
}

/**
 * @param {object} payload
 * @returns {Promise<object>}
 */
export async function createCodePromo(payload) {
  if (USE_MOCK_JSON) {
    const list = readLocal();
    const next = {
      id: Date.now(),
      code: (payload.code || "").trim() || "—",
      description: payload.description || "",
      type: (payload.type || "").trim() || "%",
      valeur: (payload.valeur || "").trim() || "—",
      conditions: (payload.conditions || payload.minAchat || "").trim() || "—",
      cible: payload.cible || "",
      expireAt: (payload.expireAt || "").trim() || "—",
      utilisations: (payload.utilisations || payload.maxUses || "").trim() || "0/0",
      statut: payload.statut || "Actif",
    };
    writeLocal([next, ...list]);
    return next;
  }

  const res = await fetch(`${API_BASE_URL}/factures/codes-promo`, {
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
      .catch(() => ({ message: "Erreur création code promo" }));
    throw new Error(error.message || "Erreur création code promo");
  }

  return res.json();
}

/**
 * @param {number|string} id
 * @param {object} payload
 * @returns {Promise<object>}
 */
export async function updateCodePromo(id, payload) {
  if (USE_MOCK_JSON) {
    const list = readLocal();
    const idStr = String(id);
    const idx = list.findIndex((p) => String(p.id) === idStr);
    const next = {
      ...(idx >= 0 ? list[idx] : {}),
      ...payload,
      id: idx >= 0 ? list[idx].id : id,
      code: (payload.code || "").trim() || "—",
      type: (payload.type || "").trim() || "%",
      valeur: (payload.valeur || "").trim() || "—",
      conditions: (payload.conditions || payload.minAchat || "").trim() || "—",
      expireAt: (payload.expireAt || "").trim() || "—",
      utilisations:
        (payload.utilisations || payload.maxUses || "").trim() || "0/0",
      statut: payload.statut || "Actif",
    };
    if (idx >= 0) list[idx] = next;
    else list.unshift(next);
    writeLocal(list);
    return next;
  }

  const res = await fetch(`${API_BASE_URL}/factures/codes-promo/${id}`, {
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
      .catch(() => ({ message: "Erreur mise à jour code promo" }));
    throw new Error(error.message || "Erreur mise à jour code promo");
  }

  return res.json();
}

/**
 * @param {number|string} id
 */
export async function deleteCodePromo(id) {
  if (USE_MOCK_JSON) {
    writeLocal(readLocal().filter((p) => String(p.id) !== String(id)));
    return { id, deleted: true };
  }

  const res = await fetch(`${API_BASE_URL}/factures/codes-promo/${id}`, {
    method: "DELETE",
    headers: authHeaders(),
  });

  if (!res.ok) {
    const error = await res
      .json()
      .catch(() => ({ message: "Erreur suppression code promo" }));
    throw new Error(error.message || "Erreur suppression code promo");
  }

  return res.json();
}
