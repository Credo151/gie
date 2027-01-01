import React, { useCallback, useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Download, FileText, ImagePlus, LogIn, Trash2, X } from "lucide-react";
import { cn } from "@/lib/utils";
import AppToast from "../../../components/ui/AppToast";
import LoadingState from "../../../components/ui/LoadingState";
import SurfaceModal from "../../../components/ui/SurfaceModal";
import RowActionIcons from "../../../components/ui/RowActionIcons";
import ConfirmDangerModal from "../../../components/ui/ConfirmDangerModal";
import CompanyKycDocumentsField from "../../../components/features/entreprise/CompanyKycDocumentsField";
import EmployeeCountRequestModal from "../../../components/features/entreprise/EmployeeCountRequestModal";
import authService from "../../../services/authService";
import { getHomeRouteForUser, isCompanyAdmin } from "../../../utils/authRedirect";
import {
  canManageOtherGroupEntities,
  isPdg,
  isReadOnlySession,
} from "../../../constants/companyTypes";
import { operationalCompanyId } from "../../../services/subsidiaryContext";
import {
  getEntrepriseKycDocument,
  getEntrepriseProfile,
  updateEntrepriseProfile,
} from "../../../services/entrepriseService";
import {
  deleteSubsidiary,
  getSubsidiaryDeletionImpact,
  GROUP_CHANGED_EVENT,
  updateSubsidiaryStatus,
} from "../../../services/groupService";
import { notifyCompanyLogoChanged } from "../../../services/companyBrand";
import { getLienQuitus } from "../../../services/quitusLinkService";
import EntrepriseMatriculeFields from "./EntrepriseMatriculeFields";
import { formatEffectif } from "../../../constants/companyEffectifs";
import { COUNTRY_CURRENCY_OPTIONS } from "../../../constants/countriesCurrencies";
import { countryDisplayLabel } from "../../../utils/countryFlag";
import { serializeKycDocuments } from "../../../utils/companyKycFiles";
import "../../../styles/produits.css";
import "../../../styles/company-kyc.css";

const CONTACT_ROLE_OPTIONS = ["Direction", "RH", "Finance", "IT", "Autre"];

function documentsArrayToMap(docs) {
  if (!docs) return {};
  if (Array.isArray(docs)) {
    const out = {};
    for (const doc of docs) {
      if (doc?.key && doc?.fileName) out[doc.key] = { ...doc };
    }
    return out;
  }
  if (typeof docs === "object") return { ...docs };
  return {};
}

const fieldLabelClass =
  "mb-1 block text-left text-xs font-semibold text-[var(--Couleurs-Primaire-950,#1E3A8A)]";
const fieldInputClass =
  "box-border w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-left text-sm text-slate-900 outline-none transition-colors placeholder:text-slate-400 focus:border-[var(--brand-primary,#2563EB)] focus:ring-2 focus:ring-[var(--brand-primary,#2563EB)]/20";

function QuitusBadge({ label, value, tone = "default" }) {
  if (!value) return null;
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 rounded-[4px] border px-2 py-1 text-xs font-semibold",
        tone === "groupe" &&
          "border-blue-200 bg-blue-50 text-[var(--Couleurs-Primaire-950,#1E3A8A)]",
        tone === "filiale" && "border-sky-200 bg-sky-50 text-sky-900",
        tone === "societe" && "border-slate-200 bg-slate-50 text-slate-800",
        tone === "default" && "border-slate-200 bg-white text-slate-700",
      )}
    >
      {label ? <em className="not-italic font-medium text-slate-500">{label}</em> : null}
      <strong className="font-bold">{value}</strong>
    </span>
  );
}

function affichage(valeur) {
  const texte = typeof valeur === "string" ? valeur.trim() : valeur;
  if (texte == null || texte === "") return null;
  return String(texte);
}

function cellule(valeur) {
  const affiche = affichage(valeur);
  return {
    texte: affiche || "—",
    vide: !affiche,
  };
}

function CompanyLogo({
  logoUrl,
  companyName,
  emptyLabel = "Ajouter un logo",
  className,
}) {
  if (logoUrl) {
    return (
      <img
        src={logoUrl}
        alt={`Logo ${companyName || "entreprise"}`}
        className={cn("pe-identity__logo-img object-cover", className)}
      />
    );
  }

  const initiales = String(companyName || "?")
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() || "")
    .join("");

  return (
    <div
      className={cn("pe-identity__logo-empty", className)}
      role="img"
      aria-label={emptyLabel}
    >
      <span className="pe-identity__logo-initiales" aria-hidden>
        {initiales || "?"}
      </span>
    </div>
  );
}

export default function EntrepriseInfoTab() {
  const navigate = useNavigate();
  const [profile, setProfile] = useState(null);
  const [lien, setLien] = useState(() => getLienQuitus());
  const [editOpen, setEditOpen] = useState(false);
  const [draft, setDraft] = useState({});
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState("");
  const [toast, setToast] = useState({ open: false, message: "", tone: "success" });
  const [downloadingDocKey, setDownloadingDocKey] = useState("");
  const [loginAsTarget, setLoginAsTarget] = useState(null);
  const [loginAsBusyId, setLoginAsBusyId] = useState(null);
  const [statusTarget, setStatusTarget] = useState(null);
  const [statusUpdating, setStatusUpdating] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleteUpdating, setDeleteUpdating] = useState(false);
  const [deleteDescendants, setDeleteDescendants] = useState(0);
  const [effectifRequestOpen, setEffectifRequestOpen] = useState(false);
  const currentUser = authService.getUser();
  const canManageOthers = canManageOtherGroupEntities(currentUser);
  const displayedCompanyId = operationalCompanyId();
  const canEditDisplayed =
    !isReadOnlySession(currentUser) &&
    (canManageOthers ||
      displayedCompanyId == null ||
      Number(displayedCompanyId) === Number(currentUser?.companyId) ||
      ["country", "regional", "secondary_admin"].includes(
        currentUser?.appointment?.kind,
      ));
  const canRequestEffectif = isCompanyAdmin(currentUser) && canEditDisplayed;
  // Admin du siège / d'une mère, hors consultation déjà en cours.
  const canLoginAs =
    isCompanyAdmin(currentUser) &&
    Boolean(currentUser?.hasGroupView) &&
    !currentUser?.impersonation;
  const logoInputRef = useRef(null);

  const loadProfile = useCallback(() => {
    setLien(getLienQuitus());
    return getEntrepriseProfile()
      .then(setProfile)
      .catch(() =>
        window.alert("Impossible de charger les informations entreprise."),
      );
  }, []);

  useEffect(() => {
    loadProfile();
  }, [loadProfile]);

  const openEdit = () => {
    setSaveError("");
    setDraft({
      ...profile,
      companyPhone: profile.companyPhone || profile.phone || "",
      documentsMap: documentsArrayToMap(profile.documents),
    });
    setEditOpen(true);
  };

  const handleDownloadKyc = async (doc) => {
    if (!doc?.key || downloadingDocKey) return;
    setDownloadingDocKey(doc.key);
    try {
      const data = await getEntrepriseKycDocument(doc.key);
      const link = document.createElement("a");
      link.href = data.url;
      link.download = data.fileName || doc.fileName || `${doc.key}.pdf`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
    } catch (err) {
      setToast({
        open: true,
        message: err.message || "Impossible d'ouvrir ce document.",
        tone: "error",
      });
    } finally {
      setDownloadingDocKey("");
    }
  };

  const handleLogoFile = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (!file.type.startsWith("image/")) {
      window.alert("Veuillez sélectionner une image (PNG, JPG, SVG…).");
      e.target.value = "";
      return;
    }

    if (file.size > 2 * 1024 * 1024) {
      window.alert("L'image ne doit pas dépasser 2 Mo.");
      e.target.value = "";
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      setDraft((d) => ({ ...d, logoUrl: String(reader.result || "") }));
    };
    reader.readAsDataURL(file);
    e.target.value = "";
  };

  const handleSave = async (e) => {
    e.preventDefault();
    if (!canEditDisplayed) {
      setSaveError("La fiche de cette entreprise est en consultation.");
      return;
    }
    setSaving(true);
    setSaveError("");
    try {
      const companyPhone = String(draft.companyPhone || "").trim();
      const payload = {
        // Le nom n'est pas modifiable ici (super-admin uniquement).
        companyName: profile.companyName,
        country: String(draft.country || "").trim(),
        city: String(draft.city || "").trim(),
        address: String(draft.address || "").trim(),
        phone: companyPhone,
        companyPhone,
        email: String(draft.email || "").trim(),
        website: String(draft.website || "").trim(),
        taxId: String(draft.taxId || "").trim(),
        contactRole: String(draft.contactRole || "").trim(),
        message: String(draft.message || "").trim(),
        logoUrl: draft.logoUrl ?? null,
        documents: serializeKycDocuments(draft.documentsMap || {}),
      };
      const updated = await updateEntrepriseProfile(payload);
      setProfile(updated);
      notifyCompanyLogoChanged(updated?.logoUrl, updated?.companyName);
      window.dispatchEvent(new CustomEvent(GROUP_CHANGED_EVENT));
      setLien(getLienQuitus());
      setEditOpen(false);
      setToast({
        open: true,
        message: "Informations de l'entreprise enregistrées.",
        tone: "success",
      });
    } catch (err) {
      setSaveError(err.message || "Erreur lors de l'enregistrement.");
    } finally {
      setSaving(false);
    }
  };

  if (!profile) {
    return <LoadingState variant="entreprise" label="Chargement de la fiche entreprise…" />;
  }

  const draftLogoUrl = draft.logoUrl || null;
  // Structure org = GIE (source locale) ; Quitus = pont optionnel factu / compta.
  const groupeGie = affichage(profile.groupe) || affichage(profile.companyName);
  const filialeBrute = affichage(profile.filiale);
  const filialeGie =
    (filialeBrute && (countryDisplayLabel(filialeBrute) || filialeBrute)) ||
    (profile.companyType === "holding"
      ? "Siège"
      : profile.companyType === "subsidiary"
        ? affichage(countryDisplayLabel(profile.country)) || affichage(profile.companyName)
        : null);
  const societeQuitus = affichage(lien?.legalName);
  const metaLieu = [groupeGie, filialeGie].filter(Boolean).join(" · ");

  const colonnesEntete = [
    { cle: "nom", label: "Nom" },
    { cle: "groupe", label: "Groupe" },
    { cle: "filiale", label: "Filiale" },
    { cle: "phone", label: "Téléphone" },
    { cle: "email", label: "E-mail" },
    { cle: "actions", label: "Actions" },
  ];

  const selfId = String(currentUser?.companyId ?? "");
  const canEditOwnRow = !isReadOnlySession(currentUser);

  const lignesCoordonnees =
    Array.isArray(profile.coordonnees) && profile.coordonnees.length > 0
      ? profile.coordonnees.map((row) => {
          const estSiege = row.companyType === "holding";
          return {
            id: row.id,
            nom: row.nom || row.companyName || "",
            groupe: row.groupe || (estSiege ? row.nom : "") || "",
            filiale:
              countryDisplayLabel(row.filiale || row.country) ||
              row.filiale ||
              (estSiege ? "Siège" : ""),
            phone: row.phone || "",
            email: row.email || "",
            companyType: row.companyType || "",
            status: row.status || "active",
          };
        })
      : [
          {
            id: profile.companyId || "self",
            nom: profile.companyName || "",
            groupe: groupeGie || "",
            filiale: filialeGie || "",
            phone: profile.companyPhone || profile.phone || "",
            email: profile.email || "",
            companyType: profile.companyType || "",
            status: "active",
          },
        ];

  // « Se connecter en tant que » : l'admin du groupe consulte le compte d'une filiale (lecture seule).
  const handleLoginAs = async () => {
    const ligne = loginAsTarget;
    if (!ligne || loginAsBusyId != null) return;
    setLoginAsBusyId(ligne.id);
    try {
      const { user } = await authService.impersonate(ligne.id);
      // Rechargement complet : plus aucune donnée du compte d'origine en mémoire.
      window.location.assign(getHomeRouteForUser(user));
    } catch (err) {
      setLoginAsBusyId(null);
      setLoginAsTarget(null);
      setToast({
        open: true,
        message: err.message || "Impossible d'ouvrir ce compte.",
        tone: "error",
      });
    }
  };

  const handleRowAction = (key, ligne) => {
    if (key === "detail") {
      navigate(`/admin/parametres/entreprise/${ligne.id}`);
      return;
    }
    if (key === "edit") {
      if (String(ligne.id) === selfId) {
        if (!canEditOwnRow) return;
        openEdit();
        return;
      }
      if (!canManageOthers) return;
      navigate(`/admin/parametres/entreprise/${ligne.id}/modify`);
      return;
    }
    if (key === "login-as") {
      setLoginAsTarget(ligne);
      return;
    }
    if (key === "suspend" || key === "reactivate") {
      setStatusTarget(ligne);
      return;
    }
    if (key === "delete") {
      setDeleteDescendants(0);
      setDeleteTarget(ligne);
      getSubsidiaryDeletionImpact(ligne.id)
        .then((impact) => setDeleteDescendants(Number(impact?.descendants) || 0))
        .catch(() => {});
    }
  };

  const applyStatusChange = async () => {
    if (!statusTarget || statusUpdating) return;
    const next = statusTarget.status === "active" ? "suspended" : "active";
    setStatusUpdating(true);
    try {
      await updateSubsidiaryStatus(statusTarget.id, next);
      setStatusTarget(null);
      await loadProfile();
    } catch (err) {
      window.alert(err.message || "Impossible de modifier le statut.");
    } finally {
      setStatusUpdating(false);
    }
  };

  const applyDelete = async () => {
    if (!deleteTarget || deleteUpdating) return;
    setDeleteUpdating(true);
    try {
      await deleteSubsidiary(deleteTarget.id);
      setDeleteTarget(null);
      await loadProfile();
    } catch (err) {
      window.alert(err.message || "Impossible de supprimer l’entreprise.");
    } finally {
      setDeleteUpdating(false);
    }
  };

  const manquantsOps = [
    profile.companyName,
    profile.companyPhone || profile.phone,
    profile.email,
    profile.address,
  ].filter((valeur) => !affichage(valeur)).length;
  const ficheOpsIncomplete = manquantsOps >= 2;
  const localisationResume = [affichage(profile.city), affichage(countryDisplayLabel(profile.country))]
    .filter(Boolean)
    .join(", ");

  return (
    <>
      <div className="pe-info-layout">
      <article className="pe-info-sheet">
        <header className="pe-identity">
          <CompanyLogo
            logoUrl={profile.logoUrl}
            companyName={profile.companyName}
          />
          <div className="pe-identity__texte">
            <p className="pe-identity__eyebrow">Entreprise</p>
            <h2 className="pe-identity__nom">{profile.companyName || "Sans nom"}</h2>
            <p className="pe-identity__meta">
              {metaLieu || "Fiche GIE"}
              {affichage(profile.email) ? ` · ${profile.email}` : ""}
            </p>
          </div>
          <div className="pe-identity__actions">
            {canEditDisplayed && ficheOpsIncomplete ? (
              <button
                type="button"
                className="pe-btn pe-btn--primary"
                onClick={openEdit}
              >
                Compléter la fiche
              </button>
            ) : null}
            {canEditDisplayed ? (
              <button
                type="button"
                className="pe-btn pe-btn--edit"
                onClick={openEdit}
              >
                Modifier
              </button>
            ) : null}
          </div>
        </header>

        <div className="flex flex-wrap items-center gap-2" aria-label="Structure GIE">
          <QuitusBadge label="Groupe" value={groupeGie || "—"} tone="groupe" />
          {filialeGie ? (
            <QuitusBadge label="Filiale" value={filialeGie} tone="filiale" />
          ) : null}
          {lien ? (
            <>
              <QuitusBadge label="Quitus" value={societeQuitus || "—"} tone="societe" />
              <QuitusBadge label="Devise" value={affichage(lien.currencyCode)} />
            </>
          ) : null}
        </div>

        {ficheOpsIncomplete ? (
          <div className="rounded-lg border border-blue-200/70 bg-blue-50/70 px-3 py-2.5 text-sm font-semibold text-[var(--Couleurs-Primaire-950,#1E3A8A)]">
            {manquantsOps} coordonnées opérationnelles manquent encore (téléphone, e-mail,
            adresse…).
          </div>
        ) : null}

        <dl className="m-0 grid grid-cols-1 gap-x-6 gap-y-3 sm:grid-cols-2">
          {[
            ["Téléphone entreprise", profile.companyPhone || profile.phone],
            ["Site web", profile.website],
            ["Localisation", localisationResume],
            ["Adresse", profile.address],
            ["NIF / IFU", profile.taxId],
            ["Fonction du contact", profile.contactRole],
            ["Besoin", profile.message],
          ].map(([label, valeur]) => (
            <div key={label} className="min-w-0">
              <dt className="text-xs font-semibold text-slate-500">{label}</dt>
              <dd className="m-0 truncate text-sm font-semibold text-slate-900">
                {affichage(valeur) || "—"}
              </dd>
            </div>
          ))}
          <div className="min-w-0">
            <dt className="text-xs font-semibold text-slate-500">Effectif déclaré</dt>
            <dd className="m-0 flex flex-wrap items-center gap-x-2 gap-y-1 text-sm font-semibold text-slate-900">
              <span>{formatEffectif(profile.employeeCount) || "—"}</span>
              {profile.employeeCountRequest ? (
                <span className="rounded-[4px] border border-amber-200 bg-amber-50 px-1.5 py-0.5 text-[11px] font-semibold text-amber-800">
                  Demande en attente : {formatEffectif(profile.employeeCountRequest.value)}
                </span>
              ) : canRequestEffectif ? (
                <button
                  type="button"
                  className="cursor-pointer !border-0 !bg-transparent !p-0 text-xs font-semibold text-[#3f6377] underline-offset-2 hover:underline"
                  onClick={() => setEffectifRequestOpen(true)}
                >
                  Demander un changement
                </button>
              ) : null}
            </dd>
          </div>
          <div className="min-w-0 sm:col-span-2">
            <dt className="text-xs font-semibold text-slate-500">Documents KYC</dt>
            <dd className="m-0 mt-1 text-sm font-semibold text-slate-900">
              {Array.isArray(profile.documents) && profile.documents.length ? (
                <div className="flex flex-wrap gap-2">
                  {profile.documents.map((doc) =>
                    doc.hasData ? (
                      <button
                        key={doc.key || doc.fileName}
                        type="button"
                        disabled={downloadingDocKey === doc.key}
                        onClick={() => handleDownloadKyc(doc)}
                        className="inline-flex cursor-pointer items-center gap-1.5 rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-semibold text-slate-800 transition-colors hover:border-[#557C91]/50 hover:bg-[#eef3f6] disabled:opacity-60"
                        title={`Télécharger ${doc.fileName}`}
                      >
                        <FileText className="size-3.5 text-[#557C91]" aria-hidden />
                        <span>{doc.label || doc.fileName}</span>
                        <Download className="size-3 text-slate-400" aria-hidden />
                      </button>
                    ) : (
                      <span
                        key={doc.key || doc.fileName}
                        className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-semibold text-slate-700"
                      >
                        <FileText className="size-3.5 text-slate-400" aria-hidden />
                        <span>{doc.label || doc.fileName}</span>
                      </span>
                    ),
                  )}
                </div>
              ) : (
                "—"
              )}
            </dd>
          </div>
        </dl>
      </article>

      <section className="pe-matricule-panel" aria-label="Matricule employés">
        <div className="pe-matricule-panel__head">
          <h3 className="pe-matricule-panel__title">Matricule employés</h3>
          <p className="pe-matricule-panel__desc">
            Préfixe unique de l’entité, utilisé pour générer les matricules RH
          </p>
        </div>
        <EntrepriseMatriculeFields
          companyName={profile.companyName}
          matriculePrefix={profile.matriculePrefix}
          nextMatriculePreview={profile.nextMatriculePreview}
          onUpdated={setProfile}
          readOnly={!canEditDisplayed}
        />
      </section>

        <div className="pe-info-table-wrap">
          <table className="pe-info-table">
            <caption className="pe-info-table__caption">
              Coordonnées GIE — siège et filiales du groupe
            </caption>
            <thead>
              <tr>
                {colonnesEntete.map((col) => (
                  <th key={col.cle} scope="col">
                    {col.label}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {lignesCoordonnees.map((ligne) => {
                const isActive = ligne.status !== "suspended";
                const isSelf = String(ligne.id) === selfId;
                return (
                  <tr key={ligne.id}>
                    {colonnesEntete.map((col) => {
                      if (col.cle === "actions") {
                        return (
                          <td
                            key={col.cle}
                            className="pe-info-table__actions"
                            onClick={(e) => e.stopPropagation()}
                          >
                            <RowActionIcons
                              items={[
                                {
                                  key: "detail",
                                  label: "Voir détails",
                                  icon: "eye",
                                },
                                ...((isSelf && canEditOwnRow) || canManageOthers
                                  ? [
                                      {
                                        key: "edit",
                                        label: "Modifier",
                                        icon: "edit",
                                      },
                                    ]
                                  : []),
                                ...(isSelf
                                  ? []
                                  : [
                                      ...(canLoginAs
                                        ? [
                                            {
                                              key: "login-as",
                                              label: "Log as",
                                              icon: <LogIn aria-hidden />,
                                              disabled: loginAsBusyId != null,
                                            },
                                          ]
                                        : []),
                                      ...(canManageOthers
                                        ? [
                                            isActive
                                              ? {
                                                  key: "suspend",
                                                  label: "Suspendre",
                                                  icon: "ban",
                                                  danger: true,
                                                }
                                              : {
                                                  key: "reactivate",
                                                  label: "Activer",
                                                  icon: "refresh",
                                                },
                                          ]
                                        : []),
                                      ...(isPdg(currentUser)
                                        ? [
                                            {
                                              key: "delete",
                                              label: "Supprimer",
                                              icon: "trash",
                                              danger: true,
                                            },
                                          ]
                                        : []),
                                    ]),
                              ]}
                              onAction={(key) => handleRowAction(key, ligne)}
                            />
                          </td>
                        );
                      }
                      const { texte, vide } = cellule(ligne[col.cle]);
                      return (
                        <td key={col.cle} className={vide ? "is-empty" : undefined}>
                          {texte}
                        </td>
                      );
                    })}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      <ConfirmDangerModal
        open={Boolean(statusTarget)}
        onCancel={() => {
          if (statusUpdating) return;
          setStatusTarget(null);
        }}
        onConfirm={applyStatusChange}
        subjectType="filiale"
        title={
          statusTarget?.status === "active"
            ? `Suspendre ${statusTarget?.nom || "cette entreprise"} ?`
            : `Activer ${statusTarget?.nom || "cette entreprise"} ?`
        }
        message={
          statusTarget?.status === "active"
            ? "Les utilisateurs de cette entreprise ne pourront plus se connecter tant qu’elle est suspendue."
            : "L’entreprise et ses utilisateurs pourront à nouveau se connecter."
        }
        confirmLabel={statusTarget?.status === "active" ? "Suspendre" : "Activer"}
        confirmDanger={statusTarget?.status === "active"}
        ariaLabel="Confirmer le changement de statut"
      />

      <ConfirmDangerModal
        open={Boolean(loginAsTarget)}
        onCancel={() => {
          if (loginAsBusyId != null) return;
          setLoginAsTarget(null);
        }}
        onConfirm={handleLoginAs}
        title={`Se connecter au compte de ${loginAsTarget?.nom || "cette entreprise"} ?`}
        message={
          "Vous allez quitter votre session et ouvrir le compte de son administrateur, " +
          "en lecture seule : vous pourrez tout consulter, mais rien modifier. " +
          "Un bandeau vous permettra de revenir à votre compte à tout moment. " +
          "Cette connexion est enregistrée dans le journal d’activité."
        }
        confirmLabel={loginAsBusyId != null ? "Connexion…" : "Se connecter"}
        confirmDanger={false}
        showIcon={false}
        ariaLabel="Confirmer la connexion au compte"
      />

      <ConfirmDangerModal
        open={Boolean(deleteTarget)}
        onCancel={() => {
          if (deleteUpdating) return;
          setDeleteTarget(null);
        }}
        onConfirm={applyDelete}
        subjectType="filiale"
        title={`Supprimer ${deleteTarget?.nom || "cette entreprise"} ?`}
        message={
          (deleteDescendants > 0
            ? `Elle disparaîtra du groupe avec ${deleteDescendants} entité${deleteDescendants > 1 ? "s" : ""} rattachée${deleteDescendants > 1 ? "s" : ""} (filiales comprises). `
            : "Elle disparaîtra du groupe. ") +
          "La suppression ne concerne que GIE : les sociétés Quitus ne sont pas supprimées, Quitus est seulement notifié. Cette action est irréversible."
        }
        confirmLabel={deleteUpdating ? "Suppression…" : "Supprimer"}
        confirmDanger
        ariaLabel="Confirmer la suppression"
      />

      <SurfaceModal
        open={editOpen}
        onClose={() => setEditOpen(false)}
        className="!flex !max-h-[calc(100dvh-1.5rem)] !w-[min(720px,calc(100vw-1.5rem))] !max-w-[720px] !flex-col !overflow-hidden !p-0 !text-left"
        ariaLabel="Modifier l'entreprise"
      >
        <div className="flex shrink-0 items-center justify-between gap-3 border-b border-slate-200 px-4 py-2.5">
          <div className="min-w-0 text-left">
            <h3 className="m-0 text-base font-bold text-[var(--Couleurs-Primaire-950,#1E3A8A)]">
              Modifier l&apos;entreprise
            </h3>
            <p className="m-0 truncate text-[11px] text-slate-500">
              Coordonnées, informations légales et pièces KYC de l&apos;entreprise
            </p>
          </div>
          <button
            type="button"
            className="inline-flex size-8 shrink-0 cursor-pointer items-center justify-center rounded-md !p-0 text-slate-500 hover:bg-slate-100 hover:text-slate-800"
            onClick={() => setEditOpen(false)}
            aria-label="Fermer"
          >
            <X className="size-4" aria-hidden />
          </button>
        </div>

        <form
          className="flex min-h-0 flex-1 flex-col text-left"
          onSubmit={handleSave}
        >
          <div className="min-h-0 flex-1 space-y-3.5 overflow-y-auto px-4 py-3">
            {saveError ? (
              <p className="m-0 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs font-semibold text-red-700">
                {saveError}
              </p>
            ) : null}

            <div className="flex flex-wrap items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2">
              <QuitusBadge tone="groupe" value={groupeGie || "Groupe"} />
              {filialeGie ? (
                <QuitusBadge label="Filiale" value={filialeGie} tone="filiale" />
              ) : null}
              {lien ? (
                <QuitusBadge
                  label="Quitus"
                  value={societeQuitus || "lié"}
                  tone="societe"
                />
              ) : null}
            </div>

            <div className="flex items-center gap-3 rounded-lg border border-dashed border-slate-300 bg-slate-50 px-3 py-2">
              <CompanyLogo
                logoUrl={draftLogoUrl}
                companyName={draft.companyName}
                emptyLabel="Aucun logo"
                className="!size-10 !shrink-0 !rounded-md"
              />
              <div className="min-w-0 flex-1">
                <p className="m-0 text-xs font-semibold text-[var(--Couleurs-Primaire-950,#1E3A8A)]">
                  Logo
                </p>
                <p className="m-0 text-[11px] text-slate-500">PNG, JPG, SVG — 2 Mo max.</p>
              </div>
              <input
                ref={logoInputRef}
                type="file"
                accept="image/png,image/jpeg,image/jpg,image/webp,image/svg+xml"
                className="hidden"
                onChange={handleLogoFile}
              />
              <div className="flex shrink-0 gap-1.5">
                <button
                  type="button"
                  className="pe-btn pe-btn--primary gap-1 px-2.5 py-1.5 text-xs"
                  onClick={() => logoInputRef.current?.click()}
                >
                  <ImagePlus className="size-3.5" aria-hidden />
                  {draftLogoUrl ? "Changer" : "Ajouter"}
                </button>
                {draftLogoUrl ? (
                  <button
                    type="button"
                    className="pe-btn pe-btn--ghost gap-1 px-2 py-1.5 text-xs text-red-700"
                    onClick={() => setDraft((d) => ({ ...d, logoUrl: null }))}
                    aria-label="Supprimer le logo"
                  >
                    <Trash2 className="size-3.5" aria-hidden />
                  </button>
                ) : null}
              </div>
            </div>

            <div className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2.5 text-left">
              <span className={fieldLabelClass}>Nom de l&apos;entreprise</span>
              <p className="m-0 text-sm font-semibold text-slate-900">
                {draft.companyName || "—"}
              </p>
              <p className="m-0 mt-1 text-[11px] text-slate-500">
                Réservé à l&apos;équipe GIE — contactez le support pour un changement de
                raison sociale.
              </p>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <label className="block text-left">
                <span className={fieldLabelClass}>Pays</span>
                <select
                  className={`${fieldInputClass} app-native-select`}
                  value={draft.country || ""}
                  onChange={(e) =>
                    setDraft((d) => ({ ...d, country: e.target.value }))
                  }
                >
                  <option value="">— Choisir —</option>
                  {draft.country &&
                  !COUNTRY_CURRENCY_OPTIONS.some((o) => o.pays === draft.country) ? (
                    <option value={draft.country}>{countryDisplayLabel(draft.country)}</option>
                  ) : null}
                  {COUNTRY_CURRENCY_OPTIONS.map((opt) => (
                    <option key={opt.pays} value={opt.pays}>
                      {countryDisplayLabel(opt.pays)}
                    </option>
                  ))}
                </select>
              </label>

              <label className="block text-left">
                <span className={fieldLabelClass}>Ville</span>
                <input
                  className={fieldInputClass}
                  value={draft.city || ""}
                  onChange={(e) =>
                    setDraft((d) => ({ ...d, city: e.target.value }))
                  }
                  placeholder="Paris, Cotonou, Abidjan…"
                />
              </label>

              <label className="block text-left sm:col-span-2">
                <span className={fieldLabelClass}>Adresse du site</span>
                <input
                  className={fieldInputClass}
                  value={draft.address || ""}
                  onChange={(e) =>
                    setDraft((d) => ({ ...d, address: e.target.value }))
                  }
                  placeholder="Adresse opérationnelle"
                />
              </label>

              <label className="block text-left">
                <span className={fieldLabelClass}>Téléphone entreprise</span>
                <input
                  className={fieldInputClass}
                  type="tel"
                  value={draft.companyPhone || ""}
                  onChange={(e) =>
                    setDraft((d) => ({ ...d, companyPhone: e.target.value }))
                  }
                  placeholder="+33 1 … / +229 …"
                />
              </label>

              <label className="block text-left">
                <span className={fieldLabelClass}>E-mail</span>
                <input
                  className={fieldInputClass}
                  type="email"
                  value={draft.email || ""}
                  onChange={(e) =>
                    setDraft((d) => ({ ...d, email: e.target.value }))
                  }
                  placeholder="contact@entreprise.com"
                />
              </label>

              <label className="block text-left">
                <span className={fieldLabelClass}>Site web</span>
                <input
                  className={fieldInputClass}
                  value={draft.website || ""}
                  onChange={(e) =>
                    setDraft((d) => ({ ...d, website: e.target.value }))
                  }
                  placeholder="https://entreprise.com"
                />
              </label>

              <div className="block text-left">
                <span className={fieldLabelClass}>Effectif déclaré</span>
                <div className="flex min-h-[38px] items-center justify-between gap-2 rounded-md border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-700">
                  <span className="font-semibold">
                    {formatEffectif(profile.employeeCount) || "Non renseigné"}
                  </span>
                  {profile.employeeCountRequest ? (
                    <span className="text-[11px] font-semibold text-amber-700">
                      Demande en attente
                    </span>
                  ) : canRequestEffectif ? (
                    <button
                      type="button"
                      className="cursor-pointer !border-0 !bg-transparent !p-0 text-xs font-semibold text-[#3f6377] hover:underline"
                      onClick={() => setEffectifRequestOpen(true)}
                    >
                      Demander un changement
                    </button>
                  ) : null}
                </div>
                <span className="mt-1 block text-[11px] text-slate-500">
                  Lié à votre contrat : modifiable par l&apos;équipe GIE sur demande.
                </span>
              </div>

              <label className="block text-left">
                <span className={fieldLabelClass}>NIF / IFU</span>
                <input
                  className={fieldInputClass}
                  value={draft.taxId || ""}
                  onChange={(e) =>
                    setDraft((d) => ({ ...d, taxId: e.target.value }))
                  }
                  placeholder="Identifiant fiscal"
                />
              </label>

              <label className="block text-left">
                <span className={fieldLabelClass}>Fonction du contact</span>
                <select
                  className={`${fieldInputClass} app-native-select`}
                  value={draft.contactRole || ""}
                  onChange={(e) =>
                    setDraft((d) => ({ ...d, contactRole: e.target.value }))
                  }
                >
                  <option value="">— Sélectionner —</option>
                  {draft.contactRole &&
                  !CONTACT_ROLE_OPTIONS.includes(draft.contactRole) ? (
                    <option value={draft.contactRole}>{draft.contactRole}</option>
                  ) : null}
                  {CONTACT_ROLE_OPTIONS.map((role) => (
                    <option key={role} value={role}>
                      {role}
                    </option>
                  ))}
                </select>
              </label>

              <label className="block text-left sm:col-span-2">
                <span className={fieldLabelClass}>Besoin / informations complémentaires</span>
                <textarea
                  rows={2}
                  className={fieldInputClass}
                  value={draft.message || ""}
                  onChange={(e) =>
                    setDraft((d) => ({ ...d, message: e.target.value }))
                  }
                  placeholder="Précisions sur l'activité ou le besoin…"
                />
              </label>
            </div>

            <div className="pt-1">
              <span className={fieldLabelClass}>Documents KYC</span>
              <CompanyKycDocumentsField
                dense
                value={draft.documentsMap || {}}
                onChange={(documentsMap) =>
                  setDraft((d) => ({ ...d, documentsMap }))
                }
              />
            </div>
          </div>

          <div className="flex shrink-0 flex-wrap items-center justify-end gap-2 border-t border-slate-200 bg-white px-4 py-3">
            <button
              type="button"
              className="pe-btn pe-btn--ghost px-3 py-1.5 text-sm"
              onClick={() => setEditOpen(false)}
            >
              Annuler
            </button>
            <button
              type="submit"
              className="pe-btn pe-btn--primary px-4 py-1.5 text-sm font-bold"
              disabled={saving}
            >
              {saving ? "Enregistrement…" : "Enregistrer"}
            </button>
          </div>
        </form>
      </SurfaceModal>

      <EmployeeCountRequestModal
        open={effectifRequestOpen}
        onClose={() => setEffectifRequestOpen(false)}
        currentValue={profile.employeeCount}
        onSent={(result) => {
          setEffectifRequestOpen(false);
          setProfile((p) => ({
            ...p,
            employeeCountRequest: result?.request
              ? { value: result.request.value, requestedAt: result.request.requestedAt }
              : null,
          }));
          setToast({
            open: true,
            message: "Demande envoyée à l'équipe GIE. Vous serez notifié de sa décision.",
            tone: "success",
          });
        }}
      />

      <AppToast
        open={toast.open}
        message={toast.message}
        tone={toast.tone}
        onClose={() => setToast((t) => ({ ...t, open: false }))}
      />
    </>
  );
}
