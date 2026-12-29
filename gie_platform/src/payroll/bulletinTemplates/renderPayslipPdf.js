import { jsPDF } from "jspdf";
import { formatMoney, payslipAmount } from "../../utils/payroll";
import { documentColorsRgb } from "../../utils/documentColors";
import { employeeMeta, employerInfo, netRows } from "./payslipFields";

const MARGIN = 12;
const PAGE_BOTTOM = 282;
const COLUMN_WIDTHS = [58, 22, 16, 22, 22, 16, 30];
const TABLE_WIDTH = COLUMN_WIDTHS.reduce((total, w) => total + w, 0);
const ROW_HEIGHT = 5.6;
const INK = [17, 24, 39];
const MUTED = [100, 100, 100];
const WHITE = [255, 255, 255];

/** Helvetica (jsPDF) ne sait pas dessiner les espaces insécables de toLocaleString("fr-FR"). */
const pdfText = (value) => String(value ?? "").replace(/[\u00A0\u202F]/g, " ");

function saveDoc(doc, bulletin) {
  const safeName = String(bulletin.fullName || "employe")
    .replace(/[^\w\s-]/g, "")
    .trim()
    .replace(/\s+/g, "_");
  const periode = String(bulletin.periodeLabel || "bulletin").replace(/\s+/g, "_");
  doc.save(`bulletin_${safeName}_${periode}.pdf`);
}

/**
 * Génère et télécharge le PDF : même mise en page pour tous les pays,
 * champs propres au modèle du pays.
 * @param {object} bulletin
 * @param {object} payslip  résultat de buildPayslip
 * @param {import('./definitions').BulletinTemplate} template
 * @param {string} [mention]
 * @param {{ entreprise?: object, fiscalGeneral?: object }} [context]
 */
export function renderPayslipPdf(bulletin, payslip, template, mention = "", context = {}) {
  if (!bulletin || !payslip || !template) return;

  const { devise, decimales } = payslip;
  const C = template.columns;
  const colors = documentColorsRgb();
  const employer = employerInfo(bulletin, template, context);
  const right = MARGIN + TABLE_WIDTH;
  const columnLabels = [C.designation, C.base, C.rate, C.deduction, C.earning, C.rate, C.amount];

  const doc = new jsPDF({ unit: "mm", format: "a4" });
  let y = MARGIN;

  const setFont = (size, bold = false, color = INK) => {
    doc.setFont("helvetica", bold ? "bold" : "normal");
    doc.setFontSize(size);
    doc.setTextColor(...color);
  };

  const fillRow = (color, height = ROW_HEIGHT) => {
    doc.setFillColor(...color);
    doc.rect(MARGIN, y, TABLE_WIDTH, height, "F");
  };

  const ensureSpace = (height, onNewPage) => {
    if (y + height <= PAGE_BOTTOM) return;
    doc.addPage();
    y = MARGIN;
    onNewPage?.();
  };

  const drawTableHeader = () => {
    fillRow(colors.primary, ROW_HEIGHT * 2);
    setFont(7, true, WHITE);
    const employerWidth = COLUMN_WIDTHS[5] + COLUMN_WIDTHS[6];
    doc.text(C.employerShare, right - employerWidth / 2, y + 3.8, { align: "center" });
    let x = MARGIN;
    columnLabels.forEach((label, index) => {
      const rowY = index < 5 ? y + 6.6 : y + ROW_HEIGHT + 3.8;
      doc.text(label, index === 0 ? x + 2 : x + COLUMN_WIDTHS[index] / 2, rowY, {
        align: index === 0 ? "left" : "center",
      });
      x += COLUMN_WIDTHS[index];
    });
    y += ROW_HEIGHT * 2;
  };

  const drawCells = (cells, { bold = false, detail = false, shade = null } = {}) => {
    if (shade != null) fillRow([shade, shade, shade]);
    setFont(detail ? 7 : 8, bold, detail ? MUTED : INK);
    let x = MARGIN;
    cells.forEach((cell, index) => {
      const width = COLUMN_WIDTHS[index];
      if (index === 0) {
        const label = doc.splitTextToSize(pdfText(cell), width - (detail ? 8 : 4))[0] || "";
        doc.text(label, x + (detail ? 6 : 2), y + 4);
      } else if (cell) {
        doc.text(pdfText(cell), x + width - 2, y + 4, { align: "right" });
      }
      x += width;
    });
    doc.setDrawColor(225, 225, 225);
    doc.line(MARGIN, y + ROW_HEIGHT, right, y + ROW_HEIGHT);
    y += ROW_HEIGHT;
  };

  // Employeur à gauche, titre et salarié à droite
  const leftWidth = TABLE_WIDTH - 78;
  setFont(11, true);
  doc.text(doc.splitTextToSize(pdfText(employer.name), leftWidth)[0] || "", MARGIN, y + 4);
  setFont(8);
  const employerLines = [
    ...(employer.address ? doc.splitTextToSize(pdfText(employer.address), leftWidth).slice(0, 2) : []),
    ...employer.ids.map(pdfText),
  ];
  employerLines.forEach((line, i) => doc.text(line, MARGIN, y + 9 + i * 4));

  setFont(14, true, colors.primary);
  doc.text(template.documentTitle, right, y + 4, { align: "right" });
  setFont(10, true);
  doc.text(pdfText(bulletin.periodeLabel || ""), right, y + 10, { align: "right" });

  doc.setFillColor(...colors.soft);
  doc.rect(right - 70, y + 14, 70, 14, "F");
  setFont(9, true);
  doc.text(doc.splitTextToSize(pdfText(bulletin.fullName || ""), 66)[0] || "", right - 68, y + 20);
  const employeeAddress = bulletin.adresse || bulletin.address;
  if (employeeAddress) {
    setFont(7);
    doc.text(doc.splitTextToSize(pdfText(employeeAddress), 66)[0] || "", right - 68, y + 25);
  }
  y += 34;

  const metaWidth = TABLE_WIDTH / 2;
  const meta = employeeMeta(bulletin, template, devise);
  meta.forEach(({ label, value }, i) => {
    const x = MARGIN + (i % 2) * metaWidth;
    const rowY = y + Math.floor(i / 2) * 4.5;
    setFont(8, true);
    doc.text(pdfText(label), x, rowY);
    const labelWidth = doc.getTextWidth(pdfText(label)) + 2;
    setFont(8);
    doc.text(doc.splitTextToSize(pdfText(value), metaWidth - labelWidth - 4)[0] || "", x + labelWidth, rowY);
  });
  y += Math.ceil(meta.length / 2) * 4.5 + 2;

  drawTableHeader();

  payslip.rows.forEach((row) => {
    ensureSpace(ROW_HEIGHT, drawTableHeader);
    if (row.kind === "group") {
      setFont(7.5, true, colors.primary);
      doc.text(pdfText(row.label), MARGIN + 2, y + 4.2);
      y += ROW_HEIGHT;
      return;
    }
    drawCells(
      [
        row.label,
        payslipAmount(row.base, decimales),
        row.taux || "",
        payslipAmount(row.retenue, decimales),
        payslipAmount(row.gain, decimales),
        row.tauxPatronal || "",
        payslipAmount(row.montantPatronal, decimales),
      ],
      {
        bold: row.kind === "subtotal" || row.kind === "total",
        detail: row.kind === "detail",
        shade: row.kind === "total" ? 235 : row.kind === "subtotal" ? 245 : null,
      },
    );
  });

  netRows(payslip, template).forEach(({ label, value, tone }) => {
    ensureSpace(ROW_HEIGHT + 1.4);
    const isPaye = tone === "paye";
    const height = isPaye ? ROW_HEIGHT + 1.4 : ROW_HEIGHT;
    if (tone) fillRow(isPaye ? colors.primary : colors.soft, height);
    setFont(isPaye ? 10 : 8, Boolean(tone), isPaye ? WHITE : INK);
    const textY = y + (isPaye ? 4.8 : 4);
    doc.text(pdfText(label), MARGIN + 2, textY);
    doc.text(pdfText(formatMoney(value, devise, decimales)), right - 2, textY, { align: "right" });
    y += height;
  });

  y += 4;
  const { recap } = template;
  ensureSpace(ROW_HEIGHT * (recap.rows.length + 1));
  fillRow(colors.primary);
  const firstWidth = 20;
  const cellWidth = (TABLE_WIDTH - firstWidth) / recap.columns.length;
  const cellCenter = (index) => MARGIN + firstWidth + index * cellWidth + cellWidth / 2;
  setFont(7, true, WHITE);
  recap.columns.forEach((col, i) => doc.text(col.label, cellCenter(i), y + 3.8, { align: "center" }));
  y += ROW_HEIGHT;
  recap.rows.forEach((label) => {
    setFont(7, true);
    doc.text(label, MARGIN + 2, y + 3.8);
    setFont(7);
    recap.columns.forEach((col, i) => {
      doc.text(pdfText(payslipAmount(payslip[col.field], decimales)), cellCenter(i), y + 3.8, {
        align: "center",
      });
    });
    y += ROW_HEIGHT;
  });

  if (mention) {
    y += 4;
    setFont(8, false, [55, 65, 81]);
    const lines = doc.splitTextToSize(pdfText(mention), TABLE_WIDTH);
    ensureSpace(lines.length * 3.6);
    doc.text(lines, MARGIN, y);
  }

  saveDoc(doc, bulletin);
}
