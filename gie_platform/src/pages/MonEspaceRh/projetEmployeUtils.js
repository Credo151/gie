export const PROJECT_STATUS_CLASS = {
  Actif: "bg-emerald-50 text-emerald-700",
  "En attente": "bg-amber-50 text-amber-800",
  Terminé: "bg-slate-100 text-slate-600",
};

export function formatProjectDate(value) {
  if (!value) return "—";
  const d = new Date(`${value}T00:00:00`);
  if (Number.isNaN(d.getTime())) return value;
  return d.toLocaleDateString("fr-FR", { day: "2-digit", month: "short", year: "numeric" });
}
