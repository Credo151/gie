/** Mêmes règles que l'API (gie_api/src/utils/password.js). */
export const PASSWORD_MIN_LENGTH = 8;

export const PASSWORD_RULES = [
  {
    id: "length",
    label: `Au moins ${PASSWORD_MIN_LENGTH} caractères`,
    test: (v) => v.length >= PASSWORD_MIN_LENGTH,
  },
  { id: "lower", label: "Une lettre minuscule", test: (v) => /[a-z]/.test(v) },
  { id: "upper", label: "Une lettre majuscule", test: (v) => /[A-Z]/.test(v) },
  { id: "digit", label: "Un chiffre", test: (v) => /\d/.test(v) },
  {
    id: "special",
    label: "Un caractère spécial (@, #, !, …)",
    test: (v) => /[^A-Za-z0-9]/.test(v),
  },
];

export function evaluatePassword(value) {
  const password = String(value || "");
  return PASSWORD_RULES.map((rule) => ({ ...rule, ok: rule.test(password) }));
}

/** Premier problème bloquant, ou null si le mot de passe est acceptable. */
export function passwordProblem(value, { username, email } = {}) {
  const failed = evaluatePassword(value).find((r) => !r.ok);
  if (failed) return `Le mot de passe doit contenir : ${failed.label.toLowerCase()}`;

  const lower = String(value).toLowerCase();
  const identifiers = [username, String(email || "").split("@")[0]]
    .map((s) => String(s || "").trim().toLowerCase())
    .filter((s) => s.length >= 3);
  if (identifiers.some((id) => lower.includes(id))) {
    return "Le mot de passe ne doit pas contenir votre identifiant";
  }
  return null;
}
