/**
 * Périmètre choisi par le staff plateforme (super-admin) dans la topbar :
 * un groupe et l'une de ses filiales, tels que définis dans Quitus
 * (Groupe → Filiale → Société). Conservé pour la durée de l'onglet.
 */
const STORAGE_KEY = "gie_admin_scope";
export const ADMIN_SCOPE_EVENT = "gie:admin-scope-changed";

const EMPTY = Object.freeze({
  groupId: "",
  groupName: "",
  filialeCode: "",
  filialeName: "",
});

let cacheRaw = null;
let cacheValue = EMPTY;

function notify() {
  window.dispatchEvent(new CustomEvent(ADMIN_SCOPE_EVENT));
}

function normalize(parsed) {
  const groupId = String(parsed?.groupId || "").trim();
  if (!groupId) return EMPTY;
  const filialeCode = String(parsed?.filialeCode || "").trim();
  return {
    groupId,
    groupName: String(parsed?.groupName || ""),
    filialeCode,
    filialeName: filialeCode ? String(parsed?.filialeName || "") : "",
  };
}

/** Instantané stable (même référence tant que rien ne change). */
export function getAdminScope() {
  let raw = null;
  try {
    raw = sessionStorage.getItem(STORAGE_KEY);
  } catch {
    return EMPTY;
  }
  if (raw === cacheRaw) return cacheValue;
  cacheRaw = raw;
  try {
    cacheValue = raw ? normalize(JSON.parse(raw)) : EMPTY;
  } catch {
    cacheValue = EMPTY;
  }
  return cacheValue;
}

function save(value) {
  try {
    if (!value.groupId) sessionStorage.removeItem(STORAGE_KEY);
    else sessionStorage.setItem(STORAGE_KEY, JSON.stringify(value));
  } catch {
    /* stockage indisponible */
  }
  notify();
}

/**
 * Définit groupe + filiale d'un coup.
 * @param {{ id: string, name: string } | null} group
 * @param {{ code: string, name: string } | null} [filiale]
 */
export function setAdminScope(group, filiale = null) {
  if (!group?.id) {
    save(EMPTY);
    return;
  }
  save({
    groupId: String(group.id),
    groupName: String(group.name || ""),
    filialeCode: filiale?.code ? String(filiale.code) : "",
    filialeName: filiale?.code ? String(filiale.name || "") : "",
  });
}

/** Change de filiale dans le groupe courant. */
export function setAdminFiliale(filiale) {
  const current = getAdminScope();
  if (!current.groupId) return;
  save({
    ...current,
    filialeCode: filiale?.code ? String(filiale.code) : "",
    filialeName: filiale?.code ? String(filiale.name || "") : "",
  });
}

export function clearAdminScope() {
  save(EMPTY);
}

/** Abonnement compatible useSyncExternalStore. */
export function subscribeAdminScope(listener) {
  const onStorage = (event) => {
    if (event.key === null || event.key === STORAGE_KEY) listener();
  };
  window.addEventListener(ADMIN_SCOPE_EVENT, listener);
  window.addEventListener("storage", onStorage);
  return () => {
    window.removeEventListener(ADMIN_SCOPE_EVENT, listener);
    window.removeEventListener("storage", onStorage);
  };
}
