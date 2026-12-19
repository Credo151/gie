import { bulletinCurrency, convertCurrency, normalizeCurrencyCode } from "./currency";

const countryKey = (value) =>
  String(value || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .trim()
    .toLowerCase();

/** Pays dont la page paie affiche la masse salariale décomposée par poste. */
export function hasPayrollBreakdown(country) {
  return countryKey(country) === "benin";
}

function groupOf(line) {
  const nom = String(line?.nom || "");
  if (/^\s*cnss\b/i.test(nom)) return { key: "cnss", label: "CNSS" };
  if (/\bits\b/i.test(nom)) return { key: "its", label: "ITS" };
  if (/\bvps\b/i.test(nom)) return { key: "vps", label: "VPS" };
  return { key: `rubrique:${nom.toLowerCase()}`, label: nom || "Cotisation" };
}

const ORDER = ["cnss", "its", "vps"];

/**
 * Masse salariale = brut des bulletins, réparti entre les parts salariales
 * (cotisations, impôts, retenues) et le net versé : la masse est la somme exacte
 * des postes. Les charges patronales s'ajoutent au brut et sont donc à part.
 */
export function payrollBreakdown(bulletins, companyCurrency, exchange) {
  const target = normalizeCurrencyCode(companyCurrency) || "XOF";
  const groups = new Map();
  let brut = 0;
  let horsBrut = 0;
  let net = 0;
  let autresRetenues = 0;
  let nonDetaille = 0;
  let charges = 0;
  let complete = true;

  const toTarget = (amount, code) => {
    const value = Number(amount) || 0;
    if (!value || code === target) return value;
    const result = convertCurrency(value, code, target, exchange);
    if (!result) {
      complete = false;
      return 0;
    }
    return result.amount;
  };

  for (const bulletin of bulletins || []) {
    const code = bulletinCurrency(bulletin, target);
    brut += toTarget(bulletin.salaireBrut, code);
    net += toTarget(bulletin.netAPayer, code);
    charges += toTarget(bulletin.chargesPatronales, code);
    const snapshot = bulletin.fiscalSnapshot;
    if (!snapshot) {
      nonDetaille += toTarget(bulletin.retenues, code);
      continue;
    }
    horsBrut += toTarget((Number(snapshot.gainsNonSoumis) || 0) + (Number(snapshot.arrondi) || 0), code);
    for (const line of snapshot.cotisations || []) {
      const salarie = toTarget(line.montantSalarial, code);
      if (!salarie) continue;
      const { key, label } = groupOf(line);
      const group = groups.get(key) || { key, label, total: 0, base: 0, arrondiBase: false };
      group.total += salarie;
      if (line.type === "bareme" && line.base != null) {
        group.base += toTarget(line.base, code);
        group.arrondiBase = true;
      }
      groups.set(key, group);
    }
    for (const retenue of snapshot.retenuesEmploye || []) {
      autresRetenues += toTarget(retenue.montant, code);
    }
  }

  const rank = (key) => {
    const index = ORDER.indexOf(key);
    return index === -1 ? ORDER.length : index;
  };
  const postes = [...groups.values()].sort(
    (a, b) => rank(a.key) - rank(b.key) || a.label.localeCompare(b.label, "fr"),
  );

  if (autresRetenues) {
    postes.push({ key: "retenues", label: "Autres retenues", total: autresRetenues });
  }
  if (nonDetaille) {
    postes.push({ key: "non-detaille", label: "Retenues non détaillées", total: nonDetaille });
  }
  postes.push({ key: "net", label: "Net versé aux employés", total: net });

  return {
    currency: target,
    complete,
    postes,
    brut,
    horsBrut,
    masse: postes.reduce((sum, p) => sum + p.total, 0),
    chargesPatronales: charges,
    coutTotal: brut + horsBrut + charges,
  };
}
