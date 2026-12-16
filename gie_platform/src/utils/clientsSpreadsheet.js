/**
 * Import / export clients (Excel .xlsx ou CSV).
 * Les en-têtes du modèle GIE et ceux d'un export GeoPOS (name, company, phone…)
 * sont reconnus, dans n'importe quel ordre. Les colonnes inutilisables
 * (photo, solde, identifiant source, date d'inscription…) sont ignorées.
 */
import { COUNTRIES_FOR_SELECT, formatClientMatricule, getCountryLabelFr, resolveBillingCountryIso2 } from "./countryIso";

const EMPTY_TOKENS = new Set(["null", "n a", "na", "none", "nil", "n/a"]);

/** Colonnes du classeur. `header` est le libellé exporté ; `aliases` sert à l'import. */
const FIELDS = [
  {
    key: "nom",
    header: "Nom du contact",
    width: 28,
    aliases: ["nom du contact", "nom", "name", "fullname", "full name", "nom prenom", "nom et prenom"],
  },
  {
    key: "entreprise",
    header: "Entreprise",
    width: 28,
    aliases: ["entreprise", "company", "societe", "raison sociale"],
  },
  {
    key: "telephone",
    header: "Téléphone",
    width: 18,
    aliases: ["telephone", "phone", "tel"],
  },
  {
    key: "email",
    header: "E-mail",
    width: 32,
    aliases: ["e mail", "email", "mail", "adresse mail"],
  },
  {
    key: "adresse",
    header: "Adresse",
    width: 40,
    aliases: ["adresse", "address"],
  },
  {
    key: "ville",
    header: "Ville",
    width: 18,
    aliases: ["ville", "city"],
  },
  {
    key: "region",
    header: "Région",
    width: 18,
    aliases: ["region"],
  },
  {
    key: "pays",
    header: "Pays",
    width: 22,
    aliases: ["pays", "country", "country iso2", "countryiso2"],
  },
  {
    key: "boite",
    header: "Boîte postale",
    width: 16,
    aliases: ["boite postale", "postbox", "bp", "mailbox"],
  },
  {
    key: "nif",
    header: "NIF",
    width: 22,
    aliases: ["nif", "taxid", "tax id", "numero fiscal", "identifiant fiscal"],
  },
  {
    key: "code",
    header: "Code commercial",
    width: 18,
    aliases: ["code commercial", "code externe", "user code"],
  },
  {
    key: "nomLivraison",
    header: "Nom livraison",
    width: 24,
    aliases: ["nom livraison", "name s"],
  },
  {
    key: "telephoneLivraison",
    header: "Téléphone livraison",
    width: 20,
    aliases: ["telephone livraison", "phone s"],
  },
  {
    key: "emailLivraison",
    header: "E-mail livraison",
    width: 32,
    aliases: ["e mail livraison", "email livraison", "email s"],
  },
  {
    key: "adresseLivraison",
    header: "Adresse livraison",
    width: 40,
    aliases: ["adresse livraison", "address s"],
  },
  {
    key: "villeLivraison",
    header: "Ville livraison",
    width: 18,
    aliases: ["ville livraison", "city s"],
  },
  {
    key: "regionLivraison",
    header: "Région livraison",
    width: 18,
    aliases: ["region livraison", "region s"],
  },
  {
    key: "paysLivraison",
    header: "Pays livraison",
    width: 22,
    aliases: ["pays livraison", "country s"],
  },
  {
    key: "boiteLivraison",
    header: "Boîte postale livraison",
    width: 22,
    aliases: ["boite postale livraison", "postbox s"],
  },
];

const EXPORT_COLUMNS = [
  { key: "matricule", header: "Matricule", width: 16 },
  ...FIELDS.map(({ key, header, width }) => ({ key, header, width })),
];

/** Noms anglais ou abrégés absents du référentiel français. */
const COUNTRY_ALIASES = {
  cameroon: "CM",
  india: "IN",
  china: "CN",
  belgium: "BE",
  germany: "DE",
  lebanon: "LB",
  netherlands: "NL",
  holland: "NL",
  "central african republic": "CF",
  "democratic republic of the congo": "CD",
  "dr congo": "CD",
  drc: "CD",
  "rd congo": "CD",
  "r d congo": "CD",
  rdc: "CD",
  "congo kinshasa": "CD",
  "republique democratique du congo": "CD",
  "republic of the congo": "CG",
  "congo brazzaville": "CG",
  "republique du congo": "CG",
};

const frenchByName = new Map();
COUNTRIES_FOR_SELECT.forEach((country) => {
  const key = normalizeHeader(country.nameFr);
  if (!frenchByName.has(key)) frenchByName.set(key, country.iso2);
});

const HEADER_SEARCH_ROWS = 8;

function normalizeHeader(value) {
  return String(value ?? "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

function cellToText(value) {
  if (value == null || value instanceof Date) return "";
  if (typeof value === "number" && Number.isFinite(value)) {
    return Number.isInteger(value) ? value.toFixed(0) : String(value);
  }
  return String(value).replace(/\s*\n\s*/g, " ").replace(/[ \t]+/g, " ").trim();
}

function cleanCell(value) {
  const text = cellToText(value);
  if (!text) return "";
  const key = normalizeHeader(text);
  if (!key || key === "0" || EMPTY_TOKENS.has(key)) return "";
  return text;
}

function mapColumns(headerCells) {
  const headers = headerCells.map((cell) => normalizeHeader(cellToText(cell)));
  const columns = {};
  FIELDS.forEach((field) => {
    const index = headers.findIndex((header) => field.aliases.includes(header));
    if (index > -1) columns[field.key] = index;
  });
  return columns;
}

function resolveCountry(raw) {
  const text = cleanCell(raw);
  if (!text) return { iso: "", label: "" };
  const upper = text.toUpperCase();
  if (/^[A-Z]{2}$/.test(upper) && getCountryLabelFr(upper)) {
    return { iso: upper, label: getCountryLabelFr(upper) };
  }
  const key = normalizeHeader(text);
  const fromFrench = frenchByName.get(key);
  if (fromFrench) return { iso: fromFrench, label: getCountryLabelFr(fromFrench) };
  const fromAlias = COUNTRY_ALIASES[key];
  if (fromAlias) return { iso: fromAlias, label: getCountryLabelFr(fromAlias) };
  return { iso: "", label: text };
}

function joinAddress(street, city, region, countryLabel) {
  return [street, city, region, countryLabel].filter(Boolean).join(", ");
}

function rowToClient(cell) {
  const nom = cleanCell(cell("nom"));
  const entreprise = cleanCell(cell("entreprise"));
  const telephone = cleanCell(cell("telephone"));
  const email = cleanCell(cell("email"));
  const adresseRue = cleanCell(cell("adresse"));
  const ville = cleanCell(cell("ville"));
  const region = cleanCell(cell("region"));
  const pays = resolveCountry(cell("pays"));
  const boite = cleanCell(cell("boite"));
  const nif = cleanCell(cell("nif"));
  const code = cleanCell(cell("code"));

  const contact = nom || entreprise;
  if (!contact || (!email && !telephone)) return null;

  const nomLivraison = cleanCell(cell("nomLivraison"));
  const telephoneLivraison = cleanCell(cell("telephoneLivraison"));
  const emailLivraison = cleanCell(cell("emailLivraison"));
  const adresseLivraison = cleanCell(cell("adresseLivraison"));
  const villeLivraison = cleanCell(cell("villeLivraison"));
  const regionLivraison = cleanCell(cell("regionLivraison"));
  const paysLivraison = resolveCountry(cell("paysLivraison"));
  const boiteLivraison = cleanCell(cell("boiteLivraison"));
  const hasShipping = [
    nomLivraison,
    telephoneLivraison,
    emailLivraison,
    adresseLivraison,
    villeLivraison,
    regionLivraison,
    paysLivraison.iso || paysLivraison.label,
    boiteLivraison,
  ].some(Boolean);

  const billing = {
    contactName: contact,
    entreprise,
    address: adresseRue,
    region,
    mailbox: boite,
    taxId: nif,
    city: ville,
    countryIso2: pays.iso,
    country: pays.label,
  };

  const shipping = hasShipping
    ? {
        contactName: nomLivraison || contact,
        entreprise,
        address: adresseLivraison,
        region: regionLivraison,
        mailbox: boiteLivraison || boite,
        taxId: nif,
        city: villeLivraison,
        countryIso2: paysLivraison.iso,
        country: paysLivraison.label,
        phone: telephoneLivraison,
        email: emailLivraison,
      }
    : {
        contactName: contact,
        entreprise,
        address: adresseRue,
        region,
        mailbox: boite,
        taxId: nif,
        city: ville,
        countryIso2: pays.iso,
        country: pays.label,
        phone: telephone,
        email,
      };

  const crmExtended = {
    stats: { wallet: "—", expenses: "—", totalDue: "—", discount: "—" },
    billing,
    shipping,
    other: {
      rabais: "",
      devise: "",
      nif,
      groupeClient: "",
    },
    documents: [],
  };
  if (code) crmExtended.external = { code };

  return {
    nom: contact,
    adresse: joinAddress(adresseRue, ville, region, pays.label),
    telephone,
    email,
    entrepotId: "",
    crmExtended,
  };
}

/**
 * Tableau de cellules → clients prêts pour l'API.
 * @returns {{ rows: object[], skipped: number, error: string }}
 */
export function parseClientsTable(table) {
  const isEmpty = (cells) => !cells || cells.every((cell) => !cellToText(cell));
  if (!Array.isArray(table) || !table.some((cells) => !isEmpty(cells))) {
    return { rows: [], skipped: 0, error: "Le fichier est vide." };
  }

  let headerIndex = -1;
  let columns = {};
  for (let i = 0; i < Math.min(table.length, HEADER_SEARCH_ROWS); i += 1) {
    if (isEmpty(table[i])) continue;
    const candidate = mapColumns(table[i]);
    if (candidate.nom != null) {
      headerIndex = i;
      columns = candidate;
      break;
    }
  }

  if (headerIndex < 0) {
    return {
      rows: [],
      skipped: 0,
      error: "Colonne « Nom du contact » introuvable. Utilisez le fichier Excel exporté, ou un export contenant la colonne name.",
    };
  }

  const rows = [];
  let skipped = 0;
  for (let i = headerIndex + 1; i < table.length; i += 1) {
    const cells = table[i];
    if (isEmpty(cells)) continue;
    const cell = (key) => (columns[key] == null ? "" : cells[columns[key]]);
    const client = rowToClient(cell);
    if (!client) {
      skipped += 1;
      continue;
    }
    rows.push(client);
  }

  if (!rows.length) {
    return {
      rows: [],
      skipped,
      error: skipped
        ? "Aucune ligne importable : chaque client doit avoir un nom, et un e-mail ou un téléphone."
        : "Aucune ligne de client sous l'en-tête.",
    };
  }

  return { rows, skipped, error: "" };
}

function firstRecord(text) {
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

function detectSeparator(headerLine) {
  const counts = [";", ",", "\t"].map((sep) => [sep, headerLine.split(sep).length]);
  counts.sort((a, b) => b[1] - a[1]);
  return counts[0][0];
}

/** Découpe tout le CSV, y compris les retours à la ligne à l'intérieur des guillemets. */
function parseCsvTable(text, sep) {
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
    if (row.some((cell) => cell)) rows.push(row);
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

export function parseClientsCsv(text) {
  const source = String(text || "").replace(/^\uFEFF/, "");
  const header = firstRecord(source).trim();
  if (!header) return { rows: [], skipped: 0, error: "Le fichier est vide." };
  return parseClientsTable(parseCsvTable(source, detectSeparator(header)));
}

async function decodeSpreadsheetText(file) {
  const bytes = new Uint8Array(await file.arrayBuffer());
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  } catch {
    return new TextDecoder("windows-1252").decode(bytes);
  }
}

/** Fichier .xlsx, .csv ou .txt → clients. */
export async function readClientsSpreadsheet(file) {
  const ext = String(file?.name || "").split(".").pop()?.toLowerCase();
  if (ext === "xlsx") {
    try {
      const { readSheet } = await import("read-excel-file/browser");
      return parseClientsTable(await readSheet(file));
    } catch {
      return {
        rows: [],
        skipped: 0,
        error: "Fichier Excel illisible. Vérifiez qu'il s'agit bien d'un classeur .xlsx.",
      };
    }
  }
  if (ext === "csv" || ext === "txt") {
    return parseClientsCsv(await decodeSpreadsheetText(file));
  }
  return {
    rows: [],
    skipped: 0,
    error: "Format non reconnu. Utilisez un fichier Excel (.xlsx) ou CSV.",
  };
}

function textOrEmpty(value) {
  return String(value ?? "").trim();
}

/** Ligne d'export alignée sur les colonnes du modèle. */
export function clientToExportRow(client) {
  const bill = client?.crmExtended?.billing || {};
  const ship = client?.crmExtended?.shipping || {};
  const other = client?.crmExtended?.other || {};
  const iso = resolveBillingCountryIso2(client);
  const paysLivraison = String(ship.countryIso2 || "").trim().toUpperCase();
  return {
    matricule: formatClientMatricule(iso, client?.id),
    nom: textOrEmpty(bill.contactName) || textOrEmpty(client?.nom),
    entreprise: textOrEmpty(bill.entreprise),
    telephone: textOrEmpty(client?.telephone),
    email: textOrEmpty(client?.email),
    adresse: textOrEmpty(bill.address) || textOrEmpty(client?.adresse),
    ville: textOrEmpty(bill.city),
    region: textOrEmpty(bill.region),
    pays: (iso && getCountryLabelFr(iso)) || textOrEmpty(bill.country),
    boite: textOrEmpty(bill.mailbox),
    nif: textOrEmpty(other.nif) || textOrEmpty(bill.taxId),
    code: textOrEmpty(client?.crmExtended?.external?.code),
    nomLivraison: textOrEmpty(ship.contactName),
    telephoneLivraison: textOrEmpty(ship.phone),
    emailLivraison: textOrEmpty(ship.email),
    adresseLivraison: textOrEmpty(ship.address),
    villeLivraison: textOrEmpty(ship.city),
    regionLivraison: textOrEmpty(ship.region),
    paysLivraison: (paysLivraison && getCountryLabelFr(paysLivraison)) || textOrEmpty(ship.country),
    boiteLivraison: textOrEmpty(ship.mailbox),
  };
}

/** Télécharge `clients.xlsx` (en-têtes seuls si la liste est vide). */
export async function downloadClientsWorkbook(clients) {
  const { default: writeXlsxFile } = await import("write-excel-file/browser");
  const header = EXPORT_COLUMNS.map((column) => ({
    value: column.header,
    fontWeight: "bold",
  }));
  const body = (clients || []).map((client) => {
    const values = clientToExportRow(client);
    return EXPORT_COLUMNS.map((column) => values[column.key] || null);
  });
  const blob = await writeXlsxFile(
    [header, ...body],
    {
      sheet: "Clients",
      columns: EXPORT_COLUMNS.map((column) => ({ width: column.width })),
    },
    { worker: false },
  ).toBlob();

  const link = document.createElement("a");
  const url = URL.createObjectURL(blob);
  link.href = url;
  link.download = "clients.xlsx";
  link.click();
  URL.revokeObjectURL(url);
}
