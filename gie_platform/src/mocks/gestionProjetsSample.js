/**
 * Compat : les écrans projets passent par `services/projetService`.
 * Conservé pour d’éventuels imports legacy.
 */
export { COVER_URLS } from "../services/projetService";

/** @deprecated Utiliser listProjects() / getProjectById() */
export const SAMPLE_PROJECTS = [];

/** @deprecated Utiliser getProjectById + buildKanbanBoard */
export function getProjectById() {
  return null;
}

/** @deprecated Utiliser getProjectById + buildKanbanBoard */
export function getKanbanBoard() {
  return null;
}
