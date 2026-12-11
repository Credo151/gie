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
  deleteSubsidiary,
  getGroupOverview,
  syncSubsidiariesFromHolding,
  updateSubsidiaryStatus,
} from "../../services/groupService";
import { formatMontantFcfa } from "../../services/paieService";
import {
  clearSubsidiaryContext,
  getSubsidiaryContext,
  setSubsidiaryContext,
  SCOPE_LEVEL_GROUP,
  SUBSIDIARY_CONTEXT_EVENT,
} from "../../services/subsidiaryContext";
import { countryToIso2 } from "../../utils/countryFlag";
import { buildGroupSubsidiariesTableColumns } from "./groupSubsidiariesTableColumns";
import "../../styles/ressources-humaines.css";
import "../../styles/rh-group.css";

function filialeDansPerimetre(filiale, contexte) {
  if (!contexte || !contexte.level || contexte.level === SCOPE_LEVEL_GROUP) {
    return true;
  }
  const iso =
    countryToIso2(filiale.country || filiale.name) ||
    String(filiale.country || "")
      .trim()
      .toUpperCase();

  if (contexte.level === "country") {
    if (contexte.companyId && String(filiale.id) === String(contexte.companyId)) {
      return true;
    }
    const code = String(contexte.filialeCode || "").toUpperCase();
    return Boolean(code && iso && iso === code);
  }

  if (contexte.level === "mother") {
    const codes = Array.isArray(contexte.countryCodes)
      ? contexte.countryCodes.map((c) => String(c).toUpperCase())
      : [];
    if (!codes.length) return true;
    return Boolean(iso && codes.includes(iso));
  }

  return true;
}

export default function VueGroupeRh() {
  const navigate = useNavigate();
  const [overview, setOverview] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [menuOpenId, setMenuOpenId] = useState(null);
  const [statusModalOpen, setStatusModalOpen] = useState(false);
  const [statusTarget, setStatusTarget] = useState(null);
  const [statusUpdating, setStatusUpdating] = useState(false);
  const [deleteModalOpen, setDeleteModalOpen] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleteUpdating, setDeleteUpdating] = useState(false);
  const [successOpen, setSuccessOpen] = useState(false);
  const [successMessage, setSuccessMessage] = useState("");
  const [syncing, setSyncing] = useState(false);
  const [scopeContexte, setScopeContexte] = useState(() => getSubsidiaryContext());

  useEffect(() => {
    const sync = () => setScopeContexte(getSubsidiaryContext());
    window.addEventListener(SUBSIDIARY_CONTEXT_EVENT, sync);
    return () => window.removeEventListener(SUBSIDIARY_CONTEXT_EVENT, sync);
  }, []);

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

  const openDeleteModal = useCallback((row) => {
    setDeleteTarget(row);
    setDeleteModalOpen(true);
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

  const applyDelete = useCallback(async () => {
    if (!deleteTarget || deleteUpdating) return;
    setDeleteUpdating(true);
    try {
      await deleteSubsidiary(deleteTarget.id);
      const ctx = getSubsidiaryContext();
      if (ctx?.companyId === deleteTarget.id) {
        clearSubsidiaryContext();
      }
      setDeleteModalOpen(false);
      setDeleteTarget(null);
      setSuccessMessage(`${deleteTarget.name} a été supprimée.`);
      setSuccessOpen(true);
      reload();
    } catch (err) {
      window.alert(err.message || "Impossible de supprimer la filiale");
    } finally {
      setDeleteUpdating(false);
    }
  }, [deleteTarget, deleteUpdating, reload]);

  const handleAction = useCallback(
    (key, row) => {
      if (key === "detail") {
        navigate(`${RH_BASE}/vue-groupe/${row.id}`);
        return;
      }
      if (key === "suspend" || key === "reactivate") {
        openStatusModal(row);
        return;
      }
      if (key === "delete") {
        openDeleteModal(row);
        return;
      }
      if (row.status !== "active") {
        window.alert(
          "Cette filiale est suspendue. Réactivez-la pour accéder aux données.",
        );
        return;
      }
      if (key === "employees" || key === "conges") {
        setSubsidiaryContext(row.id, row.name, {
          country: row.country || "",
          quitusSocieteId: row.quitusSocieteId || "",
        });
        navigate(
          key === "employees" ? `${RH_BASE}/employes` : `${RH_BASE}/conges`,
        );
      }
    },
    [navigate, openStatusModal, openDeleteModal],
  );

  const openFirstActiveSubsidiary = useCallback(
    (path) => {
      const firstActive = (overview?.subsidiaries ?? [])
        .filter((s) => filialeDansPerimetre(s, getSubsidiaryContext()))
        .find((s) => s.status === "active");
      if (!firstActive) return;
      setSubsidiaryContext(firstActive.id, firstActive.name, {
        country: firstActive.country || "",
        quitusSocieteId: firstActive.quitusSocieteId || "",
      });
      navigate(path);
    },
    [navigate, overview?.subsidiaries],
  );

  const handleSyncFiliales = useCallback(async () => {
    if (syncing) return;
    setSyncing(true);
    try {
      const result = await syncSubsidiariesFromHolding();
      const n = Number(result?.synced) || 0;
      setSuccessMessage(
        n > 0
          ? `Offre Quitus et modules synchronisés vers ${n} filiale${n > 1 ? "s" : ""}.`
          : "Aucune filiale à synchroniser.",
      );
      setSuccessOpen(true);
      reload();
    } catch (err) {
      window.alert(
        err.message || "Impossible de synchroniser les filiales depuis le siège.",
      );
    } finally {
      setSyncing(false);
    }
  }, [syncing, reload]);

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
  const subsidiariesAll = overview?.subsidiaries ?? [];
  const subsidiaries = subsidiariesAll.filter((s) =>
    filialeDansPerimetre(s, scopeContexte),
  );
  const niveau = scopeContexte?.level || SCOPE_LEVEL_GROUP;
  const summaryAll = overview?.summary ?? null;
  const activeCount = subsidiaries.filter((s) => s.status === "active").length;
  const summary =
    niveau === SCOPE_LEVEL_GROUP && summaryAll
      ? summaryAll
      : {
          subsidiariesTotal: subsidiaries.length,
          subsidiariesActive: activeCount,
          totalEmployes: subsidiaries.reduce(
            (n, s) => n + (Number(s.employesCount) || 0),
            0,
          ),
          masseSalarialeGroupe: summaryAll?.masseSalarialeGroupe ?? 0,
          paieMois: summaryAll?.paieMois,
          paieAnnee: summaryAll?.paieAnnee,
          pendingConges: subsidiaries.reduce(
            (n, s) => n + (Number(s.pendingConges) || 0),
            0,
          ),
        };
  const activeLabel = `${activeCount} filiale${activeCount > 1 ? "s" : ""} active${
    activeCount > 1 ? "s" : ""
  }`;
  const titrePerimetre =
    niveau === "country"
      ? scopeContexte?.companyName ||
        scopeContexte?.country ||
        "Filiale"
      : niveau === "mother"
        ? scopeContexte?.motherName || "Entreprise mère"
        : holding.name;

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
        confirmDanger={statusTarget?.status === "active"}
        message={statusModalMessage}
      />
      <ConfirmDangerModal
        open={deleteModalOpen}
        onCancel={() => {
          if (deleteUpdating) return;
          setDeleteModalOpen(false);
          setDeleteTarget(null);
        }}
        onConfirm={applyDelete}
        ariaLabel="Supprimer la filiale"
        title="Supprimer cette filiale ?"
        confirmLabel={deleteUpdating ? "Suppression…" : "Supprimer"}
        message={
          deleteTarget
            ? `Supprimer définitivement ${deleteTarget.name} ? Elle disparaîtra de la vue groupe. Cette action est irréversible.`
            : ""
        }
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
              {
                label: "Ressources Humaines",
                to: `${RH_BASE}/tableau-de-bord`,
              },
              { label: "Vue groupe", current: true },
            ]}
          />
        }
        title={`Vue groupe — ${titrePerimetre}`}
        actions={
          <div className="rh-group-detail__header-actions">
            <button
              type="button"
              className="btn-outline"
              disabled={syncing || subsidiariesAll.length === 0}
              onClick={handleSyncFiliales}
            >
              {syncing ? "Synchronisation…" : "Synchroniser les filiales"}
            </button>
            <Link to={`${RH_BASE}/vue-groupe/new`} className="btn-primary">
              <PlusIcon />
              Nouvelle filiale
            </Link>
          </div>
        }
      />

      <p className="rh-group-intro">
        Offre siège :{" "}
        <strong>
          {holding.withQuitus ? "GIE + Quitus" : "GIE uniquement"}
        </strong>
        {niveau === "mother"
          ? ` · périmètre « ${scopeContexte?.motherName || "entreprise mère"} ».`
          : niveau === "country"
            ? ` · filiale « ${
                scopeContexte?.companyName ||
                scopeContexte?.country ||
                "sélectionnée"
              } ».`
            : ". Les modules Factures / Produits / Finance et l'offre Quitus sont pilotés ici puis hérités par les filiales. Le dossier société Quitus reste à associer filiale par filiale."}
      </p>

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
