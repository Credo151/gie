import { USE_MOCK_JSON } from "./dataConfig";

/** Agenda — pas d'endpoint API pour l'instant : liste vide en mode API. */
export async function getAgendaEvents() {
  if (!USE_MOCK_JSON) return [];

  const res = await fetch("/data/agenda-events.json");
  if (!res.ok) {
    throw new Error("Impossible de charger les événements de l'agenda.");
  }
  return res.json();
}
