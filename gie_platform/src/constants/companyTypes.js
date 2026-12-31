export const STANDALONE = "standalone";
export const HOLDING = "holding";
export const MOTHER = "mother";
export const SUBSIDIARY = "subsidiary";

export const COMPANY_TYPE_LABELS = {
  [STANDALONE]: "Autonome",
  [HOLDING]: "Siège / Groupe",
  [MOTHER]: "Entreprise mère",
  [SUBSIDIARY]: "Filiale",
};

export const COMPANY_TYPE_DESCRIPTIONS = {
  [STANDALONE]:
    "Entreprise indépendante sans filiales. Gestion classique sur un seul périmètre.",
  [HOLDING]:
    "Siège d'un groupe multinational. Peut créer des entreprises mères et superviser le groupe.",
  [MOTHER]:
    "Entreprise mère rattachée au siège. Peut créer et gérer ses propres filiales.",
  [SUBSIDIARY]:
    "Entité rattachée à une entreprise mère (ou au siège). Gère son propre périmètre RH et opérationnel.",
};

/**
 * Vue groupe : sièges et entreprises mères (pas les filiales).
 */
export function canShowGroupView(user) {
  return (
    user?.companyType === HOLDING ||
    user?.companyType === MOTHER ||
    Boolean(user?.hasGroupView) ||
    Boolean(user?.appointment?.groupView)
  );
}

/** Admin du groupe, ou admin d'une entreprise autonome : peut autoriser un employé. */
export function canGrantEmployeeAccess(user) {
  if (user?.impersonation) return false;
  if (user?.appointment?.kind === "secondary_admin") return true;
  if (isPdg(user)) return true;
  const admin = user?.role === "company_admin" || user?.role === "admin";
  return Boolean(admin && (user?.companyType === STANDALONE || !user?.companyType));
}

/** PDG du siège : administrateur principal, pas l'admin secondaire. */
export function isPdg(user) {
  return (
    user?.companyType === HOLDING &&
    (user?.role === "company_admin" || user?.role === "admin") &&
    user?.appointment?.kind !== "secondary_admin"
  );
}

/** Peut créer ou synchroniser des entités du groupe. */
export function canManageGroupEntities(user) {
  if (user?.appointment?.kind === "secondary_admin") return true;
  if (user?.role !== "company_admin" && user?.role !== "admin") return false;
  return user?.companyType === HOLDING || user?.companyType === MOTHER;
}

/** Admin du siège groupe (peut créer mères ou filiales d'une mère). */
export function isTopGroupAdmin(user) {
  return canManageGroupEntities(user) && user?.companyType === HOLDING;
}

/** Journal d'activité : réservé à l'administrateur du siège. */
export function canViewActivityJournal(user) {
  return isTopGroupAdmin(user);
}

/** Modifier, suspendre ou supprimer une autre entité : réservé à l'admin du siège. */
export function canManageOtherGroupEntities(user) {
  if (isReadOnlySession(user)) return false;
  return isTopGroupAdmin(user);
}

/** Admin d'une entreprise mère (ne crée que des filiales). */
export function isMotherAdmin(user) {
  return (
    user?.companyType === MOTHER &&
    (user?.role === "company_admin" || user?.role === "admin")
  );
}

/** Session « connecté en tant que » : consultation uniquement. */
export function isReadOnlySession(user) {
  return Boolean(user?.impersonation);
}

export function catalogOptionsFor(user) {
  return { groupView: user?.companyType !== SUBSIDIARY };
}

/** Nom de l'entreprise dont on gère les rôles et les comptes. */
export function ownCompanyName(user) {
  return user?.companyName || "cette entreprise";
}

function isCompanyAdminAccount(user) {
  return (
    user?.role === "company_admin" ||
    user?.role === "admin" ||
    user?.appointment?.kind === "secondary_admin"
  );
}

/** Dictionnaire, rôles et utilisateurs : admin d'entreprise ou nomination de groupe. */
export function canConsultAccessCatalog(user) {
  return isCompanyAdminAccount(user) || Boolean(user?.appointment?.kind);
}

/** Créer des comptes et déléguer : mêmes personnes que la consultation. */
export function canManageCompanyUsers(user) {
  return canConsultAccessCatalog(user);
}

/** L'admin du siège, ou d'une entreprise autonome, peut modifier le dictionnaire. */
export function canEditPermissionDictionary(user) {
  if (isReadOnlySession(user)) return false;
  if (!isCompanyAdminAccount(user)) return false;
  return user?.companyType === HOLDING || user?.companyType === STANDALONE || !user?.companyType;
}

/**
 * Créer ou modifier des rôles : siège, admin secondaire, ou entreprise autonome.
 * Mères, filiales et autres nominations consultent seulement.
 */
export function canEditCompanyRoles(user) {
  return canEditPermissionDictionary(user);
}

/** Accès au journal d'activité et au périmètre utilisateurs. */
export function canOpenOrganisation(user) {
  return canConsultAccessCatalog(user);
}

/** Rôles de groupe : siège, admin secondaire, directeurs de pays ou régionaux. */
export function canManageNominations(user) {
  if (isPdg(user) || user?.appointment?.kind === "secondary_admin") return true;
  const kind = user?.appointment?.kind;
  return kind === "country" || kind === "regional";
}
