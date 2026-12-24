import React from "react";

function formatDateFr(iso) {
  if (!iso) return "";
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? String(iso) : d.toLocaleDateString("fr-FR");
}

function libelleExercice(exercice) {
  const base =
    String(exercice.label || "").trim() ||
    `${formatDateFr(exercice.starts_on)} – ${formatDateFr(exercice.ends_on)}`;
  return exercice.status === "open" ? base : `${base} (clôturé)`;
}

/**
 * Choix de l'exercice Quitus, affiché seulement à partir de 2 exercices.
 * `valeur` vide = exercice en cours ; `exerciceAffiche` = celui renvoyé par Quitus.
 * @param {{ exercices: Array<object>, valeur: string, exerciceAffiche?: string, onChange: (id: string) => void, disabled?: boolean }} props
 */
export default function ExerciceQuitusSelect({ exercices, valeur, exerciceAffiche, onChange, disabled }) {
  if (!Array.isArray(exercices) || exercices.length < 2) return null;
  return (
    <label className="compta-exercice-select">
      <span>Exercice</span>
      <select
        value={valeur || exerciceAffiche || ""}
        onChange={(e) => onChange(e.target.value)}
        disabled={disabled}
      >
        {!valeur && !exerciceAffiche ? <option value="">Exercice en cours</option> : null}
        {exercices.map((exercice) => (
          <option key={exercice.id} value={String(exercice.id)}>
            {libelleExercice(exercice)}
          </option>
        ))}
      </select>
    </label>
  );
}
