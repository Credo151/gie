const UNITES = [
  "zéro", "un", "deux", "trois", "quatre", "cinq", "six", "sept", "huit", "neuf",
  "dix", "onze", "douze", "treize", "quatorze", "quinze", "seize",
  "dix-sept", "dix-huit", "dix-neuf",
];
const DIZAINES = ["", "", "vingt", "trente", "quarante", "cinquante", "soixante"];

/** 0 à 99, orthographe traditionnelle (vingt et un, soixante-dix, quatre-vingts). */
function moinsDeCent(n) {
  if (n < 20) return UNITES[n];
  if (n < 70) {
    const d = Math.floor(n / 10);
    const u = n % 10;
    if (u === 0) return DIZAINES[d];
    if (u === 1) return `${DIZAINES[d]} et un`;
    return `${DIZAINES[d]}-${UNITES[u]}`;
  }
  if (n < 80) {
    if (n === 71) return "soixante et onze";
    return `soixante-${UNITES[n - 60]}`;
  }
  if (n === 80) return "quatre-vingts";
  return `quatre-vingt-${UNITES[n - 80]}`;
}

/** 0 à 999. `final` : le nombre termine l'expression (accord de « cents » / « quatre-vingts »). */
function moinsDeMille(n, final) {
  const c = Math.floor(n / 100);
  const r = n % 100;
  let reste = r ? moinsDeCent(r) : "";
  if (!final && reste === "quatre-vingts") reste = "quatre-vingt";
  if (c === 0) return reste;
  const cent = c === 1 ? "cent" : `${UNITES[c]} cent${!r && final ? "s" : ""}`;
  return reste ? `${cent} ${reste}` : cent;
}

function entierEnLettres(n) {
  if (n === 0) return "zéro";
  const parts = [];
  const echelles = [
    [1e9, "milliard"],
    [1e6, "million"],
  ];
  let reste = n;
  for (const [valeur, nom] of echelles) {
    const q = Math.floor(reste / valeur);
    if (q) {
      parts.push(`${moinsDeMille(q, true)} ${nom}${q > 1 ? "s" : ""}`);
      reste %= valeur;
    }
  }
  const milliers = Math.floor(reste / 1000);
  if (milliers) {
    parts.push(milliers === 1 ? "mille" : `${moinsDeMille(milliers, false)} mille`);
    reste %= 1000;
  }
  if (reste) parts.push(moinsDeMille(reste, true));
  return parts.join(" ");
}

const DEVISES = {
  XOF: "francs CFA",
  XAF: "francs CFA",
  FCFA: "francs CFA",
  CFA: "francs CFA",
  EUR: "euros",
  USD: "dollars",
  GNF: "francs guinéens",
  CDF: "francs congolais",
  MAD: "dirhams",
};

/**
 * « 12 500,50 » XOF → « douze mille cinq cents francs CFA et cinquante centimes ».
 */
export function montantEnLettres(montant, devise = "") {
  const value = Math.abs(Number(montant) || 0);
  let entier = Math.floor(value);
  let centimes = Math.round((value - entier) * 100);
  if (centimes === 100) {
    entier += 1;
    centimes = 0;
  }
  const code = String(devise || "").trim().toUpperCase();
  let nomDevise = DEVISES[code] ?? code;
  if (entier < 2 && DEVISES[code]) nomDevise = nomDevise.replace(/^(\S+)s\b/, "$1");
  let texte = entierEnLettres(entier);
  // « un million de francs », mais « un million deux cents francs ».
  if (nomDevise && /(million|milliard)s?$/.test(texte)) texte += " de";
  texte = nomDevise ? `${texte} ${nomDevise}` : texte;
  if (centimes) texte += ` et ${entierEnLettres(centimes)} centime${centimes > 1 ? "s" : ""}`;
  return texte.charAt(0).toUpperCase() + texte.slice(1);
}
