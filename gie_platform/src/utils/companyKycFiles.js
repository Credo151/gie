import {
 COMPANY_KYC_DOCUMENT_TYPES,
 KYC_ACCEPT,
 KYC_MAX_FILE_BYTES,
} from "../constants/companyKycDocuments";

const ACCEPT_SET = new Set(
 KYC_ACCEPT.split(",").map((s) => s.trim().toLowerCase()),
);

function readAsDataUrl(file) {
 return new Promise((resolve, reject) => {
 const reader = new FileReader();
 reader.onload = () => resolve(String(reader.result || ""));
 reader.onerror = () => reject(new Error("Lecture du fichier impossible"));
 reader.readAsDataURL(file);
 });
}

/**
 * Valide et convertit un fichier en entrée KYC sérialisable (JSON / API).
 * @param {File} file
 * @param {string} docKey
 */
export async function fileToKycDocument(file, docKey) {
 if (!file) throw new Error("Aucun fichier sélectionné");
 const mime = String(file.type || "").toLowerCase();
 if (mime && !ACCEPT_SET.has(mime)) {
 throw new Error("Formats acceptés : PDF, JPG, PNG, WEBP.");
 }
 if (file.size > KYC_MAX_FILE_BYTES) {
 throw new Error("Chaque fichier doit faire 2 Mo maximum.");
 }

 const typeMeta = COMPANY_KYC_DOCUMENT_TYPES.find((t) => t.key === docKey);
 const dataUrl = await readAsDataUrl(file);

 return {
 key: docKey,
 label: typeMeta?.label || docKey,
 fileName: file.name,
 mimeType: mime || "application/octet-stream",
 size: file.size,
 uploadedAt: new Date().toISOString(),
 dataUrl,
 };
}

/** Payload API sans File natif (déjà sérialisé). */
export function serializeKycDocuments(documents = {}) {
 const out = {};
 for (const [key, value] of Object.entries(documents)) {
 if (!value?.fileName) continue;
 out[key] = {
 key: value.key || key,
 label: value.label || key,
 fileName: value.fileName,
 mimeType: value.mimeType || "",
 size: Number(value.size) || 0,
 uploadedAt: value.uploadedAt || "",
 dataUrl: value.dataUrl || "",
 };
 }
 return out;
}

export function formatKycFileSize(bytes) {
 const n = Number(bytes) || 0;
 if (n < 1024) return `${n} o`;
 if (n < 1024 * 1024) return `${Math.round(n / 1024)} Ko`;
 return `${(n / (1024 * 1024)).toFixed(1)} Mo`;
}
