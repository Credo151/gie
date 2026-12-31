import React, { useCallback, useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { ArrowLeft } from "lucide-react";
import {
  ADMIN_BASE,
  MODULE_LABELS,
} from "../../constants/routes";
import { COMPANY_TYPE_LABELS } from "../../constants/companyTypes";
import AppToast from "../../components/ui/AppToast";
import ConfirmDangerModal from "../../components/ui/ConfirmDangerModal";
import EmployeAccountCreatedModal from "../../components/features/ressources-humaines/EmployeAccountCreatedModal";
import authService from "../../services/authService";
import { isStrictSuperAdmin } from "../../utils/authRedirect";
import RejectApplicationModal from "../../components/features/super-admin/RejectApplicationModal";
import { REJECTION_REASON_LABELS } from "../../constants/applicationReasons";
import { formatEffectif } from "../../constants/companyEffectifs";
import {
  approveApplication,
  getApplicationById,
  rejectApplication,
} from "../../services/applicationsService";
import { resendCompanyCredentials } from "../../services/companiesService";
import Badge from "./dashboard/Badge";
import { countryDisplayLabel } from "../../utils/countryFlag";

const STATUTS = {
  pending: { label: "En examen", ton: "attention" },
  approved: { label: "Approuvée", ton: "ok" },
  rejected: { label: "Refusée", ton: "danger" },
};

const CHAMP =
  "w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-[14px] font-medium text-slate-900 outline-none placeholder:text-slate-400 focus:border-[#557C91] focus:ring-2 focus:ring-[#557C91]/15";

function formatDate(value) {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleString("fr-FR", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function Ligne({ label, children }) {
  return (
    <div className="grid grid-cols-1 gap-1 border-b border-slate-100 py-3 sm:grid-cols-[130px_1fr] sm:gap-3">
      <dt className="text-[13px] font-bold text-slate-500">{label}</dt>
      <dd className="m-0 text-[15px] font-bold break-words text-slate-900">{children || "—"}</dd>
    </div>
  );
}

export default function DetailDemande() {
  const { applicationId } = useParams();
  const navigate = useNavigate();
  const canDecide = isStrictSuperAdmin(authService.getUser());
  const [application, setApplication] = useState(null);
  const [loading, setLoading] = useState(true);
  const [note, setNote] = useState("");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [working, setWorking] = useState(false);
  const [createdAccount, setCreatedAccount] = useState(null);
  const [rejectOpen, setRejectOpen] = useState(false);
  const [approveOpen, setApproveOpen] = useState(false);
  const [rejectError, setRejectError] = useState("");
  const [toast, setToast] = useState({ open: false, message: "", tone: "success" });

  const fermerToast = useCallback(() => {
    setToast((actuel) => ({ ...actuel, open: false }));
  }, []);

  const reload = useCallback(() => {
    setLoading(true);
    getApplicationById(applicationId)
      .then((data) => {
        setApplication(data);
        setNote(data?.reviewNote || "");
      })
      .catch(() => setApplication(null))
      .finally(() => setLoading(false));
  }, [applicationId]);

  useEffect(() => {
    reload();
  }, [reload]);

  const handleReject = async (decision) => {
    setRejectError("");
    setWorking(true);
    try {
      const updated = await rejectApplication(applicationId, decision);
      setApplication(updated);
      setRejectOpen(false);
      setToast({
        open: true,
        tone: updated?.emailSent ? "success" : "error",
        message: updated?.emailSent
          ? `Demande refusée. E-mail envoyé à ${application.contactEmail}.`
          : "Demande refusée. L'e-mail à l'entreprise n'a pas pu partir.",
      });
    } catch (err) {
      setRejectError(err.message || "Refus impossible");
    } finally {
      setWorking(false);
    }
  };

  const handleApprove = async () => {
    setApproveOpen(false);
    setError("");
    setWorking(true);
    try {
      const result = await approveApplication(applicationId, {
        modules: application.requestedModules,
        note,
        message: message.trim(),
        // Conserve l'offre choisie à l'inscription (GIE+Quitus si coché).
        withQuitus: Boolean(application.withQuitus),
      });
      setApplication(result.application);
      setToast({
        open: true,
        tone: "success",
        message: `« ${application.companyName} » est validée. L'entreprise est créée.`,
      });
      if (result.adminAccount) {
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

  if (loading) {
    return <p className="m-0 text-[14px] font-medium text-slate-500">Chargement…</p>;
  }
  if (!application) {
    return (
      <div className="flex flex-col items-start gap-3">
        <p className="m-0 text-[14px] font-semibold text-slate-700">Dossier introuvable.</p>
        <Link
          to={`${ADMIN_BASE}/demandes`}
          className="text-[13px] font-semibold !text-[#3f6377] no-underline hover:underline"
        >
          Retour aux demandes
        </Link>
      </div>
    );
  }

  const pending = application.status === "pending";
  const statut = STATUTS[application.status] || STATUTS.pending;
  const modulesAffiches = (application.requestedModules || [])
    .map((key) => MODULE_LABELS[key] || key)
    .join(", ");

  return (
    <div className="admin-page flex flex-col gap-4">
      <EmployeAccountCreatedModal
        open={Boolean(createdAccount)}
        account={createdAccount}
        employeName={createdAccount?.fullName}
        title="Entreprise et compte créés"
        introPrefix="Le compte administrateur de"
        onResend={() => resendCompanyCredentials(createdAccount.companyId)}
        onClose={() => {
          const companyId = createdAccount?.companyId;
          setCreatedAccount(null);
          if (companyId) navigate(`${ADMIN_BASE}/entreprises/${companyId}`);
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

      <ConfirmDangerModal
        open={approveOpen}
        onCancel={() => setApproveOpen(false)}
        onConfirm={handleApprove}
        showIcon={false}
        confirmDanger={false}
        title="Valider cette demande ?"
        message={`L'entreprise « ${application.companyName} » sera créée, avec un compte administrateur pour ${application.contactEmail}.`}
        confirmLabel="Valider"
      />

      <div className="sticky top-0 z-30 -mx-1 flex flex-wrap items-center justify-between gap-3 bg-[#f8fafc] px-1 py-2">
        <Link
          to={`${ADMIN_BASE}/demandes`}
          className="inline-flex h-10 items-center gap-1.5 !rounded-lg !border !border-slate-200 !bg-white px-3 text-[14px] font-bold !text-slate-700 no-underline hover:!bg-slate-50 hover:!text-slate-900"
        >
          <ArrowLeft size={16} aria-hidden />
          Retour
        </Link>
        {pending && canDecide ? (
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={working}
              onClick={() => {
                setRejectError("");
                setRejectOpen(true);
              }}
              className="inline-flex h-10 cursor-pointer items-center !rounded-lg !border !border-rose-200 !bg-white px-3 text-[14px] font-bold !text-rose-700 disabled:opacity-60"
            >
              Refuser
            </button>
            <button
              type="button"
              disabled={working}
              onClick={() => setApproveOpen(true)}
              className="inline-flex h-10 cursor-pointer items-center !rounded-lg !border !border-[#3f6377] !bg-[#557C91] px-3 text-[14px] font-bold !text-white hover:!text-white disabled:opacity-60"
            >
              {working ? "Traitement…" : "Valider"}
            </button>
          </div>
        ) : null}
      </div>

      <header className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 className="m-0 text-[22px] font-extrabold tracking-tight text-[#263746]">
            {application.companyName}
          </h2>
          <div className="mt-2 flex flex-wrap items-center gap-2">
            <Badge ton={statut.ton}>{statut.label}</Badge>
            <Badge ton={application.companyType === "holding" ? "groupe" : "neutre"}>
              {COMPANY_TYPE_LABELS[application.companyType] || "Autonome"}
            </Badge>
            <span className="text-[13px] font-medium text-slate-500">
              Reçue le {formatDate(application.createdAt)}
            </span>
          </div>
        </div>
      </header>

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
      <section className="rounded-2xl border border-slate-200/80 bg-white px-5 py-4">
        <h3 className="m-0 text-[15px] font-extrabold text-[#263746]">Entreprise</h3>
        <dl className="m-0 mt-1">
          <Ligne label="Nom">{application.companyName}</Ligne>
          <Ligne label="Type">{COMPANY_TYPE_LABELS[application.companyType]}</Ligne>
          <Ligne label="Pays">{countryDisplayLabel(application.country) || application.country}</Ligne>
          <Ligne label="Ville">{application.city}</Ligne>
          <Ligne label="Adresse">{application.address}</Ligne>
          <Ligne label="Téléphone">{application.companyPhone}</Ligne>
          <Ligne label="Site web">{application.website}</Ligne>
          <Ligne label="Effectif">{formatEffectif(application.employeeCount)}</Ligne>
          <Ligne label="NIF / IFU">{application.taxId}</Ligne>
          <Ligne label="Offre">
            {application.withQuitus ? "GIE + Quitus" : "GIE uniquement"}
          </Ligne>
          <Ligne label="Origine">
            {application.source === "demo"
              ? "Demande de démonstration"
              : application.source === "quitus"
                ? "Inscription Quitus (Quitus + GIE)"
                : "Inscription GIE"}
          </Ligne>
        </dl>
      </section>

      <section className="rounded-2xl border border-slate-200/80 bg-white px-5 py-4">
        <h3 className="m-0 text-[15px] font-extrabold text-[#263746]">Personne de contact</h3>
        <dl className="m-0 mt-1">
          <Ligne label="Nom complet">{application.contactName}</Ligne>
          <Ligne label="Fonction">{application.contactRole}</Ligne>
          <Ligne label="Email">{application.contactEmail}</Ligne>
          <Ligne label="Téléphone">{application.contactPhone}</Ligne>
        </dl>
      </section>
      </div>

      <section className="rounded-2xl border border-slate-200/80 bg-white px-5 py-4">
        <h3 className="m-0 text-[15px] font-extrabold text-[#263746]">Besoin exprimé</h3>
        <p className="m-0 mt-3 text-[15px] leading-relaxed font-medium text-slate-800">
          {application.message || "Aucun message."}
        </p>
      </section>

      <section className="rounded-2xl border border-slate-200/80 bg-white px-5 py-4">
        <h3 className="m-0 text-[15px] font-extrabold text-[#263746]">
          Documents KYC
        </h3>
        {application.documents &&
        Object.values(application.documents).some((d) => d?.fileName) ? (
          <ul className="m-0 mt-3 list-none space-y-2 p-0">
            {Object.values(application.documents)
              .filter((d) => d?.fileName)
              .map((doc) => (
                <li
                  key={doc.key || doc.fileName}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5"
                >
                  <div className="min-w-0">
                    <p className="m-0 text-[13px] font-bold text-[#263746]">
                      {doc.label || doc.key}
                    </p>
                    <p className="m-0 truncate text-[12px] font-medium text-slate-500">
                      {doc.fileName}
                    </p>
                  </div>
                  {doc.dataUrl ? (
                    <a
                      href={doc.dataUrl}
                      download={doc.fileName}
                      target="_blank"
                      rel="noreferrer"
                      className="shrink-0 rounded-lg bg-[#eef3f6] px-3 py-1.5 text-[12px] font-bold text-[#263746] no-underline hover:brightness-95"
                    >
                      Télécharger
                    </a>
                  ) : null}
                </li>
              ))}
          </ul>
        ) : (
          <p className="m-0 mt-3 text-[14px] font-medium text-slate-500">
            Aucun document joint à cette demande.
          </p>
        )}
      </section>

      <section className="rounded-2xl border border-slate-200/80 bg-white px-5 py-4">
        <div className="flex items-center justify-between gap-3">
          <h3 className="m-0 text-[15px] font-extrabold text-[#263746]">Modules demandés</h3>
          <span className="rounded-full bg-slate-100 px-2.5 py-1 text-[12px] font-bold text-slate-600">
            {application.withQuitus ? "GIE + Quitus" : "GIE seul"} ·{" "}
            {application.requestedModules?.length || 0} module
            {(application.requestedModules?.length || 0) > 1 ? "s" : ""}
          </span>
        </div>
        {application.requestedModules?.length ? (
          <div className="mt-3 flex flex-wrap gap-2">
            {application.requestedModules.map((key) => (
              <span
                key={key}
                className="inline-flex items-center rounded-lg bg-[#eef3f6] px-3 py-2 text-[14px] font-bold text-[#263746]"
              >
                {MODULE_LABELS[key] || key}
              </span>
            ))}
          </div>
        ) : (
          <p className="m-0 mt-3 text-[15px] font-semibold text-slate-800">{modulesAffiches || "—"}</p>
        )}
      </section>

      {pending && canDecide ? (
        <section className="rounded-2xl border border-slate-200/80 bg-white px-5 py-4">
          <h3 className="m-0 text-[15px] font-extrabold text-[#263746]">Avant la décision</h3>
          <div className="mt-3 grid grid-cols-1 gap-4 md:grid-cols-2">
            <label className="flex flex-col gap-1.5">
              <span className="text-[13px] font-bold text-slate-700">
                Message à l'entreprise si vous validez
              </span>
              <textarea
                rows={3}
                maxLength={1500}
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                placeholder="Mot de bienvenue, prochaines étapes…"
                className={CHAMP}
              />
            </label>
            <label className="flex flex-col gap-1.5">
              <span className="text-[13px] font-bold text-slate-700">Note interne, non envoyée</span>
              <textarea
                rows={3}
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder="Commentaire d'analyse…"
                className={CHAMP}
              />
            </label>
          </div>
          {error ? (
            <p className="mt-3 mb-0 rounded-lg bg-red-50 px-3 py-2 text-[14px] font-semibold text-red-800">
              {error}
            </p>
          ) : null}
        </section>
      ) : null}

      {application.status !== "pending" ? (
        <section className="rounded-2xl border border-slate-200/80 bg-white px-5 py-4">
          <h3 className="m-0 text-[15px] font-extrabold text-[#263746]">Décision</h3>
          <dl className="m-0 mt-1">
            <Ligne label="Statut">{statut.label}</Ligne>
            <Ligne label="Par">{application.reviewedBy}</Ligne>
            <Ligne label="Le">{formatDate(application.reviewedAt)}</Ligne>
            {application.rejectionReasons?.length ? (
              <Ligne label="Motifs">
                {application.rejectionReasons
                  .map((key) => REJECTION_REASON_LABELS[key] || key)
                  .join(" · ")}
              </Ligne>
            ) : null}
            {application.candidateMessage ? (
              <Ligne label="Message envoyé">{application.candidateMessage}</Ligne>
            ) : null}
            {application.reviewNote ? <Ligne label="Note interne">{application.reviewNote}</Ligne> : null}
          </dl>
          {application.companyId ? (
            <Link
              to={`${ADMIN_BASE}/entreprises/${application.companyId}`}
              className="mt-4 inline-flex h-10 items-center !rounded-lg !border !border-[#3f6377] !bg-[#557C91] px-3 text-[14px] font-bold !text-white no-underline hover:!text-white"
            >
              Voir l&apos;entreprise créée
            </Link>
          ) : null}
        </section>
      ) : null}

      {!canDecide && pending ? (
        <p className="m-0 text-[14px] font-medium text-slate-600">
          Seul un super-admin peut valider ou refuser un dossier.
        </p>
      ) : null}

      <AppToast open={toast.open} message={toast.message} tone={toast.tone} onClose={fermerToast} />
    </div>
  );
}
