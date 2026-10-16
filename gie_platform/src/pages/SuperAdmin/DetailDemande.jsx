import React, { useCallback, useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import {
  ADMIN_BASE,
  ALL_MODULE_KEYS,
  MODULE_LABELS,
} from "../../constants/routes";
import {
  COMPANY_TYPE_LABELS,
} from "../../constants/companyTypes";
import ListPageHeader from "../../components/ui/ListPageHeader";
import BreadcrumbTrail from "../../components/ui/BreadcrumbTrail";
import StatusPill from "../../components/ui/StatusPill";
import EmployeAccountCreatedModal from "../../components/features/ressources-humaines/EmployeAccountCreatedModal";
import authService from "../../services/authService";
import { isStrictSuperAdmin } from "../../utils/authRedirect";
import RejectApplicationModal from "../../components/features/super-admin/RejectApplicationModal";
import { REJECTION_REASON_LABELS } from "../../constants/applicationReasons";
import {
  approveApplication,
  getApplicationById,
  rejectApplication,
} from "../../services/applicationsService";

const STATUS_LABEL = {
  pending: "En examen",
  approved: "Approuvée",
  rejected: "Refusée",
};

const STATUS_TONE = {
  pending: "busy",
  approved: "active",
  rejected: "inactive",
};

function formatDate(value) {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleString("fr-FR");
}

function mailNoticeFor(result, email) {
  if (result?.emailSent) {
    return { tone: "success", text: `E-mail envoyé au candidat (${email}).` };
  }
  if (result?.emailError) {
    return {
      tone: "warning",
      text: `L'e-mail n'a pas pu être envoyé (${result.emailError}). Prévenez le candidat manuellement.`,
    };
  }
  return {
    tone: "warning",
    text: "Mode développement : SMTP non configuré, l'e-mail au candidat n'a pas été envoyé.",
  };
}

function Field({ label, value }) {
  return (
    <div className="admin-dossier-field">
      <span>{label}</span>
      <strong>{value || "—"}</strong>
    </div>
  );
}

export default function DetailDemande() {
  const { applicationId } = useParams();
  const navigate = useNavigate();
  const canDecide = isStrictSuperAdmin(authService.getUser());
  const [application, setApplication] = useState(null);
  const [loading, setLoading] = useState(true);
  const [modules, setModules] = useState(["rh"]);
  const [note, setNote] = useState("");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [working, setWorking] = useState(false);
  const [createdAccount, setCreatedAccount] = useState(null);
  const [rejectOpen, setRejectOpen] = useState(false);
  const [rejectError, setRejectError] = useState("");
  const [mailNotice, setMailNotice] = useState(null);

  const reload = useCallback(() => {
    setLoading(true);
    getApplicationById(applicationId)
      .then((data) => {
        setApplication(data);
        setModules(
          data?.requestedModules?.length ? data.requestedModules : ["rh"],
        );
        setNote(data?.reviewNote || "");
      })
      .catch(() => setApplication(null))
      .finally(() => setLoading(false));
  }, [applicationId]);

  useEffect(() => {
    reload();
  }, [reload]);

  const toggleModule = (key) => {
    setModules((prev) =>
      prev.includes(key) ? prev.filter((item) => item !== key) : [...prev, key],
    );
  };

  const handleReject = async (decision) => {
    setRejectError("");
    setWorking(true);
    try {
      const updated = await rejectApplication(applicationId, decision);
      setApplication(updated);
      setRejectOpen(false);
      setMailNotice(mailNoticeFor(updated, application.contactEmail));
    } catch (err) {
      setRejectError(err.message || "Refus impossible");
    } finally {
      setWorking(false);
    }
  };

  const handleApprove = async () => {
    setError("");
    setWorking(true);
    try {
      const result = await approveApplication(applicationId, {
        modules,
        note,
        message: message.trim(),
      });
      setApplication(result.application);
      if (result.adminAccount) {
        setMailNotice(mailNoticeFor(result.adminAccount, application.contactEmail));
        setCreatedAccount({
          ...result.adminAccount,
          companyId: result.company?.id,
        });
      }
    } catch (err) {
      setError(err.message || "Approbation impossible");
    } finally {
      setWorking(false);
    }
  };

  if (loading) return <p className="admin-loading">Chargement…</p>;
  if (!application) {
    return <p className="admin-empty-state">Dossier introuvable.</p>;
  }

  const pending = application.status === "pending";

  return (
    <div className="admin-page admin-detail-demande">
      <EmployeAccountCreatedModal
        open={Boolean(createdAccount)}
        account={createdAccount}
        employeName={createdAccount?.fullName}
        title="Entreprise et compte créés"
        introPrefix="Le compte administrateur de"
        onClose={() => {
          const companyId = createdAccount?.companyId;
          setCreatedAccount(null);
          if (companyId) {
            navigate(`${ADMIN_BASE}/entreprises/${companyId}`);
          }
        }}
      />

      <RejectApplicationModal
        open={rejectOpen}
        companyName={application.companyName}
        contactEmail={application.contactEmail}
        initialNote={note}
        working={working}
        error={rejectError}
        onCancel={() => setRejectOpen(false)}
        onConfirm={handleReject}
      />

      <ListPageHeader
        className="admin-page-header"
        breadcrumb={
          <BreadcrumbTrail
            items={[
              { label: "Administration GIE", to: ADMIN_BASE },
              { label: "Demandes", to: `${ADMIN_BASE}/demandes` },
              { label: application.companyName, current: true },
            ]}
          />
        }
        title={application.companyName}
        actions={
          <StatusPill
            status={STATUS_LABEL[application.status]}
            tone={STATUS_TONE[application.status]}
          />
        }
      />

      <section className="admin-form-card admin-dossier-grid">
        <h2>Entreprise</h2>
        <Field label="Type" value={COMPANY_TYPE_LABELS[application.companyType]} />
        <Field label="Pays" value={application.country} />
        <Field label="Ville" value={application.city} />
        <Field label="Adresse" value={application.address} />
        <Field label="Téléphone" value={application.companyPhone} />
        <Field label="Site web" value={application.website} />
        <Field label="Effectif" value={application.employeeCount} />
        <Field label="NIF / IFU" value={application.taxId} />
      </section>

      <section className="admin-form-card admin-dossier-grid">
        <h2>Contact</h2>
        <Field label="Nom" value={application.contactName} />
        <Field label="Fonction" value={application.contactRole} />
        <Field label="Email" value={application.contactEmail} />
        <Field label="Téléphone" value={application.contactPhone} />
        <div className="admin-dossier-field admin-dossier-field--full">
          <span>Message</span>
          <strong>{application.message || "—"}</strong>
        </div>
      </section>

      <section className="admin-form-card">
        <h2>Modules demandés</h2>
        {pending && canDecide ? (
          <div className="admin-modules-grid">
            {ALL_MODULE_KEYS.map((key) => (
              <label key={key} className="admin-module-tile">
                <input
                  type="checkbox"
                  checked={modules.includes(key)}
                  onChange={() => toggleModule(key)}
                />
                <span className="admin-module-tile__label">
                  {MODULE_LABELS[key]}
                </span>
              </label>
            ))}
          </div>
        ) : (
          <p>
            {(application.requestedModules || [])
              .map((key) => MODULE_LABELS[key] || key)
              .join(", ") || "—"}
          </p>
        )}
      </section>

      {mailNotice ? (
        <p className={`admin-mail-notice is-${mailNotice.tone}`}>{mailNotice.text}</p>
      ) : null}

      {application.status !== "pending" ? (
        <section className="admin-form-card admin-decision">
          <h2>Décision</h2>
          <p className="admin-decision__meta">
            {application.reviewedBy ? `Par ${application.reviewedBy}` : "Décision enregistrée"}
            {application.reviewedAt ? ` · ${formatDate(application.reviewedAt)}` : ""}
          </p>
          {application.rejectionReasons?.length ? (
            <div className="admin-decision__block">
              <span>Motifs du refus</span>
              <ul className="admin-decision__reasons">
                {application.rejectionReasons.map((key) => (
                  <li key={key}>{REJECTION_REASON_LABELS[key] || key}</li>
                ))}
              </ul>
            </div>
          ) : null}
          {application.candidateMessage ? (
            <div className="admin-decision__block">
              <span>Message envoyé au candidat</span>
              <p className="admin-decision__message">{application.candidateMessage}</p>
            </div>
          ) : null}
          {application.reviewNote ? (
            <div className="admin-decision__block">
              <span>Note interne</span>
              <p>{application.reviewNote}</p>
            </div>
          ) : null}
          {application.companyId ? (
            <Link
              className="btn-outline"
              to={`${ADMIN_BASE}/entreprises/${application.companyId}`}
            >
              Voir l'entreprise créée
            </Link>
          ) : null}
        </section>
      ) : canDecide ? (
        <section className="admin-form-card">
          <h2>Examen</h2>
          <p className="admin-page__note">
            Le candidat ({application.contactEmail}) reçoit un e-mail dans les deux cas : ses
            identifiants s&apos;il est approuvé, les motifs du refus sinon.
          </p>
          <div className="admin-form-grid admin-form-grid--duo">
            <label className="admin-field">
              <span>Message au candidat en cas d&apos;approbation (facultatif)</span>
              <textarea
                className="crm-input"
                rows="3"
                maxLength={1500}
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                placeholder="Mot de bienvenue, prochaines étapes…"
              />
            </label>
            <label className="admin-field">
              <span>Note interne (facultatif, non envoyée)</span>
              <textarea
                className="crm-input"
                rows="3"
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder="Commentaire d'analyse, conditions…"
              />
            </label>
          </div>
          {error ? <p className="admin-error">{error}</p> : null}
          <div className="admin-form-actions">
            <button
              type="button"
              className="btn-outline"
              disabled={working}
              onClick={() => {
                setRejectError("");
                setRejectOpen(true);
              }}
            >
              Refuser
            </button>
            <button
              type="button"
              className="btn-primary"
              disabled={working}
              onClick={handleApprove}
            >
              {working ? "Traitement…" : "Approuver et créer l'entreprise"}
            </button>
          </div>
        </section>
      ) : (
        <p className="admin-page__note">
          Seul un super-admin ou le support peut valider ou refuser un dossier.
        </p>
      )}
    </div>
  );
}
