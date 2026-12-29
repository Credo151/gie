import { jsPDF } from "jspdf";
import QRCode from "qrcode";
import { buildInvoiceDocument, invoiceFromRecord } from "./invoiceDocument";
import { getEntrepriseProfile } from "../services/entrepriseService";
import { getFiscalConfig } from "../services/fiscalConfigService";
import { getExchangeRates } from "../services/exchangeRateService";
import { documentBandRgb } from "./documentColors";

const PAGE_W = 210;
const PAGE_H = 297;
const M = 12;
const RIGHT = PAGE_W - M;
const BOTTOM = PAGE_H - 14;
const LINE = 4.2;

const INK = [33, 33, 33];
const MUTED = [110, 110, 110];
const GREY_FILL = [239, 239, 239];
const BORDER = [160, 160, 160];

const TABLE_COLS = [
  { key: "produit", label: "Produit", w: 40, align: "left" },
  { key: "description", label: "Description", w: 52, align: "left" },
  { key: "prix", label: "Prix unitaire", w: 28, align: "right" },
  { key: "quantite", label: "Qté", w: 14, align: "center" },
  { key: "taxe", label: "Taxe", w: 20, align: "center" },
  { key: "montant", label: "Montant HT", w: 32, align: "right" },
];
const TOTALS_LEFT_W = TABLE_COLS[0].w + TABLE_COLS[1].w;

/** Les polices standard de jsPDF ne couvrent que le jeu WinAnsi. */
function pdfText(value) {
  return String(value ?? "")
    .replace(/[\u00A0\u202F]/g, " ")
    .replace(/[\u2013\u2014]/g, "-")
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/\u2026/g, "...");
}

function loadImage(src) {
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

function scaledSize(img, maxPx) {
  const w0 = img.naturalWidth || 300;
  const h0 = img.naturalHeight || 150;
  const ratio = maxPx / Math.max(w0, h0);
  return { w: Math.max(1, Math.round(w0 * ratio)), h: Math.max(1, Math.round(h0 * ratio)) };
}

function rasterizeImage(img, maxPx = 600) {
  const { w, h } = scaledSize(img, maxPx);
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  try {
    canvas.getContext("2d").drawImage(img, 0, 0, w, h);
    return { dataUrl: canvas.toDataURL("image/png"), width: w, height: h };
  } catch {
    return null;
  }
}

/** Logo pâle et incliné (montant de gauche à droite), déjà pivoté pour jsPDF. */
function watermarkImage(img, { angleDeg = 30, opacity = 0.08, maxPx = 1200 } = {}) {
  const { w, h } = scaledSize(img, maxPx);
  const angle = (angleDeg * Math.PI) / 180;
  const canvas = document.createElement("canvas");
  canvas.width = Math.ceil(w * Math.cos(angle) + h * Math.sin(angle));
  canvas.height = Math.ceil(w * Math.sin(angle) + h * Math.cos(angle));
  try {
    const ctx = canvas.getContext("2d");
    ctx.globalAlpha = opacity;
    ctx.translate(canvas.width / 2, canvas.height / 2);
    ctx.rotate(-angle);
    ctx.drawImage(img, -w / 2, -h / 2, w, h);
    return {
      dataUrl: canvas.toDataURL("image/png"),
      width: canvas.width,
      height: canvas.height,
      logoWidth: w,
      logoHeight: h,
    };
  } catch {
    return null;
  }
}

function drawWatermark(pdf, mark) {
  const fit = Math.min((PAGE_W - 2 * M) / mark.width, (PAGE_H - 2 * M) / mark.height);
  const scale = Math.min(175 / mark.logoWidth, 90 / mark.logoHeight, fit);
  const ww = mark.width * scale;
  const wh = mark.height * scale;
  const x = (PAGE_W - ww) / 2;
  const y = (PAGE_H - wh) / 2;
  for (let page = 1; page <= pdf.getNumberOfPages(); page += 1) {
    pdf.setPage(page);
    pdf.addImage(mark.dataUrl, "PNG", x, y, ww, wh, "invoice-watermark");
  }
}

function qrDataUrl(url) {
  return QRCode.toDataURL(url, {
    width: 320,
    margin: 1,
    errorCorrectionLevel: "M",
  }).catch(() => null);
}

function createWriter(pdf) {
  let y = M;

  const font = (size, style = "normal", color = INK) => {
    pdf.setFont("helvetica", style);
    pdf.setFontSize(size);
    pdf.setTextColor(...color);
  };

  const ensureSpace = (height) => {
    if (y + height <= BOTTOM) return false;
    pdf.addPage();
    y = M + 4;
    return true;
  };

  return {
    font,
    ensureSpace,
    get y() {
      return y;
    },
    set y(value) {
      y = value;
    },
  };
}

function drawBand(pdf, w) {
  pdf.setFillColor(...documentBandRgb());
  pdf.rect(M, 10, RIGHT - M, 10, "F");
  w.font(13, "bold", [255, 255, 255]);
  pdf.text("F A C T U R E", PAGE_W / 2, 16.8, { align: "center" });
}

/** Bloc émetteur / client ; renvoie la position sous le bloc. */
function drawParty(pdf, w, party, x, top, width, title) {
  let y = top;
  if (title) {
    w.font(9, "bold");
    pdf.text(pdfText(title), x, y + 3);
    y += LINE * 2;
  }
  w.font(9, "bold");
  const nameLines = pdf.splitTextToSize(pdfText(party.name), width);
  pdf.text(nameLines, x, y + 3);
  y += nameLines.length * LINE;

  w.font(9);
  const rows = [
    ...party.lines,
    ...party.contacts.map((c) => `${c.label} : ${c.value}`),
  ];
  rows.forEach((row) => {
    const lines = pdf.splitTextToSize(pdfText(row), width);
    pdf.text(lines, x, y + 3);
    y += lines.length * LINE;
  });
  return y;
}

function drawDetails(pdf, w, details, top) {
  const tableW = 80;
  const labelW = 40;
  const rowH = 7;
  const x0 = RIGHT - tableW;
  let y = top;

  pdf.setDrawColor(...BORDER);
  pdf.setLineWidth(0.2);
  details.forEach((d) => {
    pdf.setFillColor(...GREY_FILL);
    pdf.rect(x0, y, labelW, rowH, "FD");
    pdf.rect(x0 + labelW, y, tableW - labelW, rowH);
    w.font(8);
    pdf.text(pdfText(d.label), x0 + 2, y + 4.7);
    const value = pdf.splitTextToSize(pdfText(d.value), tableW - labelW - 4)[0] || "";
    pdf.text(value, RIGHT - 2, y + 4.7, { align: "right" });
    y += rowH;
  });
  return y;
}

function drawTableHeader(pdf, w, top) {
  let x = M;
  pdf.setDrawColor(...BORDER);
  w.font(8.5, "bold");
  TABLE_COLS.forEach((col) => {
    pdf.setFillColor(...GREY_FILL);
    pdf.rect(x, top, col.w, 8, "FD");
    pdf.text(col.label, x + col.w / 2, top + 5.3, { align: "center" });
    x += col.w;
  });
  return top + 8;
}

function cellTextX(col, x) {
  if (col.align === "right") return x + col.w - 2;
  if (col.align === "center") return x + col.w / 2;
  return x + 2;
}

function drawTable(pdf, w, data) {
  w.y = drawTableHeader(pdf, w, w.y);

  data.lines.forEach((line) => {
    w.font(8.5);
    const cells = TABLE_COLS.map((col) =>
      pdf.splitTextToSize(pdfText(line[col.key] || ""), col.w - 4),
    );
    const maxLines = Math.max(1, ...cells.map((c) => c.length));
    const rowH = Math.max(8, maxLines * 3.7 + 4.3);
    if (w.ensureSpace(rowH)) w.y = drawTableHeader(pdf, w, w.y);

    w.font(8.5);
    pdf.setDrawColor(...BORDER);
    let x = M;
    TABLE_COLS.forEach((col, i) => {
      pdf.rect(x, w.y, col.w, rowH);
      pdf.text(cells[i], cellTextX(col, x), w.y + 5.2, { align: col.align });
      x += col.w;
    });
    w.y += rowH;
  });

  const rowH = 8;
  const totalsH = data.totals.length * rowH;
  w.ensureSpace(totalsH);
  const rightX = M + TOTALS_LEFT_W;
  pdf.setDrawColor(...BORDER);
  pdf.rect(M, w.y, TOTALS_LEFT_W, totalsH);
  data.totals.forEach((total, i) => {
    const ty = w.y + i * rowH;
    pdf.rect(rightX, ty, RIGHT - rightX, rowH);
    w.font(8.5, total.strong ? "bold" : "normal");
    pdf.text(pdfText(total.label), rightX + 54, ty + 5.3, { align: "right" });
    w.font(total.strong ? 10 : 8.5, total.strong ? "bold" : "normal");
    pdf.text(pdfText(total.value), RIGHT - 2, ty + 5.3, { align: "right" });
  });
  w.y += totalsH;
}

function drawPayment(pdf, w, data, payQr) {
  const qrSize = 28;
  const textW = 120;
  w.font(8.5);
  const rows = data.payment.map((p) =>
    pdf.splitTextToSize(pdfText(p.label ? `${p.label} : ${p.value}` : p.value), textW),
  );
  const textH = 6 + rows.reduce((sum, r) => sum + r.length * LINE, 0);
  w.ensureSpace(Math.max(textH, qrSize + 6));

  const top = w.y;
  w.font(8, "bold");
  pdf.text("COORDONNÉES DE PAIEMENT", M, top + 3);
  let y = top + 3 + LINE + 0.6;
  w.font(8.5);
  rows.forEach((lines) => {
    pdf.text(lines, M, y);
    y += lines.length * LINE;
  });

  if (payQr) {
    pdf.addImage(payQr, "PNG", RIGHT - qrSize, top, qrSize, qrSize);
    w.font(6.5, "normal", MUTED);
    pdf.text("Scanner pour payer", RIGHT - qrSize / 2, top + qrSize + 3, {
      align: "center",
    });
  }
  w.y = Math.max(y, top + qrSize + 5);
}

function drawParagraph(pdf, w, value, { size = 7.5, style = "normal", color = INK, align = "left" } = {}) {
  w.font(size, style, color);
  const width = align === "center" ? 170 : RIGHT - M;
  const lines = pdf.splitTextToSize(pdfText(value), width);
  const lineH = size * 0.45;
  w.ensureSpace(lines.length * lineH + 2);
  const x = align === "center" ? PAGE_W / 2 : M;
  pdf.text(lines, x, w.y + lineH, { align });
  w.y += lines.length * lineH + 1.6;
}

function drawTerms(pdf, w, data) {
  w.ensureSpace(20);
  w.y += 6;
  w.font(11, "normal");
  pdf.text("C O N D I T I O N S", PAGE_W / 2, w.y + 4, { align: "center" });
  pdf.setDrawColor(...BORDER);
  pdf.line(M, w.y + 7, RIGHT, w.y + 7);
  w.y += 10;
  data.terms.forEach((term) => drawParagraph(pdf, w, term, { align: "center" }));
  if (data.mentions) {
    drawParagraph(pdf, w, data.mentions, { align: "center", color: MUTED });
  }
}

async function renderInvoicePdf(data) {
  const pdf = new jsPDF({ unit: "mm", format: "a4", compress: true });
  const w = createWriter(pdf);
  const [logoImg, dgiQr, payQr] = await Promise.all([
    data.logoUrl ? loadImage(data.logoUrl) : null,
    qrDataUrl(data.dgi.url),
    qrDataUrl(data.publicUrl),
  ]);
  const logo = logoImg ? rasterizeImage(logoImg) : null;

  drawBand(pdf, w);

  const top = 26;
  let left = top;
  if (logo) {
    const ratio = Math.min(48 / logo.width, 18 / logo.height);
    const lw = logo.width * ratio;
    const lh = logo.height * ratio;
    pdf.addImage(logo.dataUrl, "PNG", M, top, lw, lh);
    left += lh + 5;
  }
  left = drawParty(pdf, w, data.emitter, M, left, 100);
  left = drawParty(pdf, w, data.client, M, left + 12, 100, "Facturé à,");

  const qrSize = 20;
  if (dgiQr) {
    pdf.addImage(dgiQr, "PNG", RIGHT - qrSize, top, qrSize, qrSize);
    w.font(6, "normal", MUTED);
    pdf.text("Vérification DGI", RIGHT - qrSize / 2, top + qrSize + 2.6, { align: "center" });
    pdf.text(pdfText(data.dgi.ref), RIGHT - qrSize / 2, top + qrSize + 5, {
      align: "center",
    });
  }
  const detailsEnd = drawDetails(pdf, w, data.details, top + qrSize + 9);

  w.y = Math.max(left, detailsEnd) + 8;
  drawTable(pdf, w, data);

  w.y += 8;
  drawPayment(pdf, w, data, payQr);

  w.y += 4;
  drawParagraph(pdf, w, data.notice);
  if (data.note) {
    drawParagraph(pdf, w, `Note : ${data.note}`, { size: 8 });
  }
  drawTerms(pdf, w, data);

  const mark = logoImg ? watermarkImage(logoImg) : null;
  if (mark) drawWatermark(pdf, mark);

  return pdf;
}

/**
 * Génère la facture au format PDF (même mise en page que l'aperçu).
 * @param {object} record — facture enregistrée (liste / détail)
 * @param {object|null} client — client normalisé
 * @param {object} [options]
 * @param {object} [options.invoice] — facture déjà normalisée (aperçu)
 * @param {object} [options.entreprise] — profil entreprise déjà chargé
 * @param {object} [options.fiscal] — configuration fiscale déjà chargée
 * @param {object} [options.exchange] — taux de change déjà chargés
 * @param {"download"|"print"} [options.mode]
 */
export async function downloadInvoicePdf(record, client = null, options = {}) {
  const [entreprise, exchange] = await Promise.all([
    options.entreprise ?? getEntrepriseProfile().catch(() => null),
    options.exchange ?? getExchangeRates(),
  ]);
  const data = buildInvoiceDocument({
    invoice: options.invoice || invoiceFromRecord(record),
    client,
    entreprise,
    fiscal: options.fiscal ?? getFiscalConfig(),
    exchange,
  });
  const pdf = await renderInvoicePdf(data);

  if (options.mode === "print") {
    pdf.autoPrint();
    const opened = window.open(pdf.output("bloburl"), "_blank");
    if (opened) return;
  }
  pdf.save(data.fileName);
}
