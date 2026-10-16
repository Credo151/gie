import { jsPDF } from "jspdf";
import { getFiscalConfig } from "../services/fiscalConfigService";
import { buildPayslip, currencyLabel, formatMoney, payslipAmount } from "./payroll";

const MARGIN = 12;
const PAGE_BOTTOM = 282;
const COLUMNS = [
  { label: "Désignation", width: 62, align: "left" },
  { label: "Base", width: 24 },
  { label: "Taux", width: 16 },
  { label: "Gain", width: 22 },
  { label: "Retenue", width: 22 },
  { label: "Taux", width: 16 },
  { label: "Montant", width: 24 },
];
const TABLE_WIDTH = COLUMNS.reduce((total, c) => total + c.width, 0);
const ROW_HEIGHT = 5.6;

/** Helvetica (jsPDF) ne sait pas dessiner les espaces insécables de toLocaleString("fr-FR"). */
const pdfText = (value) => String(value ?? "").replace(/[\u00A0\u202F]/g, " ");

/**
 * Télécharge le bulletin de paie en PDF (même tableau que l'aperçu).
 * @param {object} bulletin
 */
export function downloadBulletinPaiePdf(bulletin) {
  if (!bulletin) return;

  const payslip = buildPayslip(bulletin);
  const { devise, decimales } = payslip;
  const doc = new jsPDF({ unit: "mm", format: "a4" });
  let y = MARGIN;

  const setFont = (size, bold = false, color = [17, 24, 39]) => {
    doc.setFont("helvetica", bold ? "bold" : "normal");
    doc.setFontSize(size);
    doc.setTextColor(...color);
  };

  const ensureSpace = (height, onNewPage) => {
    if (y + height <= PAGE_BOTTOM) return;
    doc.addPage();
    y = MARGIN;
    onNewPage?.();
  };

  const drawHeader = () => {
    doc.setFillColor(249, 220, 133);
    doc.rect(MARGIN, y, TABLE_WIDTH, ROW_HEIGHT * 2, "F");
    setFont(7.5, true);
    const half = MARGIN + COLUMNS[0].width + COLUMNS[1].width;
    const salarieWidth = COLUMNS[2].width + COLUMNS[3].width + COLUMNS[4].width;
    doc.text("Part salarié", half + salarieWidth / 2, y + 3.8, { align: "center" });
    doc.text("Part employeur", half + salarieWidth + (COLUMNS[5].width + COLUMNS[6].width) / 2, y + 3.8, {
      align: "center",
    });
    let x = MARGIN;
    COLUMNS.forEach((col, index) => {
      const rowY = index < 2 ? y + 6.6 : y + ROW_HEIGHT + 3.8;
      doc.text(col.label, index === 0 ? x + 2 : x + col.width / 2, rowY, {
        align: index === 0 ? "left" : "center",
      });
      x += col.width;
    });
    y += ROW_HEIGHT * 2;
  };

  setFont(15, true, [183, 101, 20]);
  doc.text("BULLETIN DE PAIE", MARGIN, y + 5);
  y += 12;

  setFont(9);
  const infos = [
    ["Employé", bulletin.fullName],
    ["Période", bulletin.periodeLabel],
    ["Matricule", bulletin.matricule],
    ["Date de paiement", bulletin.datePaiement],
    ["Fonction", bulletin.poste],
    ["Monnaie", currencyLabel(devise)],
    ["Département", bulletin.departement],
    ["Statut", bulletin.statut],
  ];
  infos.forEach(([label, value], index) => {
    const x = index % 2 === 0 ? MARGIN : MARGIN + TABLE_WIDTH / 2;
    const rowY = y + Math.floor(index / 2) * 5;
    setFont(9, true);
    doc.text(`${label} :`, x, rowY);
    setFont(9);
    doc.text(pdfText(value || "—"), x + 32, rowY);
  });
  y += Math.ceil(infos.length / 2) * 5 + 4;

  drawHeader();

  payslip.rows.forEach((row) => {
    ensureSpace(ROW_HEIGHT, drawHeader);
    if (row.kind === "group") {
      setFont(7.5, true, [183, 101, 20]);
      doc.text(pdfText(row.label.toUpperCase()), MARGIN + 2, y + 4.2);
      y += ROW_HEIGHT;
      return;
    }
    if (row.kind === "subtotal" || row.kind === "total") {
      const shade = row.kind === "total" ? 235 : 245;
      doc.setFillColor(shade, shade, shade);
      doc.rect(MARGIN, y, TABLE_WIDTH, ROW_HEIGHT, "F");
    }
    const isDetail = row.kind === "detail";
    setFont(isDetail ? 7 : 8, row.kind !== "line" && !isDetail, isDetail ? [100, 100, 100] : [17, 24, 39]);
    const cells = [
      row.label,
      payslipAmount(row.base, decimales),
      row.taux || "",
      payslipAmount(row.gain, decimales),
      payslipAmount(row.retenue, decimales),
      row.tauxPatronal || "",
      payslipAmount(row.montantPatronal, decimales),
    ];
    let x = MARGIN;
    cells.forEach((cell, index) => {
      const col = COLUMNS[index];
      if (index === 0) {
        const label = doc.splitTextToSize(pdfText(cell), col.width - (isDetail ? 8 : 4))[0] || "";
        doc.text(label, x + (isDetail ? 6 : 2), y + 4);
      } else if (cell) {
        doc.text(pdfText(cell), x + col.width - 2, y + 4, { align: "right" });
      }
      x += col.width;
    });
    doc.setDrawColor(225, 225, 225);
    doc.line(MARGIN, y + ROW_HEIGHT, MARGIN + TABLE_WIDTH, y + ROW_HEIGHT);
    y += ROW_HEIGHT;
  });

  y += 6;

  ensureSpace(24);
  const summary = [
    ["Net à payer", payslip.net, true],
    ["Charges patronales", payslip.chargesPatronales, false],
    ["Coût total employeur", payslip.coutSalarialTotal, false],
  ];
  const boxWidth = (TABLE_WIDTH - 8) / 3;
  summary.forEach(([label, value, highlight], index) => {
    const x = MARGIN + index * (boxWidth + 4);
    if (highlight) {
      doc.setFillColor(249, 220, 133);
      doc.rect(x, y, boxWidth, 16, "F");
    } else {
      doc.setDrawColor(200, 200, 200);
      doc.rect(x, y, boxWidth, 16);
    }
    setFont(8, false, [75, 85, 99]);
    doc.text(label, x + 3, y + 5.5);
    setFont(highlight ? 12 : 10, true);
    doc.text(pdfText(formatMoney(value, devise, decimales)), x + 3, y + 12);
  });
  y += 22;

  const mention = bulletin.mentionsBulletin || getFiscalConfig().mentions?.bulletin?.trim() || "";
  if (mention) {
    setFont(8, false, [55, 65, 81]);
    const lines = doc.splitTextToSize(pdfText(mention), TABLE_WIDTH);
    ensureSpace(lines.length * 3.6);
    doc.text(lines, MARGIN, y);
  }

  const safeName = String(bulletin.fullName || "employe")
    .replace(/[^\w\s-]/g, "")
    .trim()
    .replace(/\s+/g, "_");
  const periode = String(bulletin.periodeLabel || "bulletin").replace(/\s+/g, "_");
  doc.save(`bulletin_${safeName}_${periode}.pdf`);
}
