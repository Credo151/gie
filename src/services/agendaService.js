export async function getAgendaEvents() {
  const res = await fetch("/data/agenda-events.json");
  if (!res.ok) {
    throw new Error("Impossible de charger les événements de l'agenda.");
  }
  return res.json();
}
