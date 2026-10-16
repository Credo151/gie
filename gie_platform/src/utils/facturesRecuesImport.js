/**
 * Lecture des fichiers tableur de factures reçues : CSV (séparateur « ; », « , » ou tabulation)
 * ou Excel .xlsx (1re feuille). Colonnes reconnues, dans n'importe quel ordre :
 * date, émetteur, numéro, montant, TVA, devise.
 */

const COLUMN_ALIASES = {
  date: ["date", "date facture", "date de facture"],
  emetteur: ["emetteur", "nom emetteur", "nom de l emetteur", "fournisseur", "nom fournisseur"],
  numero: ["numero", "numero facture", "numero de facture", "n facture", "no facture", "facture"],
  montant: ["montant", "montant facture", "montant de la facture", "montant ttc", "total ttc", "total"],
  tva: ["tva", "montant tva", "montant de la tva", "tva payee"],
  devise: ["devise", "monnaie", "currency"],
};

const REQUIRED_COLUMNS = ["date", "emetteur", "numero", "montant", "tva"];

const COLUMN_LABELS = {
  date: "Date",
  emetteur: "Émetteur",
  numero: "Numéro",
  montant: "Montant",
  tva: "TVA",
};

/** Lignes parcourues pour trouver l'en-tête (un titre peut précéder le tableau). */
const HEADER_SEARCH_ROWS = 10;

export const SPREADSHEET_EXTENSIONS = ["csv", "txt", "xlsx"];

function normalizeHeader(value) {
  return String(value ?? "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[°º]/g, " ")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

function mapColumns(headerCells) {
  const headers = headerCells.map(normalizeHeader);
  const columns = {};
  Object.entries(COLUMN_ALIASES).forEach(([key, aliases]) => {
    const index = headers.findIndex((header) => aliases.includes(header));
    if (index > -1) columns[key] = index;
  });
  return columns;
}

function pad2(n) {
  return String(n).padStart(2, "0");
}

/** Cellule Excel ou CSV → texte attendu par l'API (dates JJ/MM/AAAA). */
function cellToText(value) {
  if (value == null) return "";
  if (value instanceof Date) {
    if (Number.isNaN(value.getTime())) return "";
    return `${pad2(value.getUTCDate())}/${pad2(value.getUTCMonth() + 1)}/${value.getUTCFullYear()}`;
  }
  return String(value).trim();
}

/**
 * Tableau de cellules (1re dimension = lignes) → factures.
 * @returns {{ rows: Array<{line, date, emetteur, numero, montant, tva, devise}>, error: string }}
 */
function parseTable(table) {
  const isEmpty = (cells) => !cells || cells.every((cell) => !cellToText(cell));
  if (!table.some((cells) => !isEmpty(cells))) return { rows: [], error: "Le fichier est vide." };

  let headerIndex = -1;
  let columns = {};
  let bestMissing = REQUIRED_COLUMNS;
  for (let i = 0; i < Math.min(table.length, HEADER_SEARCH_ROWS); i += 1) {
    if (isEmpty(table[i])) continue;
    const candidate = mapColumns(table[i]);
    const missing = REQUIRED_COLUMNS.filter((key) => candidate[key] == null);
    if (missing.length < bestMissing.length) {
      bestMissing = missing;
      headerIndex = i;
      columns = candidate;
    }
    if (!missing.length) break;
  }

  if (bestMissing.length) {
    return {
      rows: [],
      error: `Colonne(s) introuvable(s) : ${bestMissing.map((key) => COLUMN_LABELS[key]).join(", ")}. Utilisez le modèle fourni.`,
    };
  }

  const rows = [];
  for (let i = headerIndex + 1; i < table.length; i += 1) {
    const cells = table[i];
    if (isEmpty(cells)) continue;
    const cell = (key) => (columns[key] == null ? "" : cellToText(cells[columns[key]]));
    rows.push({
      line: i + 1,
      date: cell("date"),
      emetteur: cell("emetteur"),
      numero: cell("numero"),
      montant: cell("montant"),
      tva: cell("tva"),
      devise: cell("devise"),
    });
  }
  if (!rows.length) return { rows: [], error: "Aucune facture trouvée sous la ligne d'en-tête." };
  return { rows, error: "" };
}

function detectSeparator(headerLine) {
  const counts = [";", ",", "\t"].map((sep) => [sep, headerLine.split(sep).length]);
  counts.sort((a, b) => b[1] - a[1]);
  return counts[0][0];
}

/** Découpe une ligne CSV en respectant les guillemets (« "Société, SARL" »). */
function splitLine(line, sep) {
  const cells = [];
  let current = "";
  let quoted = false;
  for (let i = 0; i < line.length; i += 1) {
    const char = line[i];
    if (quoted) {
      if (char === '"' && line[i + 1] === '"') {
        current += '"';
        i += 1;
      } else if (char === '"') {
        quoted = false;
      } else {
        current += char;
      }
    } else if (char === '"') {
      quoted = true;
    } else if (char === sep) {
      cells.push(current.trim());
      current = "";
    } else {
      current += char;
    }
  }
  cells.push(current.trim());
  return cells;
}

export function parseFacturesRecuesCsv(text) {
  const lines = String(text || "")
    .replace(/^\uFEFF/, "")
    .split(/\r\n|\n|\r/);
  const firstLine = lines.find((line) => line.trim());
  if (!firstLine) return { rows: [], error: "Le fichier est vide." };
  const sep = detectSeparator(firstLine);
  return parseTable(lines.map((line) => (line.trim() ? splitLine(line, sep) : [])));
}

/** Fichier CSV ou .xlsx sélectionné → factures (bibliothèque Excel chargée à la demande). */
export async function readFacturesRecuesSpreadsheet(file) {
  const ext = file.name.split(".").pop()?.toLowerCase();
  if (ext === "xlsx") {
    try {
      const { readSheet } = await import("read-excel-file/browser");
      return parseTable(await readSheet(file));
    } catch {
      return { rows: [], error: "Fichier Excel illisible : vérifiez qu'il s'agit bien d'un classeur .xlsx." };
    }
  }
  return parseFacturesRecuesCsv(await file.text());
}

/** Modèle à remplir sous Excel (séparateur « ; », BOM pour les accents). */
export function buildFacturesRecuesTemplate() {
  const content = [
    "Date;Émetteur;Numéro de facture;Montant de la facture;Montant TVA;Devise",
    "15/03/2026;Fournisseur Exemple SARL;FA-2026-001;118000;18000;XOF",
    "20/03/2026;Supplier Europe SAS;INV-0042;1200,00;200,00;EUR",
  ].join("\r\n");
  return new Blob([`\uFEFF${content}`], { type: "text/csv;charset=utf-8" });
}
