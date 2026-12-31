import React, { useCallback, useEffect, useMemo, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import {
  Building2,
  Briefcase,
  FileCheck,
  Globe,
  KeyRound,
  MapPin,
  Phone,
  Save,
  UserRound,
  Users,
} from "lucide-react";
import authService from "../../services/authService";
import {
  canManageOtherGroupEntities,
  canShowGroupView,
  COMPANY_TYPE_LABELS,
} from "../../constants/companyTypes";
import { COUNTRY_CURRENCY_OPTIONS } from "../../constants/countriesCurrencies";
import { countryDisplayLabel } from "../../utils/countryFlag";
import { formatEffectif } from "../../constants/companyEffectifs";
import BreadcrumbTrail from "../../components/ui/BreadcrumbTrail";
import ListPageHeader from "../../components/ui/ListPageHeader";
import StatusPill from "../../components/ui/StatusPill";
import ConfirmDangerModal from "../../components/ui/ConfirmDangerModal";
import SuccessFeedbackModal from "../../components/ui/SuccessFeedbackModal";
import CompanyKycDocumentsField from "../../components/features/entreprise/CompanyKycDocumentsField";
import SubsidiaryModulesPanel from "../../components/features/ressources-humaines/SubsidiaryModulesPanel";
import {
  getGroupOverview,
  getSubsidiaryDetail,
  updateSubsidiaryProfile,
  updateSubsidiaryStatus,
} from "../../services/groupService";
import {
  clearSubsidiaryContext,
  getSubsidiaryContext,
} from "../../services/subsidiaryContext";
import { serializeKycDocuments } from "../../utils/companyKycFiles";
import "../../styles/ressources-humaines.css";
import "../../styles/rh-group.css";
import "../../styles/company-kyc.css";

const PARAM_ENTREPRISE = "/admin/parametres/entreprise";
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

function formFromFiliale(filiale) {
  return {
    name: filiale?.name || "",
    country: filiale?.country || "",
    city: filiale?.city || "",
    address: filiale?.address || "",
    phone: filiale?.companyPhone || filiale?.phone || "",
    email: filiale?.email || "",
    adminEmail: filiale?.adminEmail || "",
    website: filiale?.website || "",
    employeeCount: filiale?.employeeCount || "",
    taxId: filiale?.taxId || "",
    contactRole: filiale?.contactRole || "",
    message: filiale?.message || "",
    documentsMap: documentsArrayToMap(filiale?.documents),
  };
}

export default function DetailFilialeRh() {
  const { companyId } = useParams();
  const navigate = useNavigate();
  const [holdingName, setHoldingName] = useState(
    () => authService.getUser()?.companyName || "Siège",
  );
  const [holdingWithQuitus, setHoldingWithQuitus] = useState(
    () => Boolean(authService.getUser()?.withQuitus),
  );
  const [holdingModules, setHoldingModules] = useState([]);
  const [filiale, setFiliale] = useState(null);
  const [form, setForm] = useState(formFromFiliale(null));
  const [loading, setLoading] = useState(true);
  const [savingInfo, setSavingInfo] = useState(false);
  const [error, setError] = useState("");
  const [infoError, setInfoError] = useState("");
  const [statusModalOpen, setStatusModalOpen] = useState(false);
  const [statusUpdating, setStatusUpdating] = useState(false);
  const [successOpen, setSuccessOpen] = useState(false);
  const [successMessage, setSuccessMessage] = useState("");

  const reloadFiliale = useCallback(() => {
    setLoading(true);
    setError("");
    const user = authService.getUser();
    if (!canShowGroupView(user)) {
      navigate(PARAM_ENTREPRISE, { replace: true });
      return;
    }
    Promise.all([getSubsidiaryDetail(companyId), getGroupOverview().catch(() => null)])
      .then(([found, overview]) => {
        setFiliale(found);
        setForm(formFromFiliale(found));
        if (overview?.holding) {
          setHoldingName(overview.holding.name || user?.companyName || "Siège");
          setHoldingWithQuitus(Boolean(overview.holding.withQuitus));
          setHoldingModules(overview.holding.modules || []);
        } else {
          setHoldingName(user?.companyName || "Siège");
          setHoldingWithQuitus(Boolean(user?.withQuitus));
        }
      })
      .catch((err) => {
        setFiliale(null);
        setError(err.message || "Impossible de charger la filiale");
      })
      .finally(() => setLoading(false));
  }, [companyId, navigate]);

  useEffect(() => {
    reloadFiliale();
  }, [reloadFiliale]);

  const isActive = filiale?.status === "active";
  const isOwnCompany =
    Boolean(filiale?.id) &&
    String(filiale.id) === String(authService.getUser()?.companyId ?? "");
  const canManageOthers = canManageOtherGroupEntities(authService.getUser());
  const canEditEntity = isOwnCompany || canManageOthers;
  const canToggleStatus = !isOwnCompany && canManageOthers;

  useEffect(() => {
    if (!filiale || canEditEntity) return;
    navigate(`${PARAM_ENTREPRISE}/${filiale.id}`, { replace: true });
  }, [filiale, canEditEntity, navigate]);

  const dirty = useMemo(() => {
    if (!filiale) return false;
    const initial = formFromFiliale(filiale);
    const scalarKeys = [
      "name",
      "country",
      "city",
      "address",
      "phone",
      "email",
      "website",
      "taxId",
      "contactRole",
      "message",
    ];
    if (
      scalarKeys.some(
        (key) => String(form[key] || "") !== String(initial[key] || ""),
      )
    ) {
      return true;
    }
    if (
      !isOwnCompany &&
      String(form.adminEmail || "").trim().toLowerCase() !==
        String(initial.adminEmail || "").trim().toLowerCase()
    ) {
      return true;
    }
    const initDocs = initial.documentsMap || {};
    const curDocs = form.documentsMap || {};
    const allKeys = new Set([...Object.keys(initDocs), ...Object.keys(curDocs)]);
    for (const k of allKeys) {
      if (
        (initDocs[k]?.fileName || "") !== (curDocs[k]?.fileName || "") ||
        Boolean(curDocs[k]?.dataUrl)
      ) {
        return true;
      }
    }
    return false;
  }, [filiale, form, isOwnCompany]);

  const setField = (key, value) => {
    setForm((prev) => ({ ...prev, [key]: value }));
    setInfoError("");
  };

  const saveInfos = async (e) => {
    e.preventDefault();
    if (!filiale || savingInfo || !canEditEntity) return;
    if (!isOwnCompany && !form.name.trim()) {
      setInfoError("Le nom de l'entreprise est requis.");
      return;
    }
    const nextAdminEmail = form.adminEmail.trim().toLowerCase();
    const prevAdminEmail = String(filiale.adminEmail || "")
      .trim()
      .toLowerCase();
    if (!isOwnCompany && prevAdminEmail && !nextAdminEmail) {
      setInfoError("L'e-mail de connexion administrateur ne peut pas être vide.");
      return;
    }
    if (
      !isOwnCompany &&
      nextAdminEmail &&
      nextAdminEmail !== prevAdminEmail &&
      !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(nextAdminEmail)
    ) {
      setInfoError("L'adresse e-mail du login administrateur est invalide.");
      return;
    }
    setSavingInfo(true);
    setInfoError("");
    try {
      const phone = form.phone.trim();
      const updated = await updateSubsidiaryProfile(filiale.id, {
        name: isOwnCompany ? filiale.name : form.name.trim(),
        country: form.country.trim(),
        city: form.city.trim(),
        address: form.address.trim(),
        phone,
        companyPhone: phone,
        email: form.email.trim(),
        ...(!isOwnCompany ? { adminEmail: nextAdminEmail } : {}),
        website: form.website.trim(),
        taxId: form.taxId.trim(),
        contactRole: form.contactRole.trim(),
        message: form.message.trim(),
        documents: serializeKycDocuments(form.documentsMap || {}),
      });
      const pendingLogin = updated?.adminEmailChange?.pendingEmail;
      const entityHasQuitus = Boolean(filiale.withQuitus);
      const msg = pendingLogin
        ? entityHasQuitus
          ? `Informations enregistrées. Un e-mail a été envoyé à ${pendingLogin} pour confirmer la nouvelle adresse de connexion et définir un mot de passe (l'ancien login reste actif jusque-là). Après confirmation, Quitus sera informé et renverra ses accès à cette adresse.`
          : `Informations enregistrées. Un e-mail a été envoyé à ${pendingLogin} pour confirmer la nouvelle adresse de connexion et définir un mot de passe (l'ancien login reste actif jusque-là).`
        : isOwnCompany
          ? "Informations de l'entreprise enregistrées."
          : "Informations de la filiale enregistrées.";
      navigate(`${PARAM_ENTREPRISE}/${companyId}`, {
        state: { successMessage: msg },
      });
    } catch (err) {
      setInfoError(err.message || "Impossible d’enregistrer les informations.");
    } finally {
      setSavingInfo(false);
    }
  };

  const applyStatusChange = async () => {
    if (!filiale || statusUpdating || !canToggleStatus) return;
    const nextStatus = isActive ? "suspended" : "active";
    setStatusUpdating(true);
    try {
      const updated = await updateSubsidiaryStatus(filiale.id, nextStatus);
      const ctx = getSubsidiaryContext();
      if (ctx?.companyId === filiale.id && nextStatus === "suspended") {
        clearSubsidiaryContext();
      }
      setFiliale((current) => ({ ...current, ...updated, status: nextStatus }));
      setStatusModalOpen(false);
      setSuccessMessage(
        nextStatus === "suspended"
          ? `${filiale.name} a été suspendue.`
          : `${filiale.name} a été réactivée.`,
      );
      setSuccessOpen(true);
      reloadFiliale();
    } catch (err) {
      window.alert(err.message || "Impossible de modifier le statut");
    } finally {
      setStatusUpdating(false);
    }
  };

  if (loading) {
    return (
      <div className="rh-group-page">
        <p className="rh-group-loading">Chargement de la filiale…</p>
      </div>
    );
  }

  if (error || !filiale) {
    return (
      <div className="rh-group-page">
        <p className="rh-group-error">{error || "Filiale introuvable"}</p>
        <div className="rh-group-detail__actions-row">
          <button type="button" className="btn-outline" onClick={reloadFiliale}>
            Réessayer
          </button>
          <Link to={PARAM_ENTREPRISE} className="btn-outline">
            Retour aux paramètres
          </Link>
        </div>
      </div>
    );
  }

  const statusLabel = isActive ? "Active" : "Suspendue";
  const statusModalMessage = isActive
    ? `Suspendre ${filiale.name} ? Les utilisateurs de cette filiale ne pourront plus se connecter et les données RH ne seront plus accessibles via le contexte filiale.`
    : `Réactiver ${filiale.name} ? L'accès sera rétabli pour les utilisateurs de la filiale.`;

  const offreLabel =
    holdingWithQuitus || filiale.withQuitus ? "GIE + Quitus" : "GIE uniquement";

  return (
    <div className="rh-group-page">
      <ConfirmDangerModal
        open={statusModalOpen}
        onCancel={() => {
          if (statusUpdating) return;
          setStatusModalOpen(false);
        }}
        onConfirm={applyStatusChange}
        ariaLabel={isActive ? "Suspendre la filiale" : "Réactiver la filiale"}
        subjectType="filiale"
        confirmLabel={isActive ? "Suspendre" : "Réactiver"}
        message={statusModalMessage}
      />
      <SuccessFeedbackModal
        open={successOpen}
        onClose={() => setSuccessOpen(false)}
        ariaLabel="Opération réussie"
        title={successMessage || "Opération réussie"}
      />

      <ListPageHeader
        breadcrumb={
          <BreadcrumbTrail
            items={[
              { label: "Paramètres", to: PARAM_ENTREPRISE },
              { label: "Entreprise", to: PARAM_ENTREPRISE },
              {
                label: filiale.name || "Fiche",
                to: `${PARAM_ENTREPRISE}/${companyId}`,
              },
              { label: "Modifier", current: true },
            ]}
          />
        }
        title={filiale.name}
        actions={
          <div className="rh-group-detail__header-actions">
            <StatusPill
              status={statusLabel}
              tone={isActive ? "active" : "inactive"}
              onClick={
                canToggleStatus ? () => setStatusModalOpen(true) : undefined
              }
              disabled={statusUpdating}
              title={
                canToggleStatus
                  ? isActive
                    ? "Cliquer pour suspendre cette entité"
                    : "Cliquer pour réactiver cette entité"
                  : undefined
              }
            />
            {canToggleStatus ? (
              <button
                type="button"
                className={
                  isActive ? "btn-outline btn-outline--danger" : "btn-primary"
                }
                onClick={() => setStatusModalOpen(true)}
              >
                {isActive ? "Suspendre" : "Réactiver"}
              </button>
            ) : null}
            <Link
              to={`${PARAM_ENTREPRISE}/${companyId}`}
              className="btn-outline"
            >
              Retour
            </Link>
          </div>
        }
      />

      <header className="rh-group-detail-hero">
        <div className="rh-group-detail-hero__main">
          <span className="rh-group-detail-hero__avatar" aria-hidden>
            {String(filiale.name || "?").charAt(0).toUpperCase()}
          </span>
          <div className="rh-group-detail-hero__body">
            <div className="rh-group-detail-hero__title-row">
              <p className="rh-group-detail-hero__eyebrow">Modifier</p>
              {filiale.slug ? (
                <code className="rh-group-detail-hero__slug">{filiale.slug}</code>
              ) : null}
            </div>
            <ul className="rh-group-detail-hero__chips">
              <li>
                {isOwnCompany
                  ? COMPANY_TYPE_LABELS[filiale.companyType] || "Siège"
                  : `Filiale de ${holdingName}`}
              </li>
              {filiale.country ? <li>{countryDisplayLabel(filiale.country)}</li> : null}
              <li>{offreLabel}</li>
            </ul>
          </div>
        </div>
        <dl className="rh-group-detail-hero__stats">
          <div>
            <dt>Employés</dt>
            <dd>{filiale.employesCount ?? 0}</dd>
          </div>
          <div>
            <dt>Comptes</dt>
            <dd>{filiale.usersCount ?? 0}</dd>
          </div>
        </dl>
      </header>

      {!isOwnCompany ? (
        <div className="rh-group-detail-split">
          <SubsidiaryModulesPanel
            filiale={filiale}
            holdingModules={holdingModules}
            holdingWithQuitus={holdingWithQuitus}
            onSaved={(updated) => {
              if (!dirty) {
                navigate(`${PARAM_ENTREPRISE}/${companyId}`, {
                  state: {
                    successMessage: "Modules de la filiale enregistrés.",
                  },
                });
                return;
              }
              if (updated) {
                setFiliale((current) => ({ ...current, ...updated }));
              }
              reloadFiliale();
            }}
          />
        </div>
      ) : null}

      <form
        className="rh-group-detail-card rh-group-detail-card--form"
        onSubmit={saveInfos}
        aria-labelledby="filiale-infos"
      >
        <div className="rh-group-detail-card__head">
          <div>
            <h2 id="filiale-infos" className="rh-group-detail-card__title">
              Informations
            </h2>
            <p className="rh-group-detail-card__hint">
              {isOwnCompany
                ? "Modifiez les coordonnées, les informations légales et les pièces KYC de votre entreprise."
                : "Modifiez l’identité, les coordonnées et les pièces KYC de cette filiale."}
            </p>
          </div>
          <button
            type="submit"
            className="btn-primary rh-group-detail__save"
            disabled={savingInfo || !dirty}
          >
            <Save size={15} aria-hidden />
            {savingInfo ? "Enregistrement…" : "Enregistrer"}
          </button>
        </div>

        {infoError ? <p className="rh-group-error">{infoError}</p> : null}

        <div className="rh-group-form__grid rh-group-detail-form-grid">
          <label className="rh-group-form__field">
            <span>
              <Building2 size={14} aria-hidden />{" "}
              {isOwnCompany ? "Nom de l'entreprise" : "Nom de la filiale"}
            </span>
            <input
              type="text"
              value={form.name}
              onChange={(e) => setField("name", e.target.value)}
              required={!isOwnCompany}
              readOnly={isOwnCompany}
              disabled={isOwnCompany}
              title={
                isOwnCompany
                  ? "Le changement de raison sociale du siège est réservé à l'équipe GIE."
                  : undefined
              }
            />
          </label>
          <label className="rh-group-form__field">
            <span>
              <MapPin size={14} aria-hidden /> Pays
            </span>
            <select
              value={form.country}
              onChange={(e) => setField("country", e.target.value)}
            >
              <option value="">— Choisir —</option>
              {form.country &&
              !COUNTRY_CURRENCY_OPTIONS.some((o) => o.pays === form.country) ? (
                <option value={form.country}>{countryDisplayLabel(form.country)}</option>
              ) : null}
              {COUNTRY_CURRENCY_OPTIONS.map((opt) => (
                <option key={opt.pays} value={opt.pays}>
                  {countryDisplayLabel(opt.pays)}
                </option>
              ))}
            </select>
          </label>
          <label className="rh-group-form__field">
            <span>
              <MapPin size={14} aria-hidden /> Ville
            </span>
            <input
              type="text"
              value={form.city}
              onChange={(e) => setField("city", e.target.value)}
              placeholder="Abidjan, Cotonou, Paris…"
            />
          </label>
          <label className="rh-group-form__field">
            <span>
              <Phone size={14} aria-hidden /> Téléphone entreprise
            </span>
            <input
              type="tel"
              value={form.phone}
              onChange={(e) => setField("phone", e.target.value)}
              placeholder="+33 1 … / +229 …"
            />
          </label>
          <label className="rh-group-form__field">
            <span>
              <MapPin size={14} aria-hidden /> Adresse
            </span>
            <input
              type="text"
              value={form.address}
              onChange={(e) => setField("address", e.target.value)}
              placeholder="Adresse postale"
            />
          </label>
          <label className="rh-group-form__field">
            <span>
              <UserRound size={14} aria-hidden /> E-mail entreprise
            </span>
            <input
              type="email"
              value={form.email}
              onChange={(e) => setField("email", e.target.value)}
              placeholder="contact@entreprise.com"
            />
          </label>
          {!isOwnCompany ? (
            <label className="rh-group-form__field">
              <span>
                <KeyRound size={14} aria-hidden /> Login administrateur
              </span>
              <input
                type="email"
                value={form.adminEmail}
                onChange={(e) => setField("adminEmail", e.target.value)}
                placeholder="admin@filiale.com"
                disabled={Boolean(filiale.adminLoginLocked)}
              />
              {filiale.adminLoginLocked ? (
                <small className="rh-group-form__field-hint">
                  Ce compte est déjà en service : son e-mail de connexion ne peut plus être modifié.
                </small>
              ) : null}
              <small className="rh-group-form__field-hint">
                Si modifié, un e-mail sera envoyé à la nouvelle adresse pour
                confirmer et définir un nouveau mot de passe (l&apos;ancien
                login reste actif jusque-là).
                {filiale.withQuitus
                  ? " Après confirmation, Quitus reçoit la nouvelle adresse et renvoie ses accès."
                  : ""}
              </small>
            </label>
          ) : null}
          <label className="rh-group-form__field">
            <span>
              <Globe size={14} aria-hidden /> Site web
            </span>
            <input
              type="text"
              value={form.website}
              onChange={(e) => setField("website", e.target.value)}
              placeholder="https://entreprise.com"
            />
          </label>
          <label className="rh-group-form__field">
            <span>
              <Users size={14} aria-hidden /> Effectif
            </span>
            <input
              type="text"
              value={formatEffectif(form.employeeCount) || "Non renseigné"}
              readOnly
              disabled
              title="Lié au contrat : modifiable par l'équipe GIE sur demande"
            />
          </label>
          <label className="rh-group-form__field">
            <span>
              <FileCheck size={14} aria-hidden /> NIF / IFU
            </span>
            <input
              type="text"
              value={form.taxId}
              onChange={(e) => setField("taxId", e.target.value)}
              placeholder="Identifiant fiscal"
            />
          </label>
          <label className="rh-group-form__field">
            <span>
              <Briefcase size={14} aria-hidden /> Fonction du contact
            </span>
            <select
              value={form.contactRole}
              onChange={(e) => setField("contactRole", e.target.value)}
            >
              <option value="">— Sélectionner —</option>
              {form.contactRole &&
              !CONTACT_ROLE_OPTIONS.includes(form.contactRole) ? (
                <option value={form.contactRole}>{form.contactRole}</option>
              ) : null}
              {CONTACT_ROLE_OPTIONS.map((role) => (
                <option key={role} value={role}>
                  {role}
                </option>
              ))}
            </select>
          </label>
          <label className="rh-group-form__field" style={{ gridColumn: "1 / -1" }}>
            <span>Besoin / informations complémentaires</span>
            <input
              type="text"
              value={form.message}
              onChange={(e) => setField("message", e.target.value)}
              placeholder="Précisions sur l'activité ou le besoin…"
            />
          </label>
        </div>

        <div style={{ marginTop: 16 }}>
          <CompanyKycDocumentsField
            dense
            value={form.documentsMap || {}}
            onChange={(documentsMap) => setField("documentsMap", documentsMap)}
          />
        </div>

        <dl className="rh-group-detail-meta-row">
          <div>
            <dt>Identifiant</dt>
            <dd>{filiale.slug || "—"}</dd>
          </div>
          <div>
            <dt>Statut</dt>
            <dd>
              <StatusPill
                status={statusLabel}
                tone={isActive ? "active" : "inactive"}
                onClick={
                  canToggleStatus ? () => setStatusModalOpen(true) : undefined
                }
                disabled={statusUpdating}
                title={
                  canToggleStatus
                    ? isActive
                      ? "Cliquer pour suspendre cette entité"
                      : "Cliquer pour réactiver cette entité"
                    : undefined
                }
              />
            </dd>
          </div>
          <div>
            <dt>Comptes</dt>
            <dd>{filiale.usersCount ?? 0}</dd>
          </div>
        </dl>
      </form>
    </div>
  );
}
