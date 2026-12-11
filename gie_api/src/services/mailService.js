import nodemailer from "nodemailer";
import { config } from "../config.js";

function buildCredentialsEmail({ fullName, email, username, temporaryPassword }) {
  const loginUrl = `${config.appPublicUrl.replace(/\/$/, "")}/login`;

  const subject = "Vos accès au portail collaborateur GIE";
  const text = `Bonjour ${fullName},

Votre compte sur le portail collaborateur GIE a été créé par le service RH.

Identifiants de connexion :
- Email : ${email}
- Identifiant : ${username}
- Mot de passe temporaire : ${temporaryPassword}

Connectez-vous sur : ${loginUrl}

Nous vous recommandons de changer votre mot de passe après votre première connexion.

Cordialement,
L'équipe RH — GIE`;

  return { subject, text };
}

function mailConfigured() {
  const provider = config.mail?.provider;
  if (provider === "resend" && config.mail?.resendApiKey) return "resend";
  if (config.mail?.resendApiKey && !config.smtp?.host) return "resend";
  if (config.smtp?.host) return "smtp";
  return null;
}

async function sendViaResend({ to, subject, text, html }) {
  const from = config.mail.from || config.smtp.from;
  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${config.mail.resendApiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      from,
      to: [to],
      subject,
      text,
      ...(html ? { html } : {}),
    }),
  });
  if (!res.ok) {
    const detail = (await res.text()).slice(0, 300);
    throw new Error(`Resend ${res.status}: ${detail}`);
  }
  return { sent: true, provider: "resend" };
}

async function sendViaSmtp({ to, subject, text, html }) {
  const transporter = nodemailer.createTransport({
    host: config.smtp.host,
    port: config.smtp.port,
    secure: config.smtp.secure,
    auth:
      config.smtp.user && config.smtp.pass
        ? { user: config.smtp.user, pass: config.smtp.pass }
        : undefined,
  });
  await transporter.sendMail({
    from: config.mail.from || config.smtp.from,
    to,
    subject,
    text,
    ...(html ? { html } : {}),
  });
  return { sent: true, provider: "smtp" };
}

/**
 * Envoi unifié : Resend → SMTP → simulation (log).
 * @returns {Promise<{ sent: boolean, simulated?: boolean, provider?: string, error?: string }>}
 */
export async function deliverMail({ to, subject, text, html, label }) {
  const mode = mailConfigured();
  if (!mode) {
    console.log(`[mail:simulated] ${label || subject} pour ${to} — mail non configuré`);
    return { sent: false, simulated: true };
  }
  try {
    if (mode === "resend") {
      return await sendViaResend({ to, subject, text, html });
    }
    return await sendViaSmtp({ to, subject, text, html });
  } catch (err) {
    console.error("[mail:error]", err.message);
    return { sent: false, error: err.message };
  }
}

/**
 * Envoie les identifiants par email. Sans mail configuré, simule l'envoi (log console).
 * @returns {Promise<{ sent: boolean, simulated?: boolean, error?: string }>}
 */
export async function sendEmployeeCredentialsEmail({
  to,
  fullName,
  username,
  temporaryPassword,
}) {
  const { subject, text } = buildCredentialsEmail({
    fullName,
    email: to,
    username,
    temporaryPassword,
  });
  return deliverMail({ to, subject, text, label: "Identifiants employé" });
}

/**
 * Identifiants d'un gestionnaire créé par l'administrateur de l'entreprise.
 * @returns {Promise<{ sent: boolean, simulated?: boolean, error?: string }>}
 */
export async function sendStaffCredentialsEmail({
  to,
  fullName,
  username,
  temporaryPassword,
  companyName,
  roleName,
}) {
  const loginUrl = `${config.appPublicUrl.replace(/\/$/, "")}/login`;
  const subject = `Vos accès GIE — ${companyName || "votre entreprise"}`;
  const text = `Bonjour ${fullName},

Un compte gestionnaire vous a été créé sur GIE pour ${companyName || "votre entreprise"}${roleName ? ` (rôle : ${roleName})` : ""}.

Identifiants de connexion :
- Email : ${to}
- Identifiant : ${username}
- Mot de passe temporaire : ${temporaryPassword}

Connectez-vous sur : ${loginUrl}

Vous devrez choisir un nouveau mot de passe lors de votre première connexion.

Cordialement,
GIE Platform`;

  return deliverMail({ to, subject, text, label: "Identifiants gestionnaire" });
}

/**
 * Identifiants de l'administrateur d'une entreprise ou filiale nouvellement créée.
 * @returns {Promise<{ sent: boolean, simulated?: boolean, error?: string }>}
 */
export async function sendCompanyAdminCredentialsEmail({
  to,
  fullName,
  username,
  temporaryPassword,
  companyName,
  companyType,
}) {
  const loginUrl = `${config.appPublicUrl.replace(/\/$/, "")}/login`;
  const isSubsidiary = companyType === "subsidiary";
  const isMother = companyType === "mother";
  const entityLabel = isSubsidiary
    ? "filiale"
    : isMother
      ? "entreprise mère"
      : "entreprise";
  const subject = `Vos accès administrateur GIE — ${companyName || `votre ${entityLabel}`}`;
  const text = `Bonjour ${fullName || ""},

Un compte administrateur vous a été créé sur GIE pour ${isMother || isSubsidiary ? `la ${entityLabel}` : `l'${entityLabel}`} ${companyName || ""}.

Identifiants de connexion :
- Email : ${to}
- Identifiant : ${username}
- Mot de passe temporaire : ${temporaryPassword}

Connectez-vous sur : ${loginUrl}

Vous devrez choisir un nouveau mot de passe lors de votre première connexion.

Cordialement,
L'équipe GIE`;

  return deliverMail({
    to,
    subject,
    text,
    label: isSubsidiary
      ? "Identifiants admin filiale"
      : "Identifiants admin entreprise",
  });
}

/**
 * Demande d'inscription approuvée : accès du futur administrateur de l'entreprise.
 * @returns {Promise<{ sent: boolean, simulated?: boolean, error?: string }>}
 */
export async function sendApplicationApprovedEmail({
  to,
  contactName,
  companyName,
  username,
  temporaryPassword,
  modules = [],
  message,
}) {
  const loginUrl = `${config.appPublicUrl.replace(/\/$/, "")}/login`;
  const lines = [
    `Bonjour ${contactName || ""},`,
    "",
    `Bonne nouvelle : la demande d'inscription de ${companyName} sur GIE a été approuvée.`,
    "Votre espace entreprise est prêt.",
  ];
  if (modules.length) {
    lines.push("", `Modules activés : ${modules.join(", ")}`);
  }
  if (message) {
    lines.push("", "Message de l'équipe GIE :", message);
  }
  lines.push(
    "",
    "Identifiants de connexion (compte administrateur) :",
    `- Email : ${to}`,
    `- Identifiant : ${username}`,
    `- Mot de passe temporaire : ${temporaryPassword}`,
    "",
    `Connectez-vous sur : ${loginUrl}`,
    "Vous devrez choisir un nouveau mot de passe lors de votre première connexion.",
    "",
    "Cordialement,",
    "L'équipe GIE",
  );

  return deliverMail({
    to,
    subject: `Votre demande d'inscription GIE est approuvée — ${companyName}`,
    text: lines.join("\n"),
    label: "Demande approuvée",
  });
}

/**
 * Demande d'inscription refusée : motifs et précisions pour permettre au candidat de corriger.
 * @returns {Promise<{ sent: boolean, simulated?: boolean, error?: string }>}
 */
export async function sendApplicationRejectedEmail({
  to,
  contactName,
  companyName,
  reasons = [],
  message,
}) {
  const registerUrl = `${config.appPublicUrl.replace(/\/$/, "")}/inscription`;
  const lines = [
    `Bonjour ${contactName || ""},`,
    "",
    `Nous avons examiné la demande d'inscription de ${companyName} sur GIE.`,
    "Nous ne pouvons pas la valider en l'état, pour les raisons suivantes :",
    "",
    ...reasons.map((reason) => `- ${reason}`),
  ];
  if (message) {
    lines.push("", "Précisions de l'équipe GIE :", message);
  }
  lines.push(
    "",
    "Une fois les éléments corrigés ou complétés, vous pouvez déposer une nouvelle demande :",
    registerUrl,
    "",
    "Cordialement,",
    "L'équipe GIE",
  );

  return deliverMail({
    to,
    subject: `Votre demande d'inscription GIE — ${companyName}`,
    text: lines.join("\n"),
    label: "Demande refusée",
  });
}

export async function sendInvoicePaymentEmail({
  to,
  clientName,
  factureNumero,
  total,
  lienPaiement,
  passerelleNom,
  passerelleType,
  compteBanque,
  compteNumero,
  modeNom,
  modeCategorie,
  modeOperateur,
  modeNumero,
  modeOrdre,
  modeAdresseCheque,
}) {
  const subject = `Paiement de votre facture ${factureNumero || ""}`.trim();
  const lines = [
    `Bonjour ${clientName || ""},`,
    "",
    `Voici les informations pour régler la facture ${factureNumero || ""} (${total || ""}).`,
  ];
  if (modeNom) {
    lines.push("", `Mode de paiement : ${modeNom}`);
  }
  if (modeCategorie === "Mobile Money" && modeNumero) {
    lines.push(`N° ${modeOperateur || "Mobile Money"} : ${modeNumero}`);
  }
  if (modeCategorie === "Chèque") {
    lines.push(`Chèque à l'ordre de : ${modeOrdre || "—"}`);
    if (modeAdresseCheque) lines.push(modeAdresseCheque);
  }
  if (modeCategorie === "Espèces") {
    lines.push("Paiement en espèces.");
  }
  if (passerelleNom) {
    lines.push(
      "",
      `Passerelle : ${passerelleNom}${passerelleType ? ` (${passerelleType})` : ""}`,
    );
  }
  if (lienPaiement) {
    lines.push("", `Payer en ligne : ${lienPaiement}`);
  }
  if (compteBanque && compteNumero) {
    lines.push("", `Virement : ${compteBanque}`, `N° / IBAN : ${compteNumero}`);
  }
  lines.push("", "Cordialement,", "GIE Platform");
  const text = lines.join("\n");

  if (!to || to === "—") {
    return { sent: false, simulated: true, skipped: true };
  }

  const result = await deliverMail({
    to,
    subject,
    text,
    label: "Lien de paiement facture",
  });
  return { ...result, lienPaiement };
}
