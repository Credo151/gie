/** Première ligne logique du CSV (les retours à la ligne entre guillemets n'en sont pas). */
export function firstCsvRecord(text) {
  let quoted = false;
  let line = "";
  for (let i = 0; i < text.length; i += 1) {
    const char = text[i];
    if (char === '"') {
      if (quoted && text[i + 1] === '"') {
        line += '"';
        i += 1;
        continue;
      }
      quoted = !quoted;
    }
    if (!quoted && (char === "\n" || char === "\r")) break;
    line += char;
  }
  return line;
}

export function detectCsvSeparator(headerLine) {
  const counts = [";", ",", "\t"].map((sep) => [sep, headerLine.split(sep).length]);
  counts.sort((a, b) => b[1] - a[1]);
  return counts[0][0];
}

/**
 * Découpe tout le CSV, y compris les retours à la ligne à l'intérieur des guillemets.
 * Les lignes vides sont conservées pour que l'index corresponde à la ligne du fichier.
 */
export function parseCsvTable(text, sep) {
  const rows = [];
  let row = [];
  let current = "";
  let quoted = false;
  const pushCell = () => {
    row.push(current.trim());
    current = "";
  };
  const pushRow = () => {
    pushCell();
    rows.push(row);
    row = [];
  };

  for (let i = 0; i < text.length; i += 1) {
    const char = text[i];
    if (quoted) {
      if (char === '"' && text[i + 1] === '"') {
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
      pushCell();
    } else if (char === "\n" || char === "\r") {
      if (char === "\r" && text[i + 1] === "\n") i += 1;
      pushRow();
    } else {
      current += char;
    }
  }
  if (current.length || row.length) pushRow();
  return rows;
}

/** CSV avec en-tête → objets indexés par libellé de colonne (séparateur détecté). */
export function parseCsvObjects(text) {
  const source = String(text || "").replace(/^\uFEFF/, "");
  const header = firstCsvRecord(source).trim();
  if (!header) return [];
  const [headers = [], ...rows] = parseCsvTable(source, detectCsvSeparator(header)).filter(
    (cells) => cells.some(Boolean),
  );
  return rows.map((cells) =>
    Object.fromEntries(headers.map((h, i) => [h, cells[i] ?? ""])),
  );
}

/** Texte d'un fichier : UTF-8, sinon Windows-1252 (exports Excel français). */
export async function decodeTextFile(file) {
  const bytes = new Uint8Array(await file.arrayBuffer());
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  } catch {
    return new TextDecoder("windows-1252").decode(bytes);
  }
}
