import React, { useMemo, useState } from "react";
import SurfaceModal from "../../ui/SurfaceModal";
import RhSelect from "../../ui/RhSelect";

const DEFAULT_LIGNES = [
  { id: "cpn", label: "CP N", acquis: 4, poses: 2, solde: 2 },
  { id: "cpn1", label: "CP N-1", acquis: 0, poses: 0, solde: 0 },
  { id: "rtt", label: "RTT", acquis: 0.5, poses: 0.5, solde: 0 },
];

const MOIS_FR = [
  "Janvier",
  "Février",
  "Mars",
  "Avril",
  "Mai",
  "Juin",
  "Juillet",
  "Août",
  "Septembre",
  "Octobre",
  "Novembre",
  "Décembre",
];

function buildMonthOptions() {
  const now = new Date();
  const options = [];
  for (let i = 0; i < 24; i += 1) {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
    const value = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
    const label = `${MOIS_FR[d.getMonth()]} ${d.getFullYear()}`;
    options.push({ value, label });
  }
  if (!options.some((o) => o.value === "2025-02")) {
    options.push({ value: "2025-02", label: "Février 2025" });
    options.sort((a, b) => b.value.localeCompare(a.value));
  }
  return options;
}

function formatNum(n) {
  return Number.isInteger(n) ? String(n) : String(n);
}

/**
 * Modale aperçu du solde de congés (Figma).
 */
export default function CongeSoldeModal({ open, onClose, conge }) {
  const monthOptions = useMemo(() => buildMonthOptions(), []);
  const [periode, setPeriode] = useState(
    monthOptions.find((o) => o.value === "2025-02")?.value || monthOptions[0]?.value || ""
  );

  const lignes = conge?.soldeConges?.lignes || DEFAULT_LIGNES;

  if (!open) return null;

  return (
    <SurfaceModal
      open={open}
      onClose={onClose}
      className="rh-conge-solde-modal"
      ariaLabel="Solde de congés"
    >
      <header className="rh-conge-solde-modal__header">
        <h3 className="rh-conge-solde-modal__title">Solde de congés</h3>
        <div className="rh-conge-solde-modal__header-actions">
          <div className="rh-conge-solde-modal__filter">
            <span className="rh-conge-solde-modal__filter-label">Situation à fin :</span>
            <RhSelect
              id="rh-conge-solde-periode"
              value={periode}
              onChange={setPeriode}
              options={monthOptions}
              placeholder="Sélectionner"
            />
          </div>
          <button type="button" className="products-modal-close" onClick={onClose} aria-label="Fermer">
            ✕
          </button>
        </div>
      </header>

      <div className="rh-conge-solde-modal__table-wrap">
        <table className="rh-conge-solde-modal__table">
          <thead>
            <tr>
              <th scope="col" className="rh-conge-solde-modal__th rh-conge-solde-modal__th--label" />
              <th scope="col" className="rh-conge-solde-modal__th">
                Acquis
              </th>
              <th scope="col" className="rh-conge-solde-modal__th">
                Posés
              </th>
              <th scope="col" className="rh-conge-solde-modal__th">
                Solde estimé
              </th>
            </tr>
          </thead>
          <tbody>
            {lignes.map((row) => (
              <tr key={row.id}>
                <th scope="row" className="rh-conge-solde-modal__row-label">
                  {row.label}
                </th>
                <td className="rh-conge-solde-modal__cell">{formatNum(row.acquis)}</td>
                <td className="rh-conge-solde-modal__cell">{formatNum(row.poses)}</td>
                <td className="rh-conge-solde-modal__cell rh-conge-solde-modal__cell--solde">
                  {formatNum(row.solde)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </SurfaceModal>
  );
}
