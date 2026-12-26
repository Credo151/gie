/**
 * Mère / filiale créée dans Quitus puis reçue par GIE (ou l'inverse), avec `autoApprove: true`.
 *
 * Pas de file « En examen » : le siège est déjà validé. Le rattachement se fait par
 * `parentQuitusSocieteId` (société Quitus du parent), que GIE retrouve lui-même.
 * Deux e-mails au total, choisis par le métier : celui de Quitus (mot de passe Quitus) et celui de GIE
 * (« Définir mon mot de passe » pour GIE), envoyé ici.
 *
 * Codes d'erreur (relus par Quitus) :
 * - 409 `parent_non_relie` : le parent n'est pas encore relié à GIE → Quitus relance plus tard.
 * - 422 / 400 / 403 / 404 : refus définitif → Quitus ne relance pas.
 */
import { one } from "../db/client.js";
import { MOTHER, SUBSIDIARY } from "../constants/companyTypes.js";
import { PLATFORM_STAFF_ROLES } from "../constants/roles.js";
import { createCompany, getCompanyQuitusLink, setCompanyQuitusLink } from "./companiesService.js";
import { sendCompanyAdminCredentialsEmail } from "./mailService.js";

const TYPES_AUTO = [MOTHER, SUBSIDIARY];

function erreur(status, message, code) {
  const err = new Error(message);
  err.status = status;
  err.code = code;
  return err;
}

function texte(valeur) {
  return String(valeur ?? "").trim();
}

/**
 * Vérification préalable (lecture seule) : l'e-mail peut-il recevoir un compte GIE ?
 * Même règle que la création : un compte désactivé ou orphelin est réutilisable,
 * un compte actif rattaché à une entreprise existante ne l'est pas.
 * Un compte de l'équipe GIE (sans entreprise) n'est jamais réutilisable, même désactivé.
 */
export async function emailDisponibleGie(email) {
  const existant = await one(
    `SELECT u.id, u.status, u.role, u.company_id, c.id AS company_row_id, c.deleted_at
     FROM users u
     LEFT JOIN companies c ON c.id = u.company_id
     WHERE lower(u.email) = ?`,
    [email],
  );
  if (!existant) return true;
  if (PLATFORM_STAFF_ROLES.includes(existant.role)) return false;
  if (existant.status === "disabled" || !existant.company_id || !existant.company_row_id || existant.deleted_at) {
    return true;
  }
  return false;
}

/** Société GIE reliée à une société Quitus, ou null. */
async function societeGieParQuitus(quitusSocieteId) {
  return one(
    "SELECT id, status, deleted_at FROM companies WHERE quitus_societe_id = ? AND deleted_at IS NULL LIMIT 1",
    [quitusSocieteId],
  );
}

/**
 * Crée (ou confirme) la mère / filiale. Retourne { etat, gieCompanyId, companyId }.
 * `etat` : "creee" (201) ou "deja_connue" (200, idempotent sur quitusSocieteId).
 */
export async function creerEntiteAutoApprouvee(payload = {}, audit = {}) {
  const type = texte(payload.companyType || payload.organizationType).toLowerCase();
  if (!TYPES_AUTO.includes(type)) {
    throw erreur(400, "companyType doit être « mother » ou « subsidiary »", "type_invalide");
  }
  const quitusSocieteId = texte(payload.quitusSocieteId || payload.companyId).slice(0, 80);
  const parentQuitusSocieteId = texte(payload.parentQuitusSocieteId).slice(0, 80);
  const companyName = texte(payload.companyName || payload.legalName).slice(0, 160);
  const contactName = texte(payload.contactName || companyName).slice(0, 120);
  const contactEmail = texte(payload.contactEmail).toLowerCase().slice(0, 160);
  if (!quitusSocieteId || !parentQuitusSocieteId || !companyName) {
    throw erreur(400, "quitusSocieteId, parentQuitusSocieteId et companyName sont requis", "champs_requis");
  }
  if (!contactEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(contactEmail)) {
    throw erreur(400, "Email de contact valide requis", "email_invalide");
  }

  // Idempotence : une demande déjà traitée renvoie la société existante.
  const deja = await societeGieParQuitus(quitusSocieteId);
  if (deja) {
    return { etat: "deja_connue", gieCompanyId: String(deja.id), companyId: deja.id };
  }

  // Le parent est retrouvé par sa société Quitus : il doit être actif et déjà relié à ce dossier.
  const parent = await societeGieParQuitus(parentQuitusSocieteId);
  if (!parent) {
    throw erreur(409, "Entreprise parente non reliée à GIE : demande à rejouer", "parent_non_relie");
  }
  if (parent.status !== "active") {
    throw erreur(422, "Entreprise parente suspendue dans GIE", "parent_suspendu");
  }
  const lien = await getCompanyQuitusLink(parent.id);
  if (String(lien?.societeId || "") !== parentQuitusSocieteId) {
    throw erreur(409, "Entreprise parente non reliée à cette société Quitus", "parent_non_relie");
  }

  const modules = Array.isArray(payload.gieModules)
    ? payload.gieModules
    : Array.isArray(payload.modules)
      ? payload.modules
      : [];
  const telephone = texte(payload.companyPhone || payload.phone);
  let cree;
  try {
    cree = await createCompany(
      {
        name: companyName,
        companyType: type,
        parentId: parent.id,
        adminEmail: contactEmail,
        adminFullName: contactName,
        email: contactEmail,
        country: texte(payload.country || payload.countryCode),
        city: texte(payload.city),
        address: texte(payload.address),
        companyPhone: telephone,
        phone: telephone,
        taxId: texte(payload.taxId),
        contactRole: "Administrateur",
        modules,
        withQuitus: true,
      },
      { actorName: audit.actorName || "Quitus", ipAddress: audit.ipAddress },
      // Pas d'accusé de réception ni d'e-mail différé : l'e-mail d'accès est envoyé plus bas.
      { sendCredentialsEmail: false },
    );
  } catch (err) {
    if (err?.status === 409) {
      // Un compte GIE existe déjà avec cet e-mail : un compte GIE ne sert qu'une entreprise.
      throw erreur(422, "Cet e-mail a déjà un compte GIE : rattachement impossible", "email_deja_utilise");
    }
    throw err;
  }

  const gieCompanyId = cree.company.id;
  await setCompanyQuitusLink(
    gieCompanyId,
    {
      societeId: quitusSocieteId,
      legalName: companyName,
      countryCode: texte(payload.countryCode || payload.country),
      groupeLibelle: companyName,
    },
    { actorName: audit.actorName || "Quitus", ipAddress: audit.ipAddress },
  );

  // E-mail GIE « Définir mon mot de passe » (lien valable 7 jours), envoyé tout de suite.
  // Un échec d'envoi ne défait pas la création : il est seulement signalé dans les logs.
  const admin = cree.adminAccount;
  if (admin) {
    try {
      const mail = await sendCompanyAdminCredentialsEmail({
        to: admin.email,
        fullName: admin.fullName,
        username: admin.username,
        temporaryPassword: admin.temporaryPassword,
        companyName,
        companyType: type,
        userId: admin.id,
        tokenVersion: admin.tokenVersion ?? 0,
      });
      if (!mail?.sent && !mail?.simulated) {
        console.warn(`[quitus] e-mail GIE non envoyé pour l'entreprise ${gieCompanyId}`, mail?.error || "");
      }
    } catch (err) {
      console.warn(`[quitus] e-mail GIE en échec pour l'entreprise ${gieCompanyId}`, err?.message || "");
    }
  }

  return { etat: "creee", gieCompanyId: String(gieCompanyId), companyId: gieCompanyId };
}
