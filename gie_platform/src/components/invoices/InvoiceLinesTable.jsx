import React from "react";

function resolveSelectedTaxId(row, taxOptions) {
  if (row.taxId && taxOptions.some((t) => t.id === row.taxId)) {
    return row.taxId;
  }
  const rate = String(row.tva ?? "").trim();
  const byRate = taxOptions.find((t) => String(t.taux) === rate);
  return byRate?.id || "";
}

const PRODUITS_LIST_ID = "nouvelle-facture-produits";

export function InvoiceLinesTable({
  columns,
  rows,
  productRowConfig,
  taxOptions = [],
  produits = [],
  onChangeRow,
  onChangeRowTax,
  onSelectProduit,
  onRemoveRow,
}) {
  const cfg = productRowConfig || {};
  const hasTaxes = taxOptions.length > 0;
  const hasProduits = produits.length > 0 && Boolean(onSelectProduit);

  const handleNomChange = (row, value) => {
    const produit = hasProduits
      ? produits.find((p) => p.name.trim().toLowerCase() === value.trim().toLowerCase())
      : null;
    if (produit) onSelectProduit(row.id, produit);
    else onChangeRow(row.id, "nom", value);
  };

  return (
    <div className="nouvelle-facture-table-wrap">
      {hasProduits ? (
        <datalist id={PRODUITS_LIST_ID}>
          {produits.map((p) => (
            <option key={p.id} value={p.name}>
              {[p.sku, p.price].filter(Boolean).join(" · ")}
            </option>
          ))}
        </datalist>
      ) : null}
      <table className="nouvelle-facture-table">
        <thead>
          <tr>
            {columns?.map((col, i) => (
              <th key={i}>{col}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => {
            const selectedTaxId = resolveSelectedTaxId(row, taxOptions);
            return (
              <tr key={row.id}>
                <td>
                  <input
                    placeholder={cfg.nomPlaceholder}
                    value={row.nom}
                    list={hasProduits ? PRODUITS_LIST_ID : undefined}
                    title={row.produitId ? "Article du catalogue produits" : undefined}
                    onChange={(e) => handleNomChange(row, e.target.value)}
                  />
                </td>
                <td>
                  <input
                    type="text"
                    inputMode="decimal"
                    placeholder={cfg.prixUnitairePlaceholder}
                    value={row.prixUnitaire}
                    onChange={(e) =>
                      onChangeRow(row.id, "prixUnitaire", e.target.value)
                    }
                  />
                </td>
                <td>
                  <input
                    type="text"
                    inputMode="decimal"
                    placeholder={cfg.quantitePlaceholder}
                    value={row.quantite}
                    onChange={(e) =>
                      onChangeRow(row.id, "quantite", e.target.value)
                    }
                  />
                </td>
                <td>
                  {hasTaxes ? (
                    <select
                      className="nouvelle-facture-tax-select"
                      value={selectedTaxId}
                      onChange={(e) => {
                        const tax = taxOptions.find((t) => t.id === e.target.value);
                        onChangeRowTax?.(row.id, tax || null);
                      }}
                      aria-label="Taxe"
                      title="Taxe définie dans Configurations fiscales"
                    >
                      {!selectedTaxId ? (
                        <option value="" disabled>
                          Choisir…
                        </option>
                      ) : null}
                      {taxOptions.map((tax) => (
                        <option key={tax.id} value={tax.id}>
                          {tax.nom} ({tax.taux} %)
                        </option>
                      ))}
                    </select>
                  ) : (
                    <input
                      className="nouvelle-facture-montant--computed"
                      readOnly
                      tabIndex={-1}
                      value="0 %"
                      title="Aucune taxe active — configurez-les dans Paramètres → Configurations fiscales"
                    />
                  )}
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
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
