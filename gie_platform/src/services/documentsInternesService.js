import * as documents from "./documentsRhService";

const BASE = { base: "/administrations/documents" };

export function getDossiers(options = {}) {
  return documents.getDossiers({ ...options, ...BASE });
}

export function getDossierById(id) {
  return documents.getDossierById(id, BASE);
}

export function getFichiersByDossierId(dossierId) {
  return documents.getFichiersByDossierId(dossierId, BASE);
}

export function createDossier(nom, parentId = null) {
  return documents.createDossier(nom, parentId, BASE);
}

export function renameDossier(id, nom) {
  return documents.renameDossier(id, nom, BASE);
}

export function deleteDossier(id) {
  return documents.deleteDossier(id, BASE);
}

export function moveDossierContent(sourceId, targetId) {
  return documents.moveDossierContent(sourceId, targetId, BASE);
}

export function uploadFichiers(dossierId, files) {
  return documents.uploadFichiers(dossierId, files, BASE);
}

export function moveFichiers(dossierId, ids, targetDossierId) {
  return documents.moveFichiers(dossierId, ids, targetDossierId, BASE);
}

export function deleteFichier(dossierId, id) {
  return documents.deleteFichier(dossierId, id, BASE);
}

export function renameFichier(dossierId, id, nom) {
  return documents.renameFichier(dossierId, id, nom, BASE);
}

export function archiverDossier(dossierId) {
  return documents.archiverDossier(dossierId, BASE);
}

export function archiverFichiers(dossierId, ids) {
  return documents.archiverFichiers(dossierId, ids, BASE);
}
