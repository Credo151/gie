import nodemailer from "nodemailer";
import { config } from "../config.js";
import {
  buildSetPasswordUrl,
  createPasswordSetupToken,
} from "../utils/passwordSetupToken.js";

/** Couleurs alignées sur la plateforme GIE (brand blue). */
const BRAND = {
  primary: "#1e3a8a",
  accent: "#557C91",
  accentDark: "#3f6377",
  ink: "#263746",
  muted: "#64748b",
  border: "#e2e8f0",
  surface: "#f3f5f5",
  white: "#ffffff",
  warnBg: "#fffbeb",
  warnBorder: "#fde68a",
  warnText: "#92400e",
};

function escapeHtml(value) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function loginUrl() {
  return `${config.appPublicUrl.replace(/\/$/, "")}/login`;
}

/**
 * Lien « Définir mon mot de passe » (e-mail + jeton).
 * Sans userId : repli vers la page de connexion.
 */
function setPasswordUrl({ email, userId, tokenVersion = 0 } = {}) {
  if (userId != null && email) {
    const token = createPasswordSetupToken({
      id: userId,
      email,
      tokenVersion,
    });
    return buildSetPasswordUrl({ email, token });
  }
  return `${loginUrl()}?action=definir-mot-de-passe`;
}

function registerUrl() {
  return `${config.appPublicUrl.replace(/\/$/, "")}/inscription`;
}

function adminApplicationUrl(applicationId) {
  const base = config.appPublicUrl.replace(/\/$/, "");
  if (applicationId == null || applicationId === "") {
    return `${base}/super-admin/demandes`;
  }
  return `${base}/super-admin/demandes/${applicationId}`;
}

/**
 * Enveloppe HTML transactionnelle — présentation entreprise.
 */
function buildBrandedHtml({
  title,
  greeting,
  introHtml,
  credentials,
  credentialsTitle = "Identifiants de connexion",
  ctaLabel = "Se connecter",
  ctaUrl,
  showCta = true,
  note,
  footerNote,
}) {
  const url = ctaUrl || loginUrl();
  const credRows = Array.isArray(credentials)
    ? credentials
        .filter((c) => c?.value)
        .map(
          (c) => `
            <tr>
              <td style="padding:10px 14px;font-size:12px;font-weight:700;letter-spacing:0.04em;text-transform:uppercase;color:${BRAND.muted};border-bottom:1px solid ${BRAND.border};width:38%;vertical-align:top;">
                ${escapeHtml(c.label)}
              </td>
              <td style="padding:10px 14px;font-size:14px;font-weight:650;color:${BRAND.ink};border-bottom:1px solid ${BRAND.border};font-family:ui-monospace,SFMono-Regular,Menlo,Monaco,Consolas,monospace;word-break:break-all;">
                ${escapeHtml(c.value)}
              </td>
            </tr>`,
        )
        .join("")
    : "";

  const credentialsBlock = credRows
    ? `
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:22px 0 0;border:1px solid ${BRAND.border};border-radius:6px;overflow:hidden;background:${BRAND.white};">
        <tr>
          <td colspan="2" style="padding:12px 14px;background:${BRAND.surface};border-bottom:1px solid ${BRAND.border};font-size:13px;font-weight:800;color:${BRAND.primary};">
            ${escapeHtml(credentialsTitle)}
          </td>
        </tr>
        ${credRows}
      </table>`
    : "";

  const noteBlock = note
    ? `
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:18px 0 0;">
        <tr>
          <td style="padding:12px 14px;background:${BRAND.warnBg};border:1px solid ${BRAND.warnBorder};border-radius:6px;font-size:13px;line-height:1.5;color:${BRAND.warnText};">
            ${note}
          </td>
        </tr>
      </table>`
    : "";

  const ctaBlock = showCta
    ? `
              <table role="presentation" align="center" cellpadding="0" cellspacing="0" style="margin:24px auto 0;">
                <tr>
                  <td align="center" style="border-radius:6px;background:${BRAND.accent};">
                    <a href="${escapeHtml(url)}" style="display:inline-block;padding:12px 22px;font-size:14px;font-weight:700;color:${BRAND.white};text-decoration:none;">
                      ${escapeHtml(ctaLabel)}
                    </a>
                  </td>
                </tr>
              </table>`
    : "";

  return `<!DOCTYPE html>
<html lang="fr">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>${escapeHtml(title)}</title>
</head>
<body style="margin:0;padding:0;background:${BRAND.surface};font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:${BRAND.ink};">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${BRAND.surface};padding:28px 12px;">
    <tr>
      <td align="center">
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;background:${BRAND.white};border:1px solid ${BRAND.border};border-radius:8px;overflow:hidden;">
          <tr>
            <td style="background:${BRAND.primary};padding:22px 28px;">
              <div style="font-size:11px;font-weight:700;letter-spacing:0.12em;text-transform:uppercase;color:rgba(255,255,255,0.72);">
                GIE Platform
              </div>
              <div style="margin-top:6px;font-size:20px;font-weight:800;line-height:1.25;color:${BRAND.white};">
                ${escapeHtml(title)}
              </div>
            </td>
          </tr>
          <tr>
            <td style="padding:28px;">
              <p style="margin:0 0 12px;font-size:15px;line-height:1.5;color:${BRAND.ink};">
                ${escapeHtml(greeting)}
              </p>
              <div style="font-size:14px;line-height:1.6;color:${BRAND.muted};">
                ${introHtml}
              </div>
              ${credentialsBlock}
              ${ctaBlock}
              ${noteBlock}
            </td>
          </tr>
          <tr>
            <td style="padding:16px 28px;background:${BRAND.surface};border-top:1px solid ${BRAND.border};">
              <p style="margin:0;font-size:12px;line-height:1.5;color:${BRAND.muted};">
                ${footerNote || "Cordialement,<br/><strong style=\"color:" + BRAND.ink + "\">L’équipe GIE</strong>"}
              </p>
            </td>
          </tr>
        </table>
        <p style="margin:16px 0 0;font-size:11px;color:#94a3b8;max-width:560px;">
          Cet e-mail a été envoyé automatiquement. Merci de ne pas y répondre.
        </p>
      </td>
    </tr>
  </table>
</body>
</html>`;
}

function buildCredentialsEmail({
  fullName,
  email,
  username,
  temporaryPassword,
  userId,
  tokenVersion = 0,
}) {
  const url = setPasswordUrl({ email, userId, tokenVersion });
  const subject = "Vos accès au portail collaborateur GIE";
  const text = `Bonjour ${fullName},

Votre compte sur le portail collaborateur GIE a été créé par le service RH.

Identifiants :
- Email : ${email}

Définissez votre mot de passe définitif : ${url}

Cordialement,
L'équipe RH — GIE`;

  const html = buildBrandedHtml({
    title: "Accès collaborateur",
    greeting: `Bonjour ${fullName || ""},`,
    introHtml:
      "<p style=\"margin:0;\">Votre compte sur le portail collaborateur GIE a été créé par le service RH. Cliquez sur le bouton ci-dessous pour choisir votre mot de passe définitif.</p>",
    credentials: [{ label: "E-mail", value: email }],
    ctaLabel: "Définir mon mot de passe",
    ctaUrl: url,
    note: "Le lien est valable 7 jours. Votre adresse e-mail sera préremplie et non modifiable.",
    footerNote: `Cordialement,<br/><strong style="color:${BRAND.ink}">L’équipe RH — GIE</strong>`,
  });

  return { subject, text, html };
}

function mailConfigured() {
  const provider = config.mail?.provider;
  if (provider === "smtp" && config.smtp?.host) return "smtp";
  if (provider === "resend" && config.mail?.resendApiKey) return "resend";
  if (config.mail?.resendApiKey && !config.smtp?.host) return "resend";
  if (config.smtp?.host) return "smtp";
  return null;
}

let smtpTransporter = null;

function getSmtpTransporter() {
  if (!smtpTransporter) {
    smtpTransporter = nodemailer.createTransport({
      host: config.smtp.host,
      port: config.smtp.port,
      secure: config.smtp.secure,
      ignoreTLS: Boolean(config.smtp.ignoreTls),
      auth:
        config.smtp.user && config.smtp.pass
          ? { user: config.smtp.user, pass: config.smtp.pass }
          : undefined,
    });
  }
  return smtpTransporter;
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
  await getSmtpTransporter().sendMail({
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
 * Mot de passe temporaire à joindre à la réponse de création d'un compte : uniquement si aucune
 * messagerie n'est configurée (développement, tests). Sinon il ne quitte jamais le serveur ;
 * après un échec d'envoi, on renvoie l'e-mail d'accès.
 */
export function motDePasseSansMessagerie(mail, temporaryPassword) {
  return mail?.simulated ? temporaryPassword : undefined;
}

/**
 * Exécute une tâche sans bloquer la réponse HTTP, après un délai éventuel.
 * Sur Vercel, prolonge l'exécution via waitUntil pour survivre à la réponse HTTP.
 * @param {() => Promise<unknown>} fn
 * @param {number} [delayMs]
 * @returns {Promise<unknown>}
 */
export function scheduleDelayedTask(fn, delayMs = 0) {
  const ms = Math.max(0, Number(delayMs) || 0);
  const task = (async () => {
    if (ms > 0) {
      await new Promise((resolve) => {
        const timer = setTimeout(resolve, ms);
        // N'empêche pas la sortie des tests Node ; waitUntil garde l'isolate Vercel.
        if (typeof timer.unref === "function") timer.unref();
      });
    }
    return fn();
  })();

  task.catch((err) => {
    console.error("[mail:delayed]", err?.message || err);
  });

  try {
    const waitUntil =
      globalThis.waitUntil ||
      globalThis[Symbol.for("vercel.waitUntil")];
    if (typeof waitUntil === "function") {
      waitUntil(task);
    }
  } catch {
    // ignore
  }

  import("@vercel/functions")
    .then((mod) => {
      if (typeof mod.waitUntil === "function") mod.waitUntil(task);
    })
    .catch(() => {
      // Process Node classique (dev local) : le timer reste actif tant que le serveur tourne.
    });

  return task;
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
  userId,
  tokenVersion = 0,
}) {
  const { subject, text, html } = buildCredentialsEmail({
    fullName,
    email: to,
    username,
    temporaryPassword,
    userId,
    tokenVersion,
  });
  return deliverMail({ to, subject, text, html, label: "Identifiants employé" });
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
  userId,
  tokenVersion = 0,
}) {
  const url = setPasswordUrl({ email: to, userId, tokenVersion });
  const company = companyName || "votre entreprise";
  const subject = `Vos accès GIE — ${company}`;
  const text = `Bonjour ${fullName},

Un compte gestionnaire vous a été créé sur GIE pour ${company}${roleName ? ` (rôle : ${roleName})` : ""}.

Identifiants :
- Email : ${to}

Définissez votre mot de passe définitif : ${url}

Cordialement,
GIE Platform`;

  const html = buildBrandedHtml({
    title: "Accès gestionnaire",
    greeting: `Bonjour ${fullName || ""},`,
    introHtml: `<p style="margin:0;">Un compte gestionnaire vous a été créé sur GIE pour <strong style="color:${BRAND.ink}">${escapeHtml(company)}</strong>${
      roleName
        ? ` <span style="color:${BRAND.muted}">(rôle : ${escapeHtml(roleName)})</span>`
        : ""
    }. Cliquez sur le bouton pour choisir votre mot de passe.</p>`,
    credentials: [{ label: "E-mail", value: to }],
    ctaLabel: "Définir mon mot de passe",
    ctaUrl: url,
    note: "Le lien est valable 7 jours. Votre adresse e-mail sera préremplie et non modifiable.",
  });

  return deliverMail({
    to,
    subject,
    text,
    html,
    label: "Identifiants gestionnaire",
  });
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
  userId,
  tokenVersion = 0,
}) {
  const url = setPasswordUrl({ email: to, userId, tokenVersion });
  const isSubsidiary = companyType === "subsidiary";
  const isMother = companyType === "mother";
  const entityLabel = isSubsidiary
    ? "filiale"
    : isMother
      ? "entreprise mère"
      : "entreprise";
  const article = isMother || isSubsidiary ? "la" : "l'";
  const company = companyName || `votre ${entityLabel}`;
  const subject = `Vos accès administrateur GIE — ${company}`;
  const text = `Bonjour ${fullName || ""},

Un compte administrateur vous a été créé sur GIE pour ${article}${entityLabel} ${company}.

Identifiants :
- Email : ${to}

Définissez votre mot de passe définitif : ${url}

Cordialement,
L'équipe GIE`;

  const html = buildBrandedHtml({
    title: "Accès administrateur",
    greeting: `Bonjour ${fullName || ""},`,
    introHtml: `<p style="margin:0;">Un compte administrateur vous a été créé sur GIE pour ${article}<strong style="color:${BRAND.ink}">${escapeHtml(entityLabel)} ${escapeHtml(company)}</strong>. Cliquez sur le bouton pour choisir votre mot de passe.</p>`,
    credentials: [{ label: "E-mail", value: to }],
    ctaLabel: "Définir mon mot de passe",
    ctaUrl: url,
    note: "Le lien est valable 7 jours. Votre adresse e-mail sera préremplie et non modifiable.",
  });

  return deliverMail({
    to,
    subject,
    text,
    html,
    label: isSubsidiary
      ? "Identifiants admin filiale"
      : isMother
        ? "Identifiants admin mère"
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
  userId,
  tokenVersion = 0,
}) {
  const url = setPasswordUrl({ email: to, userId, tokenVersion });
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
    "Identifiants (compte administrateur) :",
    `- Email : ${to}`,
    "",
    `Définissez votre mot de passe définitif : ${url}`,
    "",
    "Cordialement,",
    "L'équipe GIE",
  );

  const modulesHtml = modules.length
    ? `<p style="margin:12px 0 0;">Modules activés : <strong style="color:${BRAND.ink}">${escapeHtml(modules.join(", "))}</strong></p>`
    : "";
  const messageHtml = message
    ? `<p style="margin:12px 0 0;padding:12px 14px;background:${BRAND.surface};border-radius:6px;border:1px solid ${BRAND.border};"><strong style="color:${BRAND.ink}">Message de l’équipe GIE</strong><br/>${escapeHtml(message)}</p>`
    : "";

  const html = buildBrandedHtml({
    title: "Inscription approuvée",
    greeting: `Bonjour ${contactName || ""},`,
    introHtml: `<p style="margin:0;">Bonne nouvelle : la demande d’inscription de <strong style="color:${BRAND.ink}">${escapeHtml(companyName || "")}</strong> sur GIE a été approuvée. Votre espace entreprise est prêt. Cliquez sur le bouton pour choisir votre mot de passe.</p>${modulesHtml}${messageHtml}`,
    credentials: [{ label: "E-mail", value: to }],
    ctaLabel: "Définir mon mot de passe",
    ctaUrl: url,
    note: "Le lien est valable 7 jours. Votre adresse e-mail sera préremplie et non modifiable.",
  });

  return deliverMail({
    to,
    subject: `Votre demande d'inscription GIE est approuvée — ${companyName}`,
    text: lines.join("\n"),
    html,
    label: "Demande approuvée",
  });
}

/**
 * Accusé de réception envoyé au candidat après dépôt d'une demande.
 */
export async function sendApplicationReceivedApplicantEmail({
  to,
  contactName,
  companyName,
  source,
}) {
  const isDemo = source === "demo";
  const kind = isDemo ? "demande de démonstration" : "demande d'inscription";
  const subject = `Accusé de réception — ${companyName || "votre demande GIE"}`;
  const text = `Bonjour ${contactName || ""},

Nous avons bien reçu votre ${kind} pour ${companyName || "votre entreprise"} sur GIE Platform.

Notre équipe examine votre dossier. Vous recevrez un nouvel e-mail dès qu'une décision aura été prise (approbation avec vos accès, ou précisions si des éléments manquent).

Cordialement,
L'équipe GIE`;

  const html = buildBrandedHtml({
    title: "Accusé de réception",
    greeting: `Bonjour ${contactName || ""},`,
    introHtml: `<p style="margin:0;">Nous avons bien reçu votre <strong style="color:${BRAND.ink}">${escapeHtml(kind)}</strong> pour <strong style="color:${BRAND.ink}">${escapeHtml(companyName || "votre entreprise")}</strong>.</p><p style="margin:12px 0 0;">Notre équipe examine votre dossier. Vous recevrez un nouvel e-mail dès qu’une décision aura été prise.</p>`,
    credentials: [],
    showCta: false,
    note: "Conservez cet e-mail comme preuve de dépôt. Aucune action n’est requise de votre part pour le moment.",
  });

  return deliverMail({
    to,
    subject,
    text,
    html,
    label: "Accusé réception candidat",
  });
}

/**
 * Accusé / alerte envoyé au super-admin (ou destinataires plateforme) à la réception d'une demande.
 */
export async function sendApplicationReceivedStaffEmail({
  to,
  companyName,
  contactName,
  contactEmail,
  source,
  applicationId,
  country,
}) {
  const isDemo = source === "demo";
  const kind = isDemo ? "demande de démonstration" : "demande d'inscription";
  const url = adminApplicationUrl(applicationId);
  const subject = `Nouvelle ${kind} — ${companyName || "entreprise"}`;
  const text = `Bonjour,

Une nouvelle ${kind} vient d'être déposée sur GIE Platform.

Entreprise : ${companyName || "—"}
Contact : ${contactName || "—"} (${contactEmail || "—"})
Pays : ${country || "—"}

Examiner la demande : ${url}

Cordialement,
GIE Platform`;

  const html = buildBrandedHtml({
    title: "Nouvelle demande reçue",
    greeting: "Bonjour,",
    introHtml: `<p style="margin:0;">Une nouvelle <strong style="color:${BRAND.ink}">${escapeHtml(kind)}</strong> vient d’être déposée.</p>
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:16px 0 0;border:1px solid ${BRAND.border};border-radius:6px;overflow:hidden;">
        <tr><td style="padding:10px 14px;font-size:12px;font-weight:700;text-transform:uppercase;color:${BRAND.muted};border-bottom:1px solid ${BRAND.border};width:38%;">Entreprise</td><td style="padding:10px 14px;font-size:14px;font-weight:650;color:${BRAND.ink};border-bottom:1px solid ${BRAND.border};">${escapeHtml(companyName || "—")}</td></tr>
        <tr><td style="padding:10px 14px;font-size:12px;font-weight:700;text-transform:uppercase;color:${BRAND.muted};border-bottom:1px solid ${BRAND.border};">Contact</td><td style="padding:10px 14px;font-size:14px;color:${BRAND.ink};border-bottom:1px solid ${BRAND.border};">${escapeHtml(contactName || "—")}<br/><span style="color:${BRAND.muted};">${escapeHtml(contactEmail || "")}</span></td></tr>
        <tr><td style="padding:10px 14px;font-size:12px;font-weight:700;text-transform:uppercase;color:${BRAND.muted};">Pays</td><td style="padding:10px 14px;font-size:14px;color:${BRAND.ink};">${escapeHtml(country || "—")}</td></tr>
      </table>`,
    credentials: [],
    ctaLabel: "Examiner la demande",
    ctaUrl: url,
  });

  return deliverMail({
    to,
    subject,
    text,
    html,
    label: "Accusé réception staff",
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
  const url = registerUrl();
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
    url,
    "",
    "Cordialement,",
    "L'équipe GIE",
  );

  const reasonsHtml = reasons.length
    ? `<ul style="margin:12px 0 0;padding-left:18px;color:${BRAND.ink};">${reasons
        .map((r) => `<li style="margin:0 0 6px;">${escapeHtml(r)}</li>`)
        .join("")}</ul>`
    : "";
  const messageHtml = message
    ? `<p style="margin:12px 0 0;padding:12px 14px;background:${BRAND.surface};border-radius:6px;border:1px solid ${BRAND.border};"><strong style="color:${BRAND.ink}">Précisions</strong><br/>${escapeHtml(message)}</p>`
    : "";

  const html = buildBrandedHtml({
    title: "Demande non validée",
    greeting: `Bonjour ${contactName || ""},`,
    introHtml: `<p style="margin:0;">Nous avons examiné la demande d’inscription de <strong style="color:${BRAND.ink}">${escapeHtml(companyName || "")}</strong> sur GIE. Nous ne pouvons pas la valider en l’état.</p>${reasonsHtml}${messageHtml}<p style="margin:12px 0 0;">Une fois les éléments corrigés, vous pourrez déposer une nouvelle demande.</p>`,
    credentials: [],
    ctaLabel: "Nouvelle demande",
    ctaUrl: url,
  });

  return deliverMail({
    to,
    subject: `Votre demande d'inscription GIE — ${companyName}`,
    text: lines.join("\n"),
    html,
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

  const details = [];
  if (modeNom) details.push(`<p style="margin:0 0 8px;"><strong>Mode :</strong> ${escapeHtml(modeNom)}</p>`);
  if (modeCategorie === "Mobile Money" && modeNumero) {
    details.push(
      `<p style="margin:0 0 8px;"><strong>${escapeHtml(modeOperateur || "Mobile Money")} :</strong> ${escapeHtml(modeNumero)}</p>`,
    );
  }
  if (compteBanque && compteNumero) {
    details.push(
      `<p style="margin:0 0 8px;"><strong>Virement :</strong> ${escapeHtml(compteBanque)} — ${escapeHtml(compteNumero)}</p>`,
    );
  }

  const html = buildBrandedHtml({
    title: `Facture ${factureNumero || ""}`.trim() || "Paiement facture",
    greeting: `Bonjour ${clientName || ""},`,
    introHtml: `<p style="margin:0;">Voici les informations pour régler la facture <strong style="color:${BRAND.ink}">${escapeHtml(factureNumero || "")}</strong>${
      total ? ` (${escapeHtml(total)})` : ""
    }.</p>${details.join("")}`,
    credentials: [],
    ctaLabel: lienPaiement ? "Payer en ligne" : "Ouvrir GIE",
    ctaUrl: lienPaiement || loginUrl(),
  });

  const result = await deliverMail({
    to,
    subject,
    text,
    html,
    label: "Lien de paiement facture",
  });
  return { ...result, lienPaiement };
}

export async function sendInvoiceReminderEmail({
  to,
  clientName,
  factureNumero,
  dateEmission,
  dateEcheance,
  total,
  soldeAffiche,
  enRetard = false,
  joursRetard = 0,
  relancesCount = 0,
  customMessage = "",
  lienPaiement = "",
  passerelleNom = "",
  compteBanque = "",
  compteNumero = "",
  modeNom = "",
  modeCategorie = "",
  modeOperateur = "",
  modeNumero = "",
}) {
  const num = factureNumero || "";
  const subject = enRetard
    ? `Relance${joursRetard > 0 ? ` (${joursRetard} j de retard)` : ""} — Facture ${num}`.trim()
    : `Rappel d'échéance — Facture ${num}`.trim();

  const amountDue = soldeAffiche || total || "";
  const introText = enRetard
    ? `Sauf erreur ou omission de notre part, la facture ${num} arrivée à échéance le ${dateEcheance || "—"}${joursRetard > 0 ? ` (${joursRetard} jour${joursRetard > 1 ? "s" : ""} de retard)` : ""} présente un solde restant de ${amountDue}.`
    : `Nous vous rappelons que la facture ${num} d'un solde restant de ${amountDue} arrive à échéance le ${dateEcheance || "—"}.`;

  const lines = [`Bonjour ${clientName || ""},`, "", introText];
  if (customMessage) {
    lines.push("", customMessage);
  }
  lines.push(
    "",
    `Facture n° : ${num || "—"}`,
    ...(dateEmission ? [`Date d'émission : ${dateEmission}`] : []),
    ...(dateEcheance ? [`Date d'échéance : ${dateEcheance}`] : []),
    ...(total ? [`Montant facturé : ${total}`] : []),
    `Solde à régler : ${amountDue || "—"}`,
  );
  if (modeNom) lines.push(`Mode de règlement : ${modeNom}`);
  if (modeCategorie === "Mobile Money" && modeNumero) {
    lines.push(`N° ${modeOperateur || "Mobile Money"} : ${modeNumero}`);
  }
  if (compteBanque && compteNumero) {
    lines.push(`Virement : ${compteBanque} — ${compteNumero}`);
  }
  if (passerelleNom) lines.push(`Passerelle : ${passerelleNom}`);
  if (lienPaiement) lines.push("", `Régler ou consulter la facture : ${lienPaiement}`);
  lines.push("", "Si votre règlement a déjà été effectué, merci de ne pas tenir compte de ce message.", "", "Cordialement,", "GIE Platform");
  const text = lines.join("\n");

  if (!to || to === "—") {
    return { sent: false, simulated: true, skipped: true };
  }

  const credentials = [
    { label: "Facture n°", value: num || "—" },
    ...(dateEcheance ? [{ label: "Échéance", value: dateEcheance }] : []),
    { label: "Solde à régler", value: amountDue || "—" },
    ...(enRetard && joursRetard > 0 ? [{ label: "Retard", value: `${joursRetard} jour${joursRetard > 1 ? "s" : ""}` }] : []),
    ...(relancesCount > 1 ? [{ label: "Relance n°", value: String(relancesCount) }] : []),
  ];

  const extraHtml = [];
  if (customMessage) {
    extraHtml.push(
      `<p style="margin:12px 0 0;padding:10px 12px;background:#f8fafc;border-left:3px solid ${BRAND.primary};">${escapeHtml(customMessage)}</p>`,
    );
  }
  if (modeNom) {
    extraHtml.push(`<p style="margin:10px 0 0;"><strong>Mode :</strong> ${escapeHtml(modeNom)}</p>`);
  }
  if (modeCategorie === "Mobile Money" && modeNumero) {
    extraHtml.push(
      `<p style="margin:4px 0 0;"><strong>${escapeHtml(modeOperateur || "Mobile Money")} :</strong> ${escapeHtml(modeNumero)}</p>`,
    );
  }
  if (compteBanque && compteNumero) {
    extraHtml.push(
      `<p style="margin:4px 0 0;"><strong>Virement :</strong> ${escapeHtml(compteBanque)} — ${escapeHtml(compteNumero)}</p>`,
    );
  }

  const html = buildBrandedHtml({
    title: enRetard ? `Relance facture ${num}`.trim() : `Rappel facture ${num}`.trim(),
    greeting: `Bonjour ${clientName || ""},`,
    introHtml: `<p style="margin:0;">${escapeHtml(introText)}</p>${extraHtml.join("")}`,
    credentials,
    ctaLabel: lienPaiement ? "Régler la facture" : "Ouvrir GIE",
    ctaUrl: lienPaiement || loginUrl(),
    footnote: "Si votre règlement vient d'être transmis, merci d'ignorer ce rappel.",
  });

  const result = await deliverMail({
    to,
    subject,
    text,
    html,
    label: "Relance facture",
  });
  return { ...result, lienPaiement };
}

const AGENDA_MAIL_KIND = {
  invitation: {
    subject: (title) => `Invitation : ${title}`,
    intro: (actor, title, company) =>
      `${actor ? `${actor} vous convie` : "Vous êtes convié"} à « ${title} »${company ? ` (${company})` : ""}.`,
  },
  modification: {
    subject: (title) => `Modification : ${title}`,
    intro: (_actor, title) => `Le rendez-vous « ${title} » a été modifié.`,
  },
  annulation: {
    subject: (title) => `Annulation : ${title}`,
    intro: (_actor, title) => `Le rendez-vous « ${title} » est annulé.`,
  },
};

/**
 * Prévenir un participant d'un rendez-vous (invitation, modification ou annulation).
 * @returns {Promise<{ sent: boolean, simulated?: boolean, error?: string }>}
 */
export async function sendAgendaNoticeEmail({
  to,
  recipientName,
  kind = "invitation",
  title,
  whenLabel,
  location,
  category,
  description,
  companyName,
  actorName,
}) {
  const copy = AGENDA_MAIL_KIND[kind] || AGENDA_MAIL_KIND.invitation;
  const subject = copy.subject(title || "Rendez-vous");
  const intro = copy.intro(actorName, title || "Rendez-vous", companyName);
  const lines = [
    recipientName ? `Bonjour ${recipientName},` : "Bonjour,",
    "",
    intro,
    whenLabel ? `Quand : ${whenLabel}` : "",
    category ? `Catégorie : ${category}` : "",
    location ? `Lieu : ${location}` : "",
    description ? `Description : ${description}` : "",
    "",
    "Cordialement,",
    companyName || "GIE",
  ].filter((line) => line !== "");
  const text = lines.join("\n");
  const details = [
    whenLabel ? `<p style="margin:0 0 8px;"><strong>Quand :</strong> ${escapeHtml(whenLabel)}</p>` : "",
    category ? `<p style="margin:0 0 8px;"><strong>Catégorie :</strong> ${escapeHtml(category)}</p>` : "",
    location ? `<p style="margin:0 0 8px;"><strong>Lieu :</strong> ${escapeHtml(location)}</p>` : "",
    description ? `<p style="margin:0;"><strong>Description :</strong> ${escapeHtml(description)}</p>` : "",
  ].join("");
  const html = buildBrandedHtml({
    title: subject,
    greeting: recipientName ? `Bonjour ${recipientName},` : "Bonjour,",
    introHtml: `<p style="margin:0 0 12px;">${escapeHtml(intro)}</p>${details}`,
    showCta: kind !== "annulation",
    ctaLabel: "Ouvrir GIE",
    ctaUrl: loginUrl(),
    footerNote: `Cordialement,<br/><strong style="color:${BRAND.ink}">${escapeHtml(companyName || "GIE")}</strong>`,
  });
  return deliverMail({ to, subject, text, html, label: `Agenda ${kind}` });
}

/**
 * Changement d'e-mail — lien de confirmation envoyé à la NOUVELLE adresse.
 * @returns {Promise<{ sent: boolean, simulated?: boolean, error?: string }>}
 */
/**
 * Mot de passe oublié — code à 4 chiffres + lien direct de réinitialisation.
 * @returns {Promise<{ sent: boolean, simulated?: boolean, error?: string }>}
 */
export async function sendPasswordResetEmail({ to, fullName, code, resetUrl, expiresInMinutes }) {
  const subject = "Réinitialisation de votre mot de passe GIE";
  const text = `Bonjour ${fullName || ""},

Une demande de réinitialisation du mot de passe de votre compte GIE a été faite.

Votre code de vérification : ${code}

Vous pouvez aussi réinitialiser directement votre mot de passe via ce lien : ${resetUrl}

Le code est valable ${expiresInMinutes} minutes et ne peut servir qu'une fois.
Si vous n'êtes pas à l'origine de cette demande, ignorez cet e-mail : votre mot de passe actuel reste inchangé.

Cordialement,
L'équipe GIE`;

  const html = buildBrandedHtml({
    title: "Réinitialisez votre mot de passe",
    greeting: `Bonjour ${fullName || ""},`,
    introHtml:
      '<p style="margin:0;">Une demande de réinitialisation du mot de passe de votre compte GIE a été faite. Saisissez le code ci-dessous sur la page de récupération, ou cliquez sur le bouton pour choisir directement un nouveau mot de passe.</p>',
    credentials: [{ label: "Code de vérification", value: code }],
    credentialsTitle: "Code de vérification",
    ctaLabel: "Réinitialiser mon mot de passe",
    ctaUrl: resetUrl,
    note: `Le code est valable ${expiresInMinutes} minutes et ne peut servir qu'une fois. Si vous n'êtes pas à l'origine de cette demande, ignorez cet e-mail : votre mot de passe actuel reste inchangé.`,
  });

  return deliverMail({ to, subject, text, html, label: "Réinitialisation mot de passe" });
}

export async function sendEmailChangeConfirmationEmail({
  to,
  fullName,
  currentEmail,
  confirmUrl,
}) {
  const subject = "Confirmez votre nouvelle adresse e-mail GIE";
  const text = `Bonjour ${fullName || ""},

Une demande de changement de l'e-mail de connexion de votre compte GIE a été faite :
- Ancienne adresse : ${currentEmail}
- Nouvelle adresse : ${to}

Confirmez que cette adresse est bien la vôtre : ${confirmUrl}

Le lien est valable 24 heures. Tant qu'il n'est pas utilisé, votre ancienne adresse reste valable pour vous connecter.
Si vous n'êtes pas à l'origine de cette demande, ignorez simplement cet e-mail.

Cordialement,
L'équipe GIE`;

  const html = buildBrandedHtml({
    title: "Confirmez votre nouvelle adresse e-mail",
    greeting: `Bonjour ${fullName || ""},`,
    introHtml:
      "<p style=\"margin:0;\">Une demande de changement de l'e-mail de connexion de votre compte GIE a été faite. Cliquez sur le bouton ci-dessous pour confirmer que cette adresse est bien la vôtre.</p>",
    credentials: [
      { label: "Ancienne adresse", value: currentEmail },
      { label: "Nouvelle adresse", value: to },
    ],
    ctaLabel: "Confirmer mon adresse e-mail",
    ctaUrl: confirmUrl,
    note: "Le lien est valable 24 heures. Tant qu'il n'est pas utilisé, votre ancienne adresse reste valable pour vous connecter. Si vous n'êtes pas à l'origine de cette demande, ignorez cet e-mail.",
  });

  return deliverMail({
    to,
    subject,
    text,
    html,
    label: "Confirmation changement d'e-mail",
  });
}

/**
 * Changement du login administrateur d'une filiale / mère par l'entreprise parente :
 * envoie au nouvel e-mail un lien unique pour confirmer l'adresse ET définir un mot de passe.
 */
export async function sendSubsidiaryAdminEmailChangeEmail({
  to,
  fullName,
  companyName,
  parentName,
  currentEmail,
  confirmUrl,
}) {
  const entite = companyName || "votre entité";
  const parent = parentName || "l'entreprise parente";
  const subject = `Confirmez votre adresse et définissez votre mot de passe — ${entite}`;
  const introPlain = `L'administrateur de ${parent} a défini cette adresse (${to}) comme nouvel identifiant de connexion administrateur pour ${entite} sur la plateforme GIE.`;
  const text = `Bonjour ${fullName || ""},

${introPlain}

Pour activer cet accès, confirmez cette adresse et définissez votre nouveau mot de passe :
${confirmUrl}

Le lien est valable 24 heures et à usage unique. Tant que la confirmation n'est pas effectuée, l'ancien identifiant${currentEmail ? ` (${currentEmail})` : ""} reste actif.
Si vous n'êtes pas concerné par cette demande, ignorez simplement cet e-mail.

Cordialement,
L'équipe GIE`;

  const credentials = [
    { label: "Entité", value: entite },
    { label: "Nouvel identifiant", value: to },
  ];

  const html = buildBrandedHtml({
    title: "Confirmez votre adresse et définissez votre mot de passe",
    greeting: `Bonjour ${fullName || ""},`,
    introHtml: `<p style="margin:0;">${escapeHtml(introPlain)} Cliquez sur le bouton ci-dessous pour confirmer cette adresse et choisir votre mot de passe.</p>`,
    credentials,
    ctaLabel: "Confirmer et définir mon mot de passe",
    ctaUrl: confirmUrl,
    note: "Le lien est valable 24 heures et à usage unique. Tant que vous n'avez pas confirmé et défini votre mot de passe, l'ancien identifiant reste actif. Si vous n'êtes pas concerné, ignorez cet e-mail.",
  });

  return deliverMail({
    to,
    subject,
    text,
    html,
    label: "Confirmation nouveau login filiale",
  });
}

/**
 * Changement d'e-mail — alerte envoyée à l'ANCIENNE adresse
 * (`phase` : "requested" à la demande, "applied" une fois confirmé).
 * @returns {Promise<{ sent: boolean, simulated?: boolean, error?: string }>}
 */
export async function sendEmailChangeNoticeEmail({
  to,
  fullName,
  newEmail,
  phase = "requested",
}) {
  const applied = phase === "applied";
  const subject = applied
    ? "L'e-mail de connexion de votre compte GIE a été modifié"
    : "Demande de changement d'e-mail sur votre compte GIE";
  const intro = applied
    ? `L'e-mail de connexion de votre compte GIE est désormais ${newEmail}. Cette adresse (${to}) ne permet plus de se connecter.`
    : `Une demande de changement de l'e-mail de connexion de votre compte GIE vers ${newEmail} a été faite. Elle ne sera appliquée que si la nouvelle adresse est confirmée.`;
  const warning =
    "Si vous n'êtes pas à l'origine de cette opération, changez immédiatement votre mot de passe et contactez votre administrateur.";
  const text = `Bonjour ${fullName || ""},

${intro}

${warning}

Cordialement,
L'équipe GIE`;

  const html = buildBrandedHtml({
    title: applied ? "E-mail de connexion modifié" : "Demande de changement d'e-mail",
    greeting: `Bonjour ${fullName || ""},`,
    introHtml: `<p style="margin:0;">${escapeHtml(intro)}</p>`,
    credentials: [{ label: "Nouvelle adresse", value: newEmail }],
    showCta: false,
    note: escapeHtml(warning),
  });

  return deliverMail({
    to,
    subject,
    text,
    html,
    label: applied ? "E-mail modifié (ancienne adresse)" : "Alerte changement d'e-mail",
  });
}

const QUOTA_ALERT_SUBJECT = {
  near: "Vous approchez du plafond de votre offre GIE",
  reached: "Le quota d'employés de votre offre GIE est atteint",
  tolerance: "Le quota d'employés de votre offre GIE est dépassé",
  blocked: "Limite d'employés atteinte : les ajouts sont bloqués",
};

function appUrl(path) {
  return `${config.appPublicUrl.replace(/\/$/, "")}${path}`;
}

/**
 * Prévient l'entreprise que son quota d'employés est proche, atteint, dépassé ou bloquant.
 * @returns {Promise<{ sent: boolean, simulated?: boolean, error?: string }>}
 */
export async function sendEmployeeQuotaAlertEmail({
  to,
  recipientName,
  companyName,
  level,
  message,
  current,
  quota,
  hardLimit,
}) {
  const subject = QUOTA_ALERT_SUBJECT[level] || "Quota d'employés de votre offre GIE";
  const withTolerance = hardLimit > quota;
  const text = [
    recipientName ? `Bonjour ${recipientName},` : "Bonjour,",
    "",
    message,
    "",
    `Employés facturables : ${current}`,
    `Quota inclus : ${quota}`,
    ...(withTolerance ? [`Plafond avec tolérance : ${hardLimit}`] : []),
    "",
    "Pour augmenter votre plafond ou passer à l'offre supérieure, utilisez « Demander un changement d'offre » dans la liste des employés, ou contactez le support GIE.",
    "",
    "Cordialement,",
    "L'équipe GIE",
  ].join("\n");
  const html = buildBrandedHtml({
    title: subject,
    greeting: recipientName ? `Bonjour ${recipientName},` : "Bonjour,",
    introHtml: `<p style="margin:0;">${escapeHtml(message)}</p>`,
    credentials: [
      { label: "Entreprise", value: companyName },
      { label: "Employés facturables", value: String(current) },
      { label: "Quota inclus", value: String(quota) },
      ...(withTolerance ? [{ label: "Plafond avec tolérance", value: String(hardLimit) }] : []),
    ],
    ctaLabel: "Voir mes employés",
    ctaUrl: appUrl("/admin/rh/employes"),
    note: "Pour augmenter votre plafond ou passer à l'offre supérieure, utilisez « Demander un changement d'offre » dans la liste des employés, ou contactez le support GIE.",
  });
  return deliverMail({ to, subject, text, html, label: `Quota employés (${level})` });
}

/**
 * Prévient l'équipe GIE : un client approche du plafond, ou demande un changement d'offre.
 * @param {{ kind?: "alert" | "upgrade_request" }} input
 * @returns {Promise<{ sent: boolean, simulated?: boolean, error?: string }>}
 */
export async function sendEmployeeQuotaStaffEmail({
  to,
  kind = "alert",
  companyId,
  companyName,
  level,
  message,
  current,
  quota,
  hardLimit,
  requesterName,
  requestMessage,
}) {
  const isRequest = kind === "upgrade_request";
  const blocked = level === "blocked";
  const withTolerance = hardLimit > quota;
  const subject = isRequest
    ? `Demande de changement d'offre — ${companyName}`
    : `Quota d'employés ${blocked ? "bloquant" : "atteint"} — ${companyName}`;
  const url = appUrl(`/super-admin/entreprises/${companyId}`);
  const intro = isRequest
    ? `${requesterName || "Un utilisateur"} de ${companyName} demande à augmenter son plafond d'employés ou à passer à l'offre supérieure.`
    : `${companyName} a un quota d'employés ${blocked ? "bloquant" : "atteint ou dépassé"}.`;
  const text = [
    "Bonjour,",
    "",
    intro,
    ...(message ? ["", message] : []),
    ...(requestMessage ? ["", `Message du client : ${requestMessage}`] : []),
    "",
    `Employés facturables : ${current} / quota ${quota}${withTolerance ? ` (plafond ${hardLimit})` : ""}`,
    `Fiche entreprise : ${url}`,
    "",
    "Cordialement,",
    "GIE Platform",
  ].join("\n");
  const html = buildBrandedHtml({
    title: subject,
    greeting: "Bonjour,",
    introHtml: `<p style="margin:0 0 10px;">${escapeHtml(intro)}</p>${
      requestMessage
        ? `<p style="margin:0;"><strong>Message du client :</strong> ${escapeHtml(requestMessage)}</p>`
        : ""
    }`,
    credentials: [
      { label: "Entreprise", value: companyName },
      { label: "Employés facturables", value: String(current) },
      { label: "Quota inclus", value: String(quota) },
      ...(withTolerance ? [{ label: "Plafond avec tolérance", value: String(hardLimit) }] : []),
    ],
    ctaLabel: "Ouvrir la fiche entreprise",
    ctaUrl: url,
  });
  return deliverMail({
    to,
    subject,
    text,
    html,
    label: isRequest ? "Demande changement d'offre" : "Alerte quota (staff)",
  });
}

/** Équipe GIE : une entreprise demande à changer son effectif déclaré. */
export async function sendEmployeeCountRequestEmail({
  to,
  companyId,
  companyName,
  currentLabel,
  requestedLabel,
  billableCount,
  requesterName,
  requestMessage,
}) {
  const subject = `Demande de changement d'effectif — ${companyName}`;
  const url = appUrl(`/super-admin/entreprises/${companyId}`);
  const intro = `${requesterName || "Un administrateur"} de ${companyName} demande à changer son effectif déclaré : ${currentLabel || "non renseigné"} → ${requestedLabel}.`;
  const text = [
    "Bonjour,",
    "",
    intro,
    ...(requestMessage ? ["", `Message du client : ${requestMessage}`] : []),
    "",
    `Employés facturables aujourd'hui : ${billableCount}`,
    `Accepter ou refuser depuis la fiche entreprise : ${url}`,
    "",
    "Cordialement,",
    "GIE Platform",
  ].join("\n");
  const html = buildBrandedHtml({
    title: subject,
    greeting: "Bonjour,",
    introHtml: `<p style="margin:0 0 10px;">${escapeHtml(intro)}</p>${
      requestMessage
        ? `<p style="margin:0;"><strong>Message du client :</strong> ${escapeHtml(requestMessage)}</p>`
        : ""
    }`,
    credentials: [
      { label: "Entreprise", value: companyName },
      { label: "Effectif déclaré", value: currentLabel || "Non renseigné" },
      { label: "Effectif demandé", value: requestedLabel },
      { label: "Employés facturables", value: String(billableCount) },
    ],
    ctaLabel: "Traiter la demande",
    ctaUrl: url,
  });
  return deliverMail({ to, subject, text, html, label: "Demande changement d'effectif" });
}
