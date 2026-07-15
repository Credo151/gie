import React from "react";

export function InvoiceLinesTable({
  columns,
  rows,
  productRowConfig,
  onChangeRow,
  onRemoveRow,
}) {
  const cfg = productRowConfig || {};

  return (
    <div className="nouvelle-facture-table-wrap">
      <table className="nouvelle-facture-table">
        <thead>
          <tr>
            {columns?.map((col, i) => (
              <th key={i}>{col}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.id}>
              <td>
                <input
                  placeholder={cfg.nomPlaceholder}
                  value={row.nom}
                  onChange={(e) => onChangeRow(row.id, "nom", e.target.value)}
                />
              </td>
              <td>
                <input
                  type="text"
                  inputMode="decimal"
                  placeholder={cfg.prixUnitairePlaceholder}
                  value={row.prixUnitaire}
                  onChange={(e) => onChangeRow(row.id, "prixUnitaire", e.target.value)}
                />
              </td>
              <td>
                <input
                  type="text"
                  inputMode="decimal"
                  placeholder={cfg.quantitePlaceholder}
                  value={row.quantite}
                  onChange={(e) => onChangeRow(row.id, "quantite", e.target.value)}
                />
              </td>
              <td>
                <input
                  type="text"
                  inputMode="decimal"
                  placeholder={cfg.tvaPlaceholder}
                  value={row.tva}
                  onChange={(e) => onChangeRow(row.id, "tva", e.target.value)}
                />
              </td>
              <td>
                <input
                  className="nouvelle-facture-montant--computed"
                  readOnly
                  tabIndex={-1}
                  title="Montant HT = Prix unitaire × Quantité"
                  value={row.montantHT}
                />
              </td>
              <td>
                <button
                  type="button"
                  className="nouvelle-facture-remove-btn"
                  onClick={() => onRemoveRow(row.id)}
                  aria-label="Supprimer la ligne"
                >
                  ✕
                </button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
