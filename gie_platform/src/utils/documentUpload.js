/** Mêmes limites que l'API (gie_api/src/utils/fileUpload.js). */
export const MAX_DOCUMENT_MB = 5;
export const MAX_DOCUMENT_BYTES = MAX_DOCUMENT_MB * 1024 * 1024;
export const MAX_FILES_PER_UPLOAD = 5;

const ALLOWED = {
  "application/pdf": ["pdf"],
  "image/jpeg": ["jpg", "jpeg"],
  "image/png": ["png"],
};

/** Valeur pour l'attribut `accept` des champs fichier. */
export const DOCUMENT_ACCEPT = ".pdf,.jpg,.jpeg,.png,application/pdf,image/jpeg,image/png";
export const DOCUMENT_FORMATS_LABEL = "PDF, JPG ou PNG";

function extensionOf(name) {
  const parts = String(name || "").toLowerCase().split(".");
  return parts.length > 1 ? parts.pop() : "";
}

/** Message d'erreur si le fichier est refusé, sinon null. */
export function documentFileProblem(file) {
  if (!file) return "Aucun fichier sélectionné";
  const ext = extensionOf(file.name);
  const type = String(file.type || "").toLowerCase();
  const allowedExt = ALLOWED[type];
  if (!allowedExt || (ext && !allowedExt.includes(ext))) {
    return `« ${file.name} » : format non accepté (${DOCUMENT_FORMATS_LABEL} uniquement)`;
  }
  if (file.size === 0) return `« ${file.name} » est vide`;
  if (file.size > MAX_DOCUMENT_BYTES) {
    return `« ${file.name} » dépasse ${MAX_DOCUMENT_MB} Mo`;
  }
  return null;
}

/** Lit un justificatif accepté en data URL, prêt à être envoyé à l'API. */
export function readDocumentDataUrl(file) {
  const problem = documentFileProblem(file);
  if (problem) return Promise.reject(new Error(problem));
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const url = typeof reader.result === "string" ? reader.result : "";
      if (!url) {
        reject(new Error("Impossible de lire le fichier"));
        return;
      }
      resolve({
        filename: file.name,
        url,
        mimeType: file.type,
      });
    };
    reader.onerror = () => reject(new Error("Impossible de lire le fichier"));
    reader.readAsDataURL(file);
  });
}

/** Lève une erreur lisible si un des fichiers est refusé. */
export function assertDocumentFiles(files) {
  const list = Array.from(files || []);
  if (list.length > MAX_FILES_PER_UPLOAD) {
    throw new Error(`${MAX_FILES_PER_UPLOAD} fichiers maximum par envoi`);
  }
  for (const file of list) {
    const problem = documentFileProblem(file);
    if (problem) throw new Error(problem);
  }
}
