import { jsPDF } from "jspdf";
import { currencyLabel, formatMoney, payslipAmount } from "../../utils/payroll";

const MARGIN = 12;
const PAGE_BOTTOM = 282;
const COLUMNS_WIDTHS = [62, 24, 16, 22, 22, 16, 24];
const TABLE_WIDTH = COLUMNS_WIDTHS.reduce((total, w) => total + w, 0);
const ROW_HEIGHT = 5.6;

const BANNER_COLORS = {
  ohada: [249, 220, 133],
  fr: [191, 219, 254],
  cd: [167, 243, 208],
};

const TITLE_COLORS = {
  ohada: [183, 101, 20],
  fr: [30, 64, 175],
  cd: [6, 95, 70],
};

/** Helvetica (jsPDF) ne sait pas dessiner les espaces insécables de toLocaleString("fr-FR"). */
const pdfText = (value) => String(value ?? "").replace(/[\u00A0\u202F]/g, " ");

/**
 * Génère et télécharge le PDF selon le template pays.
 * @param {object} bulletin
 * @param {object} payslip  résultat de buildPayslip
 * @param {import('./definitions').BulletinTemplate} template
 * @param {string} [mention]
 */
export function renderPayslipPdf(bulletin, payslip, template, mention = "") {
  if (!bulletin || !payslip || !template) return;

  const { devise, decimales } = payslip;
  const L = template.labels;
  const C = template.columns;
  const S = template.summary;
  const variant = template.variant || "ohada";
  const bannerRgb = BANNER_COLORS[variant] || BANNER_COLORS.ohada;
  const titleRgb = TITLE_COLORS[variant] || TITLE_COLORS.ohada;

  const columnDefs = [
    { label: C.designation, width: COLUMNS_WIDTHS[0], align: "left" },
    { label: C.base, width: COLUMNS_WIDTHS[1] },
    { label: C.rate, width: COLUMNS_WIDTHS[2] },
    { label: C.earning, width: COLUMNS_WIDTHS[3] },
    { label: C.deduction, width: COLUMNS_WIDTHS[4] },
    { label: C.rate, width: COLUMNS_WIDTHS[5] },
    { label: C.amount, width: COLUMNS_WIDTHS[6] },
  ];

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
    doc.setFillColor(...bannerRgb);
    doc.rect(MARGIN, y, TABLE_WIDTH, ROW_HEIGHT * 2, "F");
    setFont(7.5, true);
    const half = MARGIN + columnDefs[0].width + columnDefs[1].width;
    const salarieWidth = columnDefs[2].width + columnDefs[3].width + columnDefs[4].width;
    doc.text(C.employeeShare, half + salarieWidth / 2, y + 3.8, { align: "center" });
    doc.text(
      C.employerShare,
      half + salarieWidth + (columnDefs[5].width + columnDefs[6].width) / 2,
      y + 3.8,
      { align: "center" },
    );
    let x = MARGIN;
    columnDefs.forEach((col, index) => {
      const rowY = index < 2 ? y + 6.6 : y + ROW_HEIGHT + 3.8;
      doc.text(col.label, index === 0 ? x + 2 : x + col.width / 2, rowY, {
        align: index === 0 ? "left" : "center",
      });
      x += col.width;
    });
    y += ROW_HEIGHT * 2;
  };

  setFont(15, true, titleRgb);
  doc.text(template.documentTitle, MARGIN, y + 5);
  y += 12;

  setFont(9);
  const infos = [
    [L.employee, bulletin.fullName],
    [L.periode, bulletin.periodeLabel],
    [L.matricule, bulletin.matricule],
    [L.paymentDate, bulletin.datePaiement],
    [L.poste, bulletin.poste],
    [L.currency, currencyLabel(devise)],
    [L.departement, bulletin.departement],
    [L.status || "Statut", bulletin.statut],
  ];
  infos.forEach(([label, value], index) => {
    const x = index % 2 === 0 ? MARGIN : MARGIN + TABLE_WIDTH / 2;
    const rowY = y + Math.floor(index / 2) * 5;
    setFont(9, true);
    doc.text(`${label} :`, x, rowY);
    setFont(9);
    doc.text(pdfText(value || "—"), x + 36, rowY);
  });
  y += Math.ceil(infos.length / 2) * 5 + 4;

  drawHeader();

  payslip.rows.forEach((row) => {
    ensureSpace(ROW_HEIGHT, drawHeader);
    if (row.kind === "group") {
      setFont(7.5, true, titleRgb);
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
      const col = columnDefs[index];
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
    [S.net, payslip.net, true],
    [S.employerCharges, payslip.chargesPatronales, false],
    [S.totalCost, payslip.coutSalarialTotal, false],
  ];
  const boxWidth = (TABLE_WIDTH - 8) / 3;
  summary.forEach(([label, value, highlight], index) => {
    const x = MARGIN + index * (boxWidth + 4);
    if (highlight) {
      doc.setFillColor(...bannerRgb);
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
