/**
 * Lecture d'une facture PDF reçue : extraction du texte (pdf.js, chargé à la demande) puis
 * repérage des informations utiles au contrôle TVA. Les valeurs trouvées sont des
 * suggestions à vérifier ; un PDF scanné (image) ne contient pas de texte exploitable.
 */

const MAX_PAGES = 3;
/** Écart vertical (en points PDF) sous lequel deux fragments sont sur la même ligne. */
const SAME_LINE_TOLERANCE = 3;

const MONTHS = {
  janvier: 1, fevrier: 2, mars: 3, avril: 4, mai: 5, juin: 6, juillet: 7,
  aout: 8, septembre: 9, octobre: 10, novembre: 11, decembre: 12,
  january: 1, february: 2, march: 3, april: 4, may: 5, june: 6, july: 7,
  august: 8, september: 9, october: 10, november: 11, december: 12,
};

const NUMERIC_DATE = /(?<!\d)(\d{1,2})[/.-](\d{1,2})[/.-](\d{4}|\d{2})(?!\d)/;
const TEXT_DATE = /(?<!\d)(\d{1,2})(?:er)?\s+([a-zéèûô]+)\s+(\d{4})(?!\d)/i;
const AMOUNT = /(?<![\d.,])(\d{1,3}(?:[ \u00a0\u202f.,]\d{3})+(?:[.,]\d{1,2})?|\d+(?:[.,]\d{1,2})?)(?![\d])(\s*%)?/g;

const TTC_LABELS = [
  /net\s*[àa]\s*payer/i,
  /total\s*t\.?\s?t\.?\s?c/i,
  /montant\s*t\.?\s?t\.?\s?c/i,
  /total\s*(?:[àa]\s*payer|g[ée]n[ée]ral)/i,
  /amount\s*due|grand\s*total|total\s*amount|total\s*due/i,
];
const TVA_LABELS = [
  /total\s*t\.?\s?v\.?\s?a/i,
  /montant\s*(?:de\s*la\s*)?t\.?\s?v\.?\s?a/i,
  /\bt\.?\s?v\.?\s?a\b/i,
  /\bvat\b/i,
];
const TVA_EXCLUDE = /(n[°ºo]\.?\s*(?:de\s*)?t\.?v\.?a|num[ée]ro|intra|identifiant|assujetti|r[ée]gime|exon[ée]r|h\.?\s?t\.?\s*\/)/i;
const HT_LABELS = [/total\s*h\.?\s?t/i, /montant\s*h\.?\s?t/i, /sous[-\s]?total/i, /subtotal/i];

const NUMERO_PATTERNS = [
  /(?:facture|invoice|fact\.)\s*(?:n[°ºo]\.?|num[ée]ro|no\.?|#|number)?\s*[:-]?\s*([A-Z0-9][A-Z0-9\-/_.]*\d[A-Z0-9\-/_.]*)/i,
  /(?:^|\s)(?:n[°º]|no\.|num[ée]ro)\s*(?:de\s*facture)?\s*[:-]?\s*([A-Z0-9][A-Z0-9\-/_.]*\d[A-Z0-9\-/_.]*)/i,
];
const NUMERO_EXCLUDE = /(t\.?v\.?a|ifu|rccm|siret|siren|t[ée]l|phone|compte|iban|client|commande|bon\s*de)/i;

const CURRENCY_PATTERNS = {
  XOF: /\bXOF\b|\bF\s?CFA\b|\bCFA\b/gi,
  XAF: /\bXAF\b/gi,
  EUR: /€|\bEUR\b|\beuros?\b/gi,
  USD: /\$|\bUSD\b/gi,
  GBP: /£|\bGBP\b/gi,
  GNF: /\bGNF\b/gi,
  MAD: /\bMAD\b/gi,
  NGN: /\bNGN\b/gi,
  GHS: /\bGHS\b/gi,
  CDF: /\bCDF\b/gi,
  CHF: /\bCHF\b/gi,
};

const COMPANY_SUFFIX = /\b(SARL|SARLU|SAS|SASU|SA|SNC|EURL|SCI|GIE|LTD|LLC|INC|GMBH|ETS|[ÉE]TABLISSEMENTS?|SOCI[ÉE]T[ÉE]|GROUPE?|COMPANY|HOLDING)\b/i;
const NOT_COMPANY = /(facture|invoice|date|page|devis|n[°º]|t[ée]l|phone|e-?mail|@|www\.|https?:|ifu|rccm|siret|adresse|client|destinataire|factur[ée] [àa])/i;

function pad2(n) {
  return String(n).padStart(2, "0");
}

function stripAccents(value) {
  return value.normalize("NFD").replace(/[\u0300-\u036f]/g, "");
}

function isoDate(day, month, year) {
  const y = year.length === 2 ? 2000 + Number(year) : Number(year);
  const m = Number(month);
  const d = Number(day);
  const date = new Date(Date.UTC(y, m - 1, d));
  if (date.getUTCFullYear() !== y || date.getUTCMonth() !== m - 1 || date.getUTCDate() !== d) {
    return null;
  }
  return `${y}-${pad2(m)}-${pad2(d)}`;
}

function findDateInLine(line) {
  const numeric = line.match(NUMERIC_DATE);
  if (numeric) {
    const iso = isoDate(numeric[1], numeric[2], numeric[3]);
    if (iso) return iso;
  }
  const text = line.match(TEXT_DATE);
  if (text) {
    const month = MONTHS[stripAccents(text[2].toLowerCase())];
    if (month) return isoDate(text[1], String(month), text[3]);
  }
  return null;
}

/** « 1 250 000 », « 1.250.000,50 », « 1,250.50 », « 120,00 » → « 1250000.50 »… */
function normalizeAmount(token) {
  const compact = token.replace(/[ \u00a0\u202f]/g, "");
  const lastDot = compact.lastIndexOf(".");
  const lastComma = compact.lastIndexOf(",");
  const decimalIndex = Math.max(lastDot, lastComma);
  if (decimalIndex > -1 && compact.length - decimalIndex - 1 <= 2) {
    const integer = compact.slice(0, decimalIndex).replace(/[.,]/g, "");
    return `${integer}.${compact.slice(decimalIndex + 1)}`;
  }
  return compact.replace(/[.,]/g, "");
}

/** Montants d'une ligne, hors pourcentages et hors dates. */
function amountsIn(text) {
  const withoutDates = text
    .replace(new RegExp(NUMERIC_DATE.source, "g"), " ")
    .replace(new RegExp(TEXT_DATE.source, "gi"), " ");
  const amounts = [];
  for (const match of withoutDates.matchAll(AMOUNT)) {
    if (match[2]) continue;
    const value = Number(normalizeAmount(match[1]));
    if (Number.isFinite(value)) amounts.push(value);
  }
  return amounts;
}

/**
 * Dernier montant de la ligne portant l'intitulé (ou 1er montant de la ligne suivante).
 * Parcours depuis le bas : les totaux sont en fin de facture.
 */
function findLabelledAmount(lines, labels, exclude = null) {
  for (const label of labels) {
    for (let i = lines.length - 1; i >= 0; i -= 1) {
      const match = lines[i].match(label);
      if (!match || (exclude && exclude.test(lines[i]))) continue;
      const after = amountsIn(lines[i].slice(match.index + match[0].length));
      if (after.length) return after[after.length - 1];
      const next = lines[i + 1] ? amountsIn(lines[i + 1]) : [];
      if (next.length) return next[0];
    }
  }
  return null;
}

function formatAmount(value) {
  return Number.isInteger(value) ? String(value) : value.toFixed(2);
}

function guessCurrency(text) {
  let best = "";
  let bestCount = 0;
  Object.entries(CURRENCY_PATTERNS).forEach(([code, pattern]) => {
    const count = (text.match(pattern) || []).length;
    if (count > bestCount) {
      best = code;
      bestCount = count;
    }
  });
  return best;
}

function guessIssuer(lines) {
  const head = lines.slice(0, 10).filter((line) => line.length <= 80 && !NOT_COMPANY.test(line));
  const withSuffix = head.find((line) => COMPANY_SUFFIX.test(line));
  if (withSuffix) return withSuffix;
  return head.find((line) => (line.match(/[a-zà-ÿ]/gi) || []).length >= 3) || "";
}

function guessNumero(lines) {
  for (const pattern of NUMERO_PATTERNS) {
    for (const line of lines) {
      const match = line.match(pattern);
      if (!match) continue;
      const value = match[1].replace(/[.,;:]+$/, "");
      if (findDateInLine(value)) continue;
      if (pattern !== NUMERO_PATTERNS[0] && NUMERO_EXCLUDE.test(line)) continue;
      return value.slice(0, 80);
    }
  }
  return "";
}

function guessDate(lines) {
  const labelled = lines.filter((line) => /date/i.test(line) && !/(é|e)ch(é|e)ance|due/i.test(line));
  for (const line of labelled) {
    const iso = findDateInLine(line);
    if (iso) return iso;
  }
  for (const line of lines) {
    const iso = findDateInLine(line);
    if (iso) return iso;
  }
  return "";
}

/**
 * Lignes de texte d'une facture → champs pré-remplis.
 * @returns {{ values: {date, emetteur, numero, montant, tva, devise}, detected: string[] }}
 */
export function guessInvoiceFields(lines) {
  const ttcFound = findLabelledAmount(lines, TTC_LABELS);
  const tvaFound = findLabelledAmount(lines, TVA_LABELS, TVA_EXCLUDE);
  const ht = findLabelledAmount(lines, HT_LABELS);

  let ttc = ttcFound;
  let tva = tvaFound;
  if (ttc == null && ht != null && tva != null) ttc = ht + tva;
  if (tva == null && ttc != null && ht != null && ttc >= ht) tva = ttc - ht;
  if (ttc != null && tva != null && tva > ttc) tva = null;

  const values = {
    date: guessDate(lines),
    emetteur: guessIssuer(lines).slice(0, 200),
    numero: guessNumero(lines),
    montant: ttc != null && ttc > 0 ? formatAmount(ttc) : "",
    tva: tva != null ? formatAmount(tva) : "",
    devise: guessCurrency(lines.join("\n")),
  };
  return {
    values,
    detected: Object.keys(values).filter((key) => values[key] !== ""),
  };
}

/** Texte du PDF, ligne par ligne, dans l'ordre de lecture. */
async function extractPdfLines(file) {
  const pdfjs = await import("pdfjs-dist");
  if (!pdfjs.GlobalWorkerOptions.workerSrc) {
    const { default: workerSrc } = await import("pdfjs-dist/build/pdf.worker.min.mjs?url");
    pdfjs.GlobalWorkerOptions.workerSrc = workerSrc;
  }
  const loadingTask = pdfjs.getDocument({ data: new Uint8Array(await file.arrayBuffer()) });
  try {
    const doc = await loadingTask.promise;
    const lines = [];
    for (let p = 1; p <= Math.min(doc.numPages, MAX_PAGES); p += 1) {
      const page = await doc.getPage(p);
      const content = await page.getTextContent();
      const rows = [];
      content.items.forEach((item) => {
        if (typeof item.str !== "string" || !item.str.trim()) return;
        const [, , , , x, y] = item.transform;
        let row = rows.find((r) => Math.abs(r.y - y) < SAME_LINE_TOLERANCE);
        if (!row) {
          row = { y, parts: [] };
          rows.push(row);
        }
        row.parts.push({ x, str: item.str });
      });
      rows
        .sort((a, b) => b.y - a.y)
        .forEach((row) => {
          const text = row.parts
            .sort((a, b) => a.x - b.x)
            .map((part) => part.str)
            .join(" ")
            .replace(/\s+/g, " ")
            .trim();
          if (text) lines.push(text);
        });
    }
    return lines;
  } finally {
    loadingTask.destroy();
  }
}

/**
 * @returns {Promise<{ values: object, detected: string[], hasText: boolean, error: string }>}
 */
export async function readInvoicePdf(file) {
  const empty = { date: "", emetteur: "", numero: "", montant: "", tva: "", devise: "" };
  try {
    const lines = await extractPdfLines(file);
    if (!lines.length) return { values: empty, detected: [], hasText: false, error: "" };
    return { ...guessInvoiceFields(lines), hasText: true, error: "" };
  } catch (err) {
    const protectedPdf = err?.name === "PasswordException";
    return {
      values: empty,
      detected: [],
      hasText: false,
      error: protectedPdf
        ? "PDF protégé par mot de passe : saisissez les informations."
        : "PDF illisible : saisissez les informations.",
    };
  }
}
