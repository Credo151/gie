import React, { useCallback, useEffect, useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { RH_BASE } from "../../constants/routes";
import authService from "../../services/authService";
import { canShowGroupView } from "../../constants/companyTypes";
import PlusIcon from "../../components/icons/PlusIcon";
import BreadcrumbTrail from "../../components/ui/BreadcrumbTrail";
import ListPageHeader from "../../components/ui/ListPageHeader";
import ZebraDataTable from "../../components/ui/ZebraDataTable";
import ConfirmDangerModal from "../../components/ui/ConfirmDangerModal";
import SuccessFeedbackModal from "../../components/ui/SuccessFeedbackModal";
import RhStatCard from "../../components/features/ressources-humaines/RhStatCard";
import {
  IconRhEmployees,
  IconRhGroup,
  IconRhLeave,
  IconRhPayroll,
} from "../../components/features/ressources-humaines/RhDashboardIcons";
import {
  getGroupOverview,
  updateSubsidiaryStatus,
} from "../../services/groupService";
import { formatMontantFcfa } from "../../services/paieService";
import {
  clearSubsidiaryContext,
  getSubsidiaryContext,
  setSubsidiaryContext,
} from "../../services/subsidiaryContext";
import { buildGroupSubsidiariesTableColumns } from "./groupSubsidiariesTableColumns";
import "../../styles/ressources-humaines.css";
import "../../styles/rh-group.css";

function SubsidiaryDetailPanel({ subsidiary, onClose, onStatusAction }) {
  if (!subsidiary) return null;

  const isActive = subsidiary.status === "active";

  return (
    <div className="rh-group-detail-overlay" role="presentation" onClick={onClose}>
      <div
        className="rh-group-detail-panel"
        role="dialog"
        aria-labelledby="rh-group-detail-title"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="rh-group-detail-panel__head">
          <h2 id="rh-group-detail-title">{subsidiary.name}</h2>
          <button type="button" className="btn-outline" onClick={onClose}>
            Fermer
          </button>
        </div>
        <dl className="rh-group-detail-dl">
          <div>
            <dt>Identifiant</dt>
            <dd>{subsidiary.slug}</dd>
          </div>
          <div>
            <dt>Pays</dt>
            <dd>{subsidiary.country || "—"}</dd>
          </div>
          <div>
            <dt>Employés</dt>
            <dd>{subsidiary.employesCount ?? 0}</dd>
          </div>
          <div>
            <dt>Statut</dt>
            <dd>{isActive ? "Active" : "Suspendue"}</dd>
          </div>
        </dl>
        <div className="rh-group-detail-panel__actions">
          <button
            type="button"
            className={isActive ? "btn-outline btn-outline--danger" : "btn-primary"}
            onClick={() => onStatusAction?.(subsidiary)}
          >
            {isActive ? "Suspendre la filiale" : "Réactiver la filiale"}
          </button>
        </div>
      </div>
    </div>
  );
}

export default function VueGroupeRh() {
  const navigate = useNavigate();
  const [overview, setOverview] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [menuOpenId, setMenuOpenId] = useState(null);
  const [detailTarget, setDetailTarget] = useState(null);
  const [statusModalOpen, setStatusModalOpen] = useState(false);
  const [statusTarget, setStatusTarget] = useState(null);
  const [statusUpdating, setStatusUpdating] = useState(false);
  const [successOpen, setSuccessOpen] = useState(false);
  const [successMessage, setSuccessMessage] = useState("");

  const reload = useCallback(() => {
    setLoading(true);
    setError("");
    getGroupOverview()
      .then((data) => {
        const user = authService.getUser();
        if (!canShowGroupView(user)) {
          navigate(`${RH_BASE}/tableau-de-bord`, { replace: true });
          return;
        }
        setOverview(data);
      })
      .catch((err) => {
        setOverview(null);
        setError(err.message || "Impossible de charger la vue groupe");
      })
      .finally(() => setLoading(false));
  }, [navigate]);

  useEffect(() => {
    reload();
  }, [reload]);

  const openStatusModal = useCallback((row) => {
    setStatusTarget(row);
    setStatusModalOpen(true);
    setMenuOpenId(null);
  }, []);

  const applyStatusChange = useCallback(async () => {
    if (!statusTarget || statusUpdating) return;
    const nextStatus =
      statusTarget.status === "active" ? "suspended" : "active";
    setStatusUpdating(true);
    try {
      await updateSubsidiaryStatus(statusTarget.id, nextStatus);
      const ctx = getSubsidiaryContext();
      if (ctx?.companyId === statusTarget.id && nextStatus === "suspended") {
        clearSubsidiaryContext();
      }
      setStatusModalOpen(false);
      setDetailTarget(null);
      setStatusTarget(null);
      setSuccessMessage(
        nextStatus === "suspended"
          ? `${statusTarget.name} a été suspendue.`
          : `${statusTarget.name} a été réactivée.`,
      );
      setSuccessOpen(true);
      reload();
    } catch (err) {
      window.alert(err.message || "Impossible de modifier le statut");
    } finally {
      setStatusUpdating(false);
    }
  }, [statusTarget, statusUpdating, reload]);

  const handleAction = useCallback(
    (key, row) => {
      if (key === "detail") {
        setDetailTarget(row);
        return;
      }
      if (key === "suspend" || key === "reactivate") {
        openStatusModal(row);
        return;
      }
      if (row.status !== "active") {
        window.alert(
          "Cette filiale est suspendue. Réactivez-la pour accéder aux données.",
        );
        return;
      }
      if (key === "employees" || key === "conges") {
        setSubsidiaryContext(row.id, row.name);
        navigate(
          key === "employees" ? `${RH_BASE}/employes` : `${RH_BASE}/conges`,
        );
      }
    },
    [navigate, openStatusModal],
  );

  const openFirstActiveSubsidiary = useCallback(
    (path) => {
      const firstActive = (overview?.subsidiaries ?? []).find(
        (s) => s.status === "active",
      );
      if (!firstActive) return;
      setSubsidiaryContext(firstActive.id, firstActive.name);
      navigate(path);
    },
    [navigate, overview?.subsidiaries],
  );

  const columns = useMemo(
    () =>
      buildGroupSubsidiariesTableColumns({
        menuOpenId,
        setMenuOpenId,
        onAction: handleAction,
      }),
    [menuOpenId, handleAction],
  );

  const statusModalMessage = !statusTarget
    ? ""
    : statusTarget.status === "active"
      ? `Suspendre ${statusTarget.name} ? Les utilisateurs de cette filiale ne pourront plus se connecter et les données RH ne seront plus accessibles via le contexte filiale.`
      : `Réactiver ${statusTarget.name} ? L'accès sera rétabli pour les utilisateurs de la filiale.`;

  if (loading) {
    return (
      <div className="rh-group-page">
        <p className="rh-group-loading">Chargement de la vue groupe…</p>
      </div>
    );
  }

  if (error && !overview) {
    return (
      <div className="rh-group-page">
        <p className="rh-group-error">{error}</p>
        <button type="button" className="btn-outline" onClick={reload}>
          Réessayer
        </button>
        <Link to={`${RH_BASE}/tableau-de-bord`} className="btn-outline">
          Retour au tableau de bord RH
        </Link>
      </div>
    );
  }

  const holding = overview?.holding ?? { name: "Siège" };
  const subsidiaries = overview?.subsidiaries ?? [];
  const summary = overview?.summary ?? null;
  const activeCount = summary?.subsidiariesActive ?? 0;
  const activeLabel = `${activeCount} filiale${activeCount > 1 ? "s" : ""} active${
    activeCount > 1 ? "s" : ""
  }`;

  return (
    <div className="rh-group-page">
      <ConfirmDangerModal
        open={statusModalOpen}
        onCancel={() => {
          if (statusUpdating) return;
          setStatusModalOpen(false);
          setStatusTarget(null);
        }}
        onConfirm={applyStatusChange}
        ariaLabel={
          statusTarget?.status === "active"
            ? "Suspendre la filiale"
            : "Réactiver la filiale"
        }
        subjectType="filiale"
        confirmLabel={
          statusTarget?.status === "active" ? "Suspendre" : "Réactiver"
        }
        message={statusModalMessage}
      />
      <SuccessFeedbackModal
        open={successOpen}
        onClose={() => setSuccessOpen(false)}
        ariaLabel="Statut mis à jour"
        title={successMessage || "Statut mis à jour"}
      />

      <SubsidiaryDetailPanel
        subsidiary={detailTarget}
        onClose={() => setDetailTarget(null)}
        onStatusAction={openStatusModal}
      />

      <ListPageHeader
        breadcrumb={
          <BreadcrumbTrail
            items={[
              {
                label: "Ressources Humaines",
                to: `${RH_BASE}/tableau-de-bord`,
              },
              { label: "Vue groupe", current: true },
            ]}
          />
        }
        title={`Vue groupe — ${holding.name}`}
        actions={
          <Link to={`${RH_BASE}/vue-groupe/new`} className="btn-primary">
            <PlusIcon />
            Nouvelle filiale
          </Link>
        }
      />

      {summary ? (
        <div className="rh-dashboard__stats rh-group-summary rh-group-summary--interactive">
          <RhStatCard
            title="Filiales"
            value={String(summary.subsidiariesTotal ?? 0)}
            subtitle={activeLabel}
            Icon={IconRhGroup}
            showArrow
            onClick={() =>
              document
                .querySelector(".rh-group-table-card")
                ?.scrollIntoView({ behavior: "smooth", block: "start" })
            }
          />
          <RhStatCard
            title="Employés (filiales)"
            value={String(summary.totalEmployes ?? 0)}
            subtitle="Toutes les filiales uniquement"
            Icon={IconRhEmployees}
            showArrow
            onClick={() => openFirstActiveSubsidiary(`${RH_BASE}/employes`)}
          />
          <RhStatCard
            title="Masse salariale"
            value={formatMontantFcfa(summary.masseSalarialeGroupe ?? 0)}
            subtitle={`Mois ${summary.paieMois}/${summary.paieAnnee} — filiales`}
            Icon={IconRhPayroll}
            showArrow
            onClick={() => openFirstActiveSubsidiary(`${RH_BASE}/paie`)}
          />
          <RhStatCard
            title="Congés en attente"
            value={String(summary.pendingConges ?? 0)}
            subtitle="Toutes les filiales"
            Icon={IconRhLeave}
            showArrow
            onClick={() => openFirstActiveSubsidiary(`${RH_BASE}/conges`)}
          />
        </div>
      ) : null}

      <div className="rh-group-table-card">
        {subsidiaries.length === 0 ? (
          <div className="rh-group-empty-state">
            <p>Aucune filiale pour le moment.</p>
            <Link to={`${RH_BASE}/vue-groupe/new`} className="btn-primary">
              Créer la première filiale
            </Link>
          </div>
        ) : (
          <ZebraDataTable
            columns={columns}
            rows={subsidiaries}
            getRowKey={(row) => row.id}
            emptyMessage="Aucune filiale"
          />
        )}
      </div>
    </div>
  );
}
