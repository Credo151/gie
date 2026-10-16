export const MAX_DOCUMENT_BYTES = 5 * 1024 * 1024;
export const MAX_FILES_PER_UPLOAD = 5;
const MAX_FILE_NAME_LENGTH = 150;

/** Formats acceptés pour les documents RH, avec leur signature binaire. */
const ALLOWED_DOCUMENT_TYPES = {
  "application/pdf": {
    label: "PDF",
    extensions: ["pdf"],
    magic: [[0x25, 0x50, 0x44, 0x46, 0x2d]],
  },
  "image/jpeg": {
    label: "JPG",
    extensions: ["jpg", "jpeg"],
    magic: [[0xff, 0xd8, 0xff]],
  },
  "image/png": {
    label: "PNG",
    extensions: ["png"],
    magic: [[0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]],
  },
};

export const ALLOWED_DOCUMENT_LABEL = Object.values(ALLOWED_DOCUMENT_TYPES)
  .map((t) => t.label)
  .join(", ");

const DATA_URL_PATTERN = /^data:([a-z0-9.+/-]+);base64,([a-z0-9+/=\s]*)$/i;

function httpError(status, message) {
  const err = new Error(message);
  err.status = status;
  return err;
}

function decodedByteLength(base64) {
  const clean = base64.replace(/\s/g, "");
  const padding = clean.endsWith("==") ? 2 : clean.endsWith("=") ? 1 : 0;
  return Math.floor((clean.length * 3) / 4) - padding;
}

function matchesMagic(base64, signatures) {
  const head = Buffer.from(base64.replace(/\s/g, "").slice(0, 24), "base64");
  return signatures.some((sig) => sig.every((byte, i) => head[i] === byte));
}

function isHttpsUrl(value) {
  try {
    return new URL(value).protocol === "https:";
  } catch {
    return false;
  }
}

export function sanitizeFileName(raw) {
  const name = String(raw || "")
    .replace(/[\\/]/g, "_")
    // eslint-disable-next-line no-control-regex
    .replace(/[\u0000-\u001f\u007f<>:"|?*]/g, "")
    .replace(/^\.+/, "")
    .trim()
    .slice(0, MAX_FILE_NAME_LENGTH);
  return name;
}

/**
 * Valide un document envoyé : data URL (PDF / JPG / PNG, 5 Mo max, contenu
 * vérifié) ou lien https. Tout autre schéma (javascript:, http:, data:text/html…)
 * est refusé.
 * @returns {{ url: string, mimeType: string, size: number | null }}
 */
export function validateDocumentSource(rawUrl, { declaredType, fileName } = {}) {
  const url = String(rawUrl || "").trim();
  if (!url) throw httpError(400, "Fichier requis");

  if (isHttpsUrl(url)) {
    const mimeType = ALLOWED_DOCUMENT_TYPES[declaredType]
      ? declaredType
      : "application/pdf";
    return { url, mimeType, size: null };
  }

  const match = DATA_URL_PATTERN.exec(url);
  if (!match) {
    throw httpError(400, "Lien de fichier invalide : seuls les fichiers envoyés ou les liens https sont acceptés");
  }

  const mimeType = match[1].toLowerCase();
  const payload = match[2];
  const spec = ALLOWED_DOCUMENT_TYPES[mimeType];
  if (!spec) {
    throw httpError(415, `Format non accepté. Formats autorisés : ${ALLOWED_DOCUMENT_LABEL}`);
  }
  if (declaredType && String(declaredType).toLowerCase() !== mimeType) {
    throw httpError(415, "Le type déclaré ne correspond pas au contenu du fichier");
  }

  const size = decodedByteLength(payload);
  if (size <= 0) throw httpError(400, "Fichier vide");
  if (size > MAX_DOCUMENT_BYTES) {
    throw httpError(413, `Fichier trop volumineux (maximum ${MAX_DOCUMENT_BYTES / (1024 * 1024)} Mo)`);
  }
  if (!matchesMagic(payload, spec.magic)) {
    throw httpError(415, "Le contenu du fichier ne correspond pas à son format");
  }

  if (fileName) {
    const ext = String(fileName).split(".").pop()?.toLowerCase();
    if (ext && ext !== String(fileName).toLowerCase() && !spec.extensions.includes(ext)) {
      throw httpError(415, "L'extension du fichier ne correspond pas à son format");
    }
  }

  return { url: url.replace(/\s/g, ""), mimeType, size };
}

/** Pour l'affichage : neutralise un lien stocké qui ne serait pas sûr. */
export function safeStoredUrl(rawUrl) {
  const url = String(rawUrl || "").trim();
  if (!url) return "";
  if (isHttpsUrl(url)) return url;
  const head = /^data:([a-z0-9.+/-]+);base64,/i.exec(url);
  if (head && ALLOWED_DOCUMENT_TYPES[head[1].toLowerCase()]) return url;
  return "";
}
