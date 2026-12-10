import { jsPDF } from "jspdf";
import { currencyLabel, formatMoney, payslipAmount } from "../../utils/payroll";

const MARGIN = 12;
const PAGE_BOTTOM = 282;
const COLUMNS_WIDTHS = [62, 24, 16, 22, 22, 16, 24];
const FR_COLUMNS_WIDTHS = [58, 22, 16, 22, 22, 16, 30];
const TABLE_WIDTH = COLUMNS_WIDTHS.reduce((total, w) => total + w, 0);
const ROW_HEIGHT = 5.6;

const BANNER_COLORS = {
  ohada: [249, 220, 133],
  fr: [30, 64, 175],
  cd: [167, 243, 208],
};

const TITLE_COLORS = {
  ohada: [183, 101, 20],
  fr: [30, 64, 175],
  cd: [6, 95, 70],
};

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

function renderFrPayslipPdf(bulletin, payslip, template, mention, context) {
  const { devise, decimales } = payslip;
  const L = template.labels;
  const C = template.columns;
  const widths = FR_COLUMNS_WIDTHS;
  const tableWidth = widths.reduce((t, w) => t + w, 0);
  const titleRgb = TITLE_COLORS.fr;
  const entreprise = context.entreprise || {};
  const fiscalGeneral = context.fiscalGeneral || {};

  const companyName = entreprise.companyName || bulletin.companyName || "—";
  const companyAddress = [entreprise.address, entreprise.city, entreprise.country]
    .filter(Boolean)
    .join(", ");
  const siret = fiscalGeneral.numeroFiscal || entreprise.siret || "";
  const codeNaf = fiscalGeneral.codeNaf || entreprise.codeNaf || "";
  const urssaf = fiscalGeneral.urssaf || entreprise.urssaf || "";

  const columnDefs = [
    { label: C.designation, width: widths[0] },
    { label: C.base, width: widths[1] },
    { label: C.rate, width: widths[2] },
    { label: C.deduction, width: widths[3] },
    { label: C.earning, width: widths[4] },
    { label: C.rate, width: widths[5] },
    { label: C.amount, width: widths[6] },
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
    doc.setFillColor(...BANNER_COLORS.fr);
    doc.rect(MARGIN, y, tableWidth, ROW_HEIGHT * 2, "F");
    setFont(7, true, [255, 255, 255]);
    const employerX =
      MARGIN +
      widths[0] +
      widths[1] +
      widths[2] +
      widths[3] +
      widths[4] +
      (widths[5] + widths[6]) / 2;
    doc.text(C.employerShare, employerX, y + 3.8, { align: "center" });
    let x = MARGIN;
    columnDefs.forEach((col, index) => {
      const rowY = index < 5 ? y + 6.6 : y + ROW_HEIGHT + 3.8;
      doc.text(col.label, index === 0 ? x + 2 : x + col.width / 2, rowY, {
        align: index === 0 ? "left" : "center",
      });
      x += col.width;
    });
    y += ROW_HEIGHT * 2;
  };

  setFont(11, true, titleRgb);
  doc.text(pdfText(companyName), MARGIN, y + 4);
  setFont(8);
  if (companyAddress) {
    doc.text(pdfText(companyAddress), MARGIN, y + 9);
  }
  const ids = [
    siret ? `Siret : ${siret}` : "",
    codeNaf ? `Code Naf : ${codeNaf}` : "",
    urssaf ? `Urssaf/Msa : ${urssaf}` : "",
  ]
    .filter(Boolean)
    .join("   ");
  if (ids) doc.text(pdfText(ids), MARGIN, y + 14);

  setFont(14, true, titleRgb);
  doc.text(template.documentTitle, MARGIN + tableWidth, y + 4, { align: "right" });
  setFont(10, true);
  doc.text(pdfText(bulletin.periodeLabel || ""), MARGIN + tableWidth, y + 10, {
    align: "right",
  });

  doc.setFillColor(219, 234, 254);
  doc.rect(MARGIN + tableWidth - 70, y + 14, 70, 14, "F");
  setFont(9, true);
  doc.text(pdfText(bulletin.fullName || ""), MARGIN + tableWidth - 68, y + 20);
  if (bulletin.adresse || bulletin.address) {
    setFont(7);
    doc.text(
      pdfText(bulletin.adresse || bulletin.address),
      MARGIN + tableWidth - 68,
      y + 25,
    );
  }
  y += 32;

  setFont(8);
  const meta = [
    `${L.matricule} ${bulletin.matricule || "—"}`,
    `N° SS ${bulletin.numeroSs || bulletin.nir || "—"}`,
    `${L.poste} ${bulletin.poste || "—"}`,
    `${L.paymentDate} ${bulletin.datePaiement || "—"}`,
    `${L.currency} ${currencyLabel(devise)}`,
  ];
  meta.forEach((line, i) => {
    doc.text(pdfText(line), MARGIN + (i % 2) * (tableWidth / 2), y + Math.floor(i / 2) * 4.5);
  });
  y += Math.ceil(meta.length / 2) * 4.5 + 4;

  drawHeader();

  const drawCells = (cells, opts = {}) => {
    const { bold = false, detail = false, shade = null } = opts;
    if (shade != null) {
      doc.setFillColor(shade, shade, shade);
      doc.rect(MARGIN, y, tableWidth, ROW_HEIGHT, "F");
    }
    setFont(detail ? 7 : 8, bold, detail ? [100, 100, 100] : [17, 24, 39]);
    let x = MARGIN;
    cells.forEach((cell, index) => {
      const col = columnDefs[index];
      if (index === 0) {
        const label =
          doc.splitTextToSize(pdfText(cell), col.width - (detail ? 8 : 4))[0] || "";
        doc.text(label, x + (detail ? 6 : 2), y + 4);
      } else if (cell) {
        doc.text(pdfText(cell), x + col.width - 2, y + 4, { align: "right" });
      }
      x += col.width;
    });
    doc.setDrawColor(225, 225, 225);
    doc.line(MARGIN, y + ROW_HEIGHT, MARGIN + tableWidth, y + ROW_HEIGHT);
    y += ROW_HEIGHT;
  };

  payslip.rows.forEach((row) => {
    ensureSpace(ROW_HEIGHT, drawHeader);
    if (row.kind === "group") {
      setFont(7.5, true, titleRgb);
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

  const netRows = [
    ["Montant net social", payslip.montantNetSocial, false],
    ["Net à payer avant impôt sur le revenu", payslip.netAvantImpot, true],
    [
      payslip.impotIr
        ? "Impôt sur le revenu prélevé à la source"
        : "Impôt sur le revenu — Taux non personnalisé",
      payslip.impotIr,
      false,
    ],
    ["Net payé", payslip.netPaye, true],
  ];
  netRows.forEach(([label, value, strong]) => {
    ensureSpace(ROW_HEIGHT);
    if (strong) {
      doc.setFillColor(219, 234, 254);
      doc.rect(MARGIN, y, tableWidth, ROW_HEIGHT, "F");
    }
    setFont(8, strong);
    doc.text(pdfText(label), MARGIN + 2, y + 4);
    doc.text(pdfText(formatMoney(value, devise, decimales)), MARGIN + tableWidth - 2, y + 4, {
      align: "right",
    });
    y += ROW_HEIGHT;
  });

  y += 4;
  ensureSpace(22);
  doc.setFillColor(...BANNER_COLORS.fr);
  doc.rect(MARGIN, y, tableWidth, ROW_HEIGHT, "F");
  setFont(7, true, [255, 255, 255]);
  const cumulHeaders = [
    "",
    "Heures",
    "Brut",
    "Net imposable",
    "Ch. patronales",
    "Coût Global",
    "Total versé",
    "Allègements",
  ];
  const cumulWidth = tableWidth / cumulHeaders.length;
  cumulHeaders.forEach((h, i) => {
    doc.text(h, MARGIN + i * cumulWidth + cumulWidth / 2, y + 3.8, { align: "center" });
  });
  y += ROW_HEIGHT;

  const cumulVals = [
    payslipAmount(payslip.heures, decimales),
    payslipAmount(payslip.brut, decimales),
    payslipAmount(payslip.netImposable ?? payslip.netAvantImpot, decimales),
    payslipAmount(payslip.chargesPatronales, decimales),
    payslipAmount(payslip.coutSalarialTotal, decimales),
    payslipAmount(payslip.coutSalarialTotal, decimales),
    payslipAmount(payslip.allegements, decimales),
  ];
  ["Mensuel", "Annuel"].forEach((label) => {
    setFont(7, true);
    doc.text(label, MARGIN + 2, y + 3.8);
    setFont(7);
    cumulVals.forEach((v, i) => {
      doc.text(pdfText(v), MARGIN + (i + 1) * cumulWidth + cumulWidth / 2, y + 3.8, {
        align: "center",
      });
    });
    y += ROW_HEIGHT;
  });

  if (mention) {
    y += 4;
    setFont(8, false, [55, 65, 81]);
    const lines = doc.splitTextToSize(pdfText(mention), tableWidth);
    ensureSpace(lines.length * 3.6);
    doc.text(lines, MARGIN, y);
  }

  saveDoc(doc, bulletin);
}

/**
 * Génère et télécharge le PDF selon le template pays.
 * @param {object} bulletin
 * @param {object} payslip  résultat de buildPayslip
 * @param {import('./definitions').BulletinTemplate} template
 * @param {string} [mention]
 * @param {{ entreprise?: object, fiscalGeneral?: object }} [context]
 */
export function renderPayslipPdf(bulletin, payslip, template, mention = "", context = {}) {
  if (!bulletin || !payslip || !template) return;

  if (template.variant === "fr") {
    renderFrPayslipPdf(bulletin, payslip, template, mention, context);
    return;
  }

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

  saveDoc(doc, bulletin);
}
