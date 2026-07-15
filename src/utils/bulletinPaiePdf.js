import { jsPDF } from "jspdf";
import { formatMontantFcfa } from "../services/paieService";

/**
 * Télécharge un PDF récapitulatif du bulletin de paie.
 * @param {object} bulletin
 */
export function downloadBulletinPaiePdf(bulletin) {
  if (!bulletin) return;

  const doc = new jsPDF({ unit: "mm", format: "a4" });
  const margin = 18;
  let y = margin;

  const line = (text, size = 10, bold = false) => {
    doc.setFont("helvetica", bold ? "bold" : "normal");
    doc.setFontSize(size);
    const lines = doc.splitTextToSize(String(text), 180);
    doc.text(lines, margin, y);
    y += lines.length * (size * 0.45) + 2;
    if (y > 270) {
      doc.addPage();
      y = margin;
    }
  };

  line("K-POLYGONE MULTINATIONAL", 12, true);
  line("BULLETIN DE PAIE", 14, true);
  y += 2;

  line(`Période : ${bulletin.periodeLabel ?? "—"}`, 10);
  line(`Matricule : ${bulletin.matricule ?? "—"}`, 10);
  line(`Employé : ${bulletin.fullName ?? "—"}`, 10, true);
  line(`Poste : ${bulletin.poste ?? "—"}`, 10);
  line(`Département : ${bulletin.departement ?? "—"}`, 10);
  line(`Statut : ${bulletin.statut ?? "—"}`, 10);
  if (bulletin.datePaiement) {
    line(`Date de paiement : ${bulletin.datePaiement}`, 10);
  }
  y += 4;

  line("Détail de rémunération", 11, true);
  line(`Salaire brut : ${formatMontantFcfa(bulletin.salaireBrut)}`, 10);
  line(`Retenues : ${formatMontantFcfa(bulletin.retenues)}`, 10);
  line(`Net à payer : ${formatMontantFcfa(bulletin.netAPayer)}`, 11, true);

  const safeName = String(bulletin.fullName || "employe")
    .replace(/[^\w\s-]/g, "")
    .trim()
    .replace(/\s+/g, "_");
  const periode = String(bulletin.periodeLabel || "bulletin").replace(/\s+/g, "_");
  doc.save(`bulletin_${safeName}_${periode}.pdf`);
}
