import { jsPDF } from "jspdf";
import { formatLineMontantHTDisplay, computeInvoiceTotals, parseAmountFr } from "./invoiceAmounts";

/**
 * Génère et télécharge un PDF de facture (aperçu texte).
 * @param {Object} facture — enregistrement fusionné (liste + détail + lignes)
 * @param {Object|null} client — client optionnel (email, téléphone)
 */
export function downloadInvoicePdf(facture, client = null) {
  const doc = new jsPDF({ unit: "mm", format: "a4" });
  const margin = 18;
  let y = margin;

  const line = (text, size = 10, bold = false) => {
    doc.setFont("helvetica", bold ? "bold" : "normal");
    doc.setFontSize(size);
    const lines = doc.splitTextToSize(text, 180);
    doc.text(lines, margin, y);
    y += lines.length * (size * 0.45) + 2;
    if (y > 270) {
      doc.addPage();
      y = margin;
    }
  };

  line("K-POLYGONE MULTINATIONAL", 12, true);
  line("FACTURE", 14, true);
  line(`N° facture : ${facture.facture ?? "—"}`, 10);
  line(`Référence interne : ${facture.nom ?? "—"}`, 10);
  line(`Date : ${facture.date ?? "—"}`, 10);
  line(`Statut : ${facture.statut ?? "—"}`, 10);
  y += 4;

  line("Client", 11, true);
  line(`Nom : ${facture.client ?? "—"}`, 10);
  if (client?.email) line(`E-mail : ${client.email}`, 10);
  if (client?.telephone) line(`Téléphone : ${client.telephone}`, 10);
  if (facture.description) {
    y += 2;
    line("Note / description", 11, true);
    line(facture.description, 9);
  }

  y += 4;
  line("Détail des lignes", 11, true);

  const lignes = Array.isArray(facture.lignes) ? facture.lignes : [];
  if (lignes.length === 0) {
    line("Aucune ligne produit.", 9);
  } else {
    lignes.forEach((row, idx) => {
      const ht =
        row.montantHT != null && String(row.montantHT).trim() !== ""
          ? String(row.montantHT)
          : formatLineMontantHTDisplay(row);
      const parts = [
        `${idx + 1}. ${row.nom || "—"}`,
        `Qté ${row.quantite ?? "—"}`,
        `PU ${row.prixUnitaire ?? row.prix ?? "—"}`,
        `TVA ${row.tva ?? row.taxe ?? "—"}%`,
        `HT ${ht || "—"}`,
      ];
      line(parts.join(" · "), 9);
    });
  }

  const rabaisStr = facture.rabaisFcfa != null ? String(facture.rabaisFcfa) : "";
  const { totalHT, montantTVA, montantTTC } = computeInvoiceTotals(lignes, rabaisStr);
  y += 4;
  line(`Total HT : ${Math.round(totalHT)}`, 10);
  line(`Montant TVA : ${Math.round(montantTVA)}`, 10);
  if (parseAmountFr(rabaisStr) > 0) {
    line(`Rabais : ${Math.round(parseAmountFr(rabaisStr))}`, 10);
  }
  line(`Montant TTC : ${Math.round(montantTTC)} FCFA`, 11, true);

  const name = String(facture.facture ?? facture.id ?? "facture").replace(/\s+/g, "-");
  doc.save(`facture-${name}.pdf`);
}
