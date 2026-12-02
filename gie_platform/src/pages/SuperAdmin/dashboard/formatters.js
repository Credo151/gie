/** Montant dans la devise de la filiale (compact par défaut : 34,6 M). */
export function formatMoney(value, currency = "EUR", { compact = true } = {}) {
  const n = Number(value);
  if (!Number.isFinite(n)) return "—";
  try {
    return new Intl.NumberFormat("fr-FR", {
      style: "currency",
      currency,
      notation: compact ? "compact" : "standard",
      maximumFractionDigits: compact ? 1 : 0,
    }).format(n);
  } catch {
    return `${Math.round(n).toLocaleString("fr-FR")} ${currency}`;
  }
}

/** Montant complet scindé : nombre (« 1 417 520 000 ») et unité monétaire (« F CFA »). */
export function formatMoneyParts(value, currency = "EUR") {
  const n = Number(value);
  if (!Number.isFinite(n)) return { nombre: "—", unite: "" };
  try {
    const parts = new Intl.NumberFormat("fr-FR", {
      style: "currency",
      currency,
      maximumFractionDigits: 0,
    }).formatToParts(n);
    const unite = parts
      .filter((p) => p.type === "currency")
      .map((p) => p.value)
      .join("");
    const nombre = parts
      .filter((p) => p.type !== "currency" && p.type !== "literal")
      .map((p) => p.value)
      .join("")
      .replace(/\u202f/g, "\u00a0")
      .trim();
    return { nombre, unite };
  } catch {
    return { nombre: Math.round(n).toLocaleString("fr-FR"), unite: currency };
  }
}
export function formatNumber(value) {
  const n = Number(value);
  return Number.isFinite(n) ? n.toLocaleString("fr-FR") : "—";
}

export function formatPercent(value, { signed = false } = {}) {
  const n = Number(value);
  if (!Number.isFinite(n)) return "—";
  const txt = `${Math.abs(n * 100).toLocaleString("fr-FR", {
    maximumFractionDigits: 1,
  })} %`;
  if (!signed) return n < 0 ? `-${txt}` : txt;
  return `${n < 0 ? "−" : "+"}${txt}`;
}


