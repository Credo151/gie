const PRESENCES_URL = "/data/presences.json";
const STORAGE_KEY = "gie_rh_presences_created";

function readCreated() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

/**
 * @returns {Promise<Array>}
 */
export async function getPresences() {
  const res = await fetch(PRESENCES_URL);
  if (!res.ok) throw new Error("Impossible de charger les présences");
  const data = await res.json();
  const base = Array.isArray(data) ? data : [];
  const merged = [...base, ...readCreated()];
  return merged.sort((a, b) => {
    const da = new Date(a.date || 0).getTime();
    const db = new Date(b.date || 0).getTime();
    if (db !== da) return db - da;
    return String(a.fullName).localeCompare(String(b.fullName), "fr");
  });
}

/**
 * @param {string|number} id
 */
export async function getPresenceById(id) {
  const all = await getPresences();
  return all.find((p) => String(p.id) === String(id)) || null;
}

/** Nombre de demandes en attente (démo — badge « Consulter les demandes »). */
export const PRESENCE_DEMANDES_COUNT = 6;
