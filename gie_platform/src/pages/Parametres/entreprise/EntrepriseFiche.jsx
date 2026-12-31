import React, { useCallback, useEffect, useState } from "react";
import { Link, useLocation, useNavigate, useParams } from "react-router-dom";
import BreadcrumbTrail from "../../../components/ui/BreadcrumbTrail";
import ConfirmDangerModal from "../../../components/ui/ConfirmDangerModal";
import LoadingState from "../../../components/ui/LoadingState";
import StatusPill from "../../../components/ui/StatusPill";
import SuccessFeedbackModal from "../../../components/ui/SuccessFeedbackModal";
import {
  canManageOtherGroupEntities,
  COMPANY_TYPE_LABELS,
} from "../../../constants/companyTypes";
import { formatEffectif } from "../../../constants/companyEffectifs";
import {
  ALL_MODULE_KEYS,
  MODULE_LABELS,
  QUITUS_DEPENDENT_MODULES,
} from "../../../constants/routes";
import authService from "../../../services/authService";
import {
  getSubsidiaryDetail,
  requestSubsidiaryQuitus,
  resendSubsidiaryCredentials,
  updateSubsidiaryStatus,
} from "../../../services/groupService";
import { quitusEntityState } from "../../RessourcesHumaines/groupSubsidiariesTableColumns";
import {
  clearSubsidiaryContext,
  getSubsidiaryContext,
} from "../../../services/subsidiaryContext";
import { countryDisplayLabel } from "../../../utils/countryFlag";
import { getEmployes } from "../../../services/employesService";
import { getConges } from "../../../services/congesService";
import "../../../styles/parametres-entreprise.css";

function affichage(valeur) {
  const texte = typeof valeur === "string" ? valeur.trim() : valeur;
  if (texte == null || texte === "") return null;
  return String(texte);
}

function Champ({ label, value }) {
  const texte = affichage(value);
  return (
    <div className="pe-fiche-field">
      <dt>{label}</dt>
      <dd className={texte ? undefined : "is-empty"}>{texte || "—"}</dd>
    </div>
  );
}

function modulesActifs(company) {
  const raw = company?.modules;
  if (!Array.isArray(raw)) return [];
  return raw
    .filter((m) => (typeof m === "string" ? true : Boolean(m?.enabled)))
    .map((m) =>
      typeof m === "string" ? m : m?.moduleKey || m?.key || m?.module_key,
    )
    .filter((key) => key && ALL_MODULE_KEYS.includes(key));
}

const QUITUS_DEMANDE_MESSAGES = {
  envoyee: "Demande Quitus envoyée. La société sera reliée dès validation automatique côté Quitus.",
  creee: "Demande enregistrée par Quitus. La société sera reliée dès sa validation automatique.",
  deja_connue: "Quitus connaît déjà cette entité — liaison en cours.",
  deja_relie: "Cette entité est déjà reliée à Quitus.",
  file_attente: "Quitus est injoignable : la demande est en file d'attente et sera renvoyée automatiquement.",
  parent_non_relie: "L'entité parente n'est pas encore reliée à Quitus. La demande partira automatiquement dès sa liaison.",
  sans_quitus: "Cette entité n'a pas l'offre Quitus.",
  supprimee_cote_quitus: "La société Quitus de cette entité a été supprimée côté Quitus.",
};

export default function EntrepriseFiche() {
  const { companyId } = useParams();
  const navigate = useNavigate();
  const location = useLocation();
  const [company, setCompany] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [employesCount, setEmployesCount] = useState(0);
  const [congesCount, setCongesCount] = useState(0);
  const [congesPending, setCongesPending] = useState(0);
  const [statusModalOpen, setStatusModalOpen] = useState(false);
  const [statusUpdating, setStatusUpdating] = useState(false);
  const [successOpen, setSuccessOpen] = useState(false);
  const [successMessage, setSuccessMessage] = useState("");
  const [quitusSending, setQuitusSending] = useState(false);
  const [quitusMessage, setQuitusMessage] = useState("");
  const [reactivationOpen, setReactivationOpen] = useState(false);
  const [accesSending, setAccesSending] = useState(false);

  useEffect(() => {
    const msg = location.state?.successMessage;
    if (msg) {
      setSuccessMessage(msg);
      setSuccessOpen(true);
      navigate(location.pathname, { replace: true, state: null });
    }
  }, [location.pathname, location.state, navigate]);

  const load = useCallback(() => {
    if (!companyId) return;
    setLoading(true);
    setError("");
    Promise.all([
      getSubsidiaryDetail(companyId),
      getEmployes({ companyId }).catch(() => []),
      getConges({ companyId }).catch(() => []),
    ])
      .then(([found, emps, cgs]) => {
        setCompany(found);
        const employes = Array.isArray(emps) ? emps : [];
        const conges = Array.isArray(cgs) ? cgs : [];
        setEmployesCount(
          employes.length || Number(found?.employesCount) || 0,
        );
        setCongesCount(conges.length);
        setCongesPending(
          conges.filter((c) => c.statut === "En attente").length,
        );
      })
      .catch((err) => {
        setCompany(null);
        setError(err.message || "Impossible de charger la fiche entreprise.");
      })
      .finally(() => setLoading(false));
  }, [companyId]);

  useEffect(() => {
    load();
  }, [load]);

  const user = authService.getUser();
  const isOwnCompany =
    Boolean(company?.id) &&
    String(company.id) === String(user?.companyId ?? "");
  const canManageOthers = canManageOtherGroupEntities(user);
  const canToggleStatus = !isOwnCompany && canManageOthers;
  const canEditEntity = isOwnCompany || canManageOthers;
  const isActive = company?.status !== "suspended";

  const applyStatusChange = async () => {
    if (!company || statusUpdating) return;
    const nextStatus = isActive ? "suspended" : "active";
    setStatusUpdating(true);
    try {
      const updated = await updateSubsidiaryStatus(company.id, nextStatus);
      const ctx = getSubsidiaryContext();
      if (
        String(ctx?.companyId ?? "") === String(company.id) &&
        nextStatus === "suspended"
      ) {
        clearSubsidiaryContext();
      }
      setCompany((current) => ({ ...current, ...updated, status: nextStatus }));
      setStatusModalOpen(false);
      setSuccessMessage(
        nextStatus === "suspended"
          ? `${company.name} a été suspendue.`
          : `${company.name} a été réactivée.`,
      );
      setSuccessOpen(true);
      load();
    } catch (err) {
      window.alert(err.message || "Impossible de modifier le statut");
    } finally {
      setStatusUpdating(false);
    }
  };

  const renvoyerAcces = async () => {
    if (!company || accesSending) return;
    setAccesSending(true);
    try {
      const result = await resendSubsidiaryCredentials(company.id);
      if (!result.emailSent) {
        throw new Error("L'e-mail d'accès n'a pas pu partir. Réessayez plus tard.");
      }
      setSuccessMessage(`Les accès ont été envoyés par e-mail à ${result.email}.`);
      setSuccessOpen(true);
    } catch (err) {
      window.alert(err.message || "Impossible de renvoyer les accès.");
    } finally {
      setAccesSending(false);
    }
  };

  const relancerQuitus = async ({ reactiver = false } = {}) => {
    if (!company || quitusSending) return;
    setQuitusSending(true);
    setQuitusMessage("");
    try {
      const result = await requestSubsidiaryQuitus(company.id, { reactiver });
      setReactivationOpen(false);
      setQuitusMessage(
        (reactiver ? "Offre Quitus réactivée. " : "") +
          (QUITUS_DEMANDE_MESSAGES[result?.etat] ||
            result?.message ||
            "Demande Quitus traitée."),
      );
      load();
    } catch (err) {
      setQuitusMessage(err.message || "Impossible d'envoyer la demande Quitus.");
    } finally {
      setQuitusSending(false);
    }
  };

  if (loading) {
    return (
      <div className="pe-page">
        <LoadingState variant="entreprise" label="Chargement de la fiche…" />
      </div>
    );
  }

  if (error || !company) {
    return (
      <div className="pe-page">
        <BreadcrumbTrail
          items={[
            { label: "Paramètres", to: "/admin/parametres/entreprise" },
            { label: "Entreprise", to: "/admin/parametres/entreprise" },
            { label: "Détail", current: true },
          ]}
        />
        <p className="m-0 text-sm font-semibold text-red-600">
          {error || "Entreprise introuvable"}
        </p>
        <div className="mt-3 flex flex-wrap gap-2">
          <button type="button" className="pe-btn pe-btn--edit" onClick={load}>
            Réessayer
          </button>
          <button
            type="button"
            className="pe-btn pe-btn--edit"
            onClick={() => navigate("/admin/parametres/entreprise")}
          >
            Retour
          </button>
        </div>
      </div>
    );
  }

  const typeKey = company.companyType || company.company_type || "";
  const typeLabel = COMPANY_TYPE_LABELS[typeKey] || typeKey || "—";
  const actifs = modulesActifs(company);
  const showQuitusCard =
    !isOwnCompany && (typeKey === "mother" || typeKey === "subsidiary");
  const quitusState = quitusEntityState(company);
  const quitusEnFile = company.quitusDemandeEnFile;
  const statusModalMessage = isActive
    ? `Suspendre ${company.name} ? Les utilisateurs de cette entité ne pourront plus se connecter et ses données RH ne seront plus accessibles via le contexte filiale.`
    : `Réactiver ${company.name} ? L'accès sera rétabli pour les utilisateurs de l'entité.`;

  return (
    <div className="pe-page">
      <ConfirmDangerModal
        open={statusModalOpen}
        onCancel={() => {
          if (statusUpdating) return;
          setStatusModalOpen(false);
        }}
        onConfirm={applyStatusChange}
        ariaLabel={isActive ? "Suspendre l'entité" : "Réactiver l'entité"}
        subjectType="filiale"
        confirmLabel={isActive ? "Suspendre" : "Réactiver"}
        message={statusModalMessage}
      />
      <ConfirmDangerModal
        open={reactivationOpen}
        onCancel={() => {
          if (quitusSending) return;
          setReactivationOpen(false);
        }}
        onConfirm={() => relancerQuitus({ reactiver: true })}
        ariaLabel="Réactiver Quitus"
        title={`Réactiver Quitus pour ${company.name} ?`}
        confirmDanger={false}
        confirmLabel={quitusSending ? "Envoi…" : "Réactiver"}
        message="L'offre Quitus et le module Finances seront rétablis, et une nouvelle demande de création de société sera envoyée à Quitus."
      />
      <SuccessFeedbackModal
        open={successOpen}
        onClose={() => setSuccessOpen(false)}
        ariaLabel="Opération réussie"
        title={successMessage || "Opération réussie"}
      />

      <BreadcrumbTrail
        items={[
          { label: "Paramètres", to: "/admin/parametres/entreprise" },
          { label: "Entreprise", to: "/admin/parametres/entreprise" },
          { label: company.name || "Fiche", current: true },
        ]}
      />

      <article className="pe-info-sheet">
        <header className="pe-identity">
          <div className="pe-identity__logo-empty" role="img" aria-hidden>
            <span className="pe-identity__logo-initiales">
              {String(company.name || "?")
                .trim()
                .split(/\s+/)
                .slice(0, 2)
                .map((p) => p[0]?.toUpperCase() || "")
                .join("") || "?"}
            </span>
          </div>
          <div className="pe-identity__texte">
            <p className="pe-identity__eyebrow">Fiche entreprise</p>
            <h2 className="pe-identity__nom">{company.name || "Sans nom"}</h2>
            <p className="pe-identity__meta">
              {[typeLabel, affichage(countryDisplayLabel(company.country))]
                .filter(Boolean)
                .join(" · ") || "Groupe GIE"}
            </p>
          </div>
          <div className="pe-identity__actions">
            <StatusPill
              status={isActive ? "Active" : "Suspendue"}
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
              ariaLabel={
                canToggleStatus
                  ? isActive
                    ? `Statut actif — cliquer pour suspendre ${company.name}`
                    : `Statut suspendu — cliquer pour réactiver ${company.name}`
                  : undefined
              }
            />
            {canToggleStatus && company.adminAccount?.mustChangePassword ? (
              <button
                type="button"
                className="pe-btn pe-btn--edit"
                onClick={renvoyerAcces}
                disabled={accesSending}
                title="L'administrateur n'a pas encore défini son mot de passe"
              >
                {accesSending ? "Envoi…" : "Renvoyer les accès"}
              </button>
            ) : null}
            {canEditEntity ? (
              <Link
                to={`/admin/parametres/entreprise/${companyId}/modify`}
                className="pe-btn pe-btn--edit no-underline"
              >
                Modifier
              </Link>
            ) : null}
            <button
              type="button"
              className="pe-btn pe-btn--edit"
              onClick={() => navigate("/admin/parametres/entreprise")}
            >
              Retour
            </button>
          </div>
        </header>

        <dl className="pe-fiche-grid">
          <Champ label="Nom" value={company.name} />
          <Champ label="Type" value={typeLabel} />
          <Champ label="Pays" value={countryDisplayLabel(company.country)} />
          <Champ label="Ville" value={company.city} />
          <Champ label="Adresse" value={company.address} />
          <Champ label="Téléphone" value={company.companyPhone || company.phone} />
          <Champ label="E-mail entreprise" value={company.email} />
          {!isOwnCompany ? (
            <Champ label="Login administrateur" value={company.adminEmail} />
          ) : null}
          <Champ label="Site web" value={company.website} />
          <Champ label="Effectif" value={formatEffectif(company.employeeCount)} />
          <Champ label="NIF / IFU" value={company.taxId} />
          <Champ label="Fonction du contact" value={company.contactRole} />
          <Champ label="Besoin" value={company.message} />
          <Champ
            label="Documents KYC"
            value={
              Array.isArray(company.documents) && company.documents.length
                ? company.documents.map((d) => d.label || d.fileName).join(", ")
                : ""
            }
          />
        </dl>
      </article>

      <div className="pe-fiche-cards">
        <section className="pe-fiche-card" aria-labelledby="pe-modules-title">
          <h3 id="pe-modules-title" className="pe-fiche-card__title">
            Modules actifs
          </h3>
          <p className="pe-fiche-card__hint">
            {canEditEntity
              ? "Lecture seule — modification via Modifier."
              : "Consultation seule."}
          </p>
          {actifs.length === 0 ? (
            <p className="pe-fiche-card__empty">Aucun module actif</p>
          ) : (
            <ul className="pe-fiche-modules">
              {actifs.map((key) => (
                <li key={key} className="pe-fiche-modules__item">
                  <span>{MODULE_LABELS[key] || key}</span>
                  {QUITUS_DEPENDENT_MODULES.includes(key) ? (
                    <span className="pe-fiche-modules__badge">Quitus</span>
                  ) : null}
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="pe-fiche-card" aria-labelledby="pe-rh-title">
          <h3 id="pe-rh-title" className="pe-fiche-card__title">
            Effectifs RH
          </h3>
          <p className="pe-fiche-card__hint">Synthèse employés et congés.</p>
          <dl className="pe-fiche-stats">
            <div>
              <dt>Employés</dt>
              <dd>{employesCount}</dd>
            </div>
            <div>
              <dt>Congés</dt>
              <dd>{congesCount}</dd>
            </div>
            <div>
              <dt>Congés en attente</dt>
              <dd>{congesPending}</dd>
            </div>
            <div>
              <dt>Comptes</dt>
              <dd>{company.usersCount ?? 0}</dd>
            </div>
          </dl>
        </section>

        {showQuitusCard ? (
          <section className="pe-fiche-card" aria-labelledby="pe-quitus-title">
            <h3 id="pe-quitus-title" className="pe-fiche-card__title">
              Connexion Quitus
            </h3>
            <p className="pe-fiche-card__hint">
              Société créée automatiquement dans Quitus sous l'entité parente.
            </p>
            {quitusState.tone ? (
              <>
                <dl className="pe-fiche-stats">
                  <div>
                    <dt>État</dt>
                    <dd>
                      <StatusPill status={quitusState.label} tone={quitusState.tone} />
                    </dd>
                  </div>
                  <div>
                    <dt>Société Quitus</dt>
                    <dd>{company.quitusSocieteId || "—"}</dd>
                  </div>
                  {quitusEnFile ? (
                    <div>
                      <dt>Tentatives en file</dt>
                      <dd title={quitusEnFile.lastError || undefined}>
                        {quitusEnFile.attempts}
                      </dd>
                    </div>
                  ) : null}
                </dl>
                {quitusState.archived ? (
                  <p className="pe-fiche-card__hint mt-2">
                    La société Quitus a été supprimée dans Quitus : l'offre Quitus et le
                    module Finances ont été retirés. L'entité reste active dans GIE.
                  </p>
                ) : null}
                {!company.quitusSocieteId && canToggleStatus ? (
                  <button
                    type="button"
                    className="pe-btn pe-btn--edit mt-3"
                    onClick={() =>
                      quitusState.archived
                        ? setReactivationOpen(true)
                        : relancerQuitus()
                    }
                    disabled={quitusSending}
                  >
                    {quitusSending
                      ? "Envoi…"
                      : quitusState.archived
                        ? "Réactiver Quitus"
                        : "Relancer la demande Quitus"}
                  </button>
                ) : null}
                {quitusMessage ? (
                  <p className="pe-fiche-card__hint mt-2">{quitusMessage}</p>
                ) : null}
              </>
            ) : (
              <p className="pe-fiche-card__empty">Offre sans Quitus</p>
            )}
          </section>
        ) : null}
      </div>
    </div>
  );
}
