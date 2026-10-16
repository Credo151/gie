export const REMUNERATION_ELEMENT_TYPES = [
  { value: "prime", label: "Prime" },
  { value: "indemnite", label: "Indemnité" },
  { value: "retenue", label: "Retenue" },
];

export const REMUNERATION_TYPE_LABELS = Object.fromEntries(
  REMUNERATION_ELEMENT_TYPES.map((t) => [t.value, t.label])
);

/**
 * Normalise les éléments de rémunération (ancien format primes / retenues inclus).
 * `soumis` : la prime ou l'indemnité entre dans le brut (cotisations et impôts) ;
 * sinon elle est versée en plus du net (ex. transport non imposable).
 */
export function normalizeElementsRemuneration(fin = {}) {
  if (Array.isArray(fin.elementsRemuneration)) {
    return fin.elementsRemuneration.map((e) => ({
      type: e.type,
      libelle: e.libelle ?? "",
      montant: e.montant ?? "",
      ...(e.type === "retenue" ? {} : { soumis: e.soumis !== false }),
    }));
  }
  const elements = [];
  if (fin.primes) {
    elements.push({ type: "prime", libelle: "", montant: String(fin.primes), soumis: true });
  }
  if (fin.retenues) {
    elements.push({ type: "retenue", libelle: "", montant: String(fin.retenues) });
  }
  return elements;
}

export function getElementsRemunerationForDisplay(fin = {}) {
  return normalizeElementsRemuneration(fin).filter(
    (e) => String(e.montant ?? "").trim() !== ""
  );
}
