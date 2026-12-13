import React, { useCallback, useEffect, useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { RH_BASE } from "../../constants/routes";
import authService from "../../services/authService";
import {
  canShowGroupView,
  HOLDING,
  MOTHER,
  SUBSIDIARY,
} from "../../constants/companyTypes";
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
  setGroupScope,
  setScopeContext,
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
    const motherId = String(contexte.motherId || "");
    if (motherId && String(filiale.motherId || "") === motherId) {
      return true;
    }
    // Fallback pays uniquement si motherId absent (anciens contextes).
    if (!motherId) {
      const codes = Array.isArray(contexte.countryCodes)
        ? contexte.countryCodes.map((c) => String(c).toUpperCase())
        : [];
      if (!codes.length) return true;
      return Boolean(iso && codes.includes(iso));
    }
    return false;
  }

  return true;
}

function enrichirMere(mere, subsidiariesAll) {
  const kids = (subsidiariesAll || []).filter(
    (s) => String(s.motherId) === String(mere.id),
  );
  // Effectif du périmètre mère = employés de la mère + ceux de ses filiales.
  const employesCount =
    (Number(mere.employesCount) || 0) +
    kids.reduce((n, s) => n + (Number(s.employesCount) || 0), 0);
  // Comptes = uniquement ceux de la mère (les filiales ont leur propre colonne en détail).
  const usersCount = Number(mere.usersCount) || 0;
  const pays = [
    ...new Set(
      kids.map((k) => String(k.country || "").trim()).filter(Boolean),
    ),
  ];
  return {
    ...mere,
    companyType: MOTHER,
    filialesCount: kids.length,
    employesCount,
    usersCount,
    country: pays.length ? pays.join(", ") : mere.country || "",
    countryCodes: kids
      .map((k) => countryToIso2(k.country || k.name))
      .filter(Boolean),
  };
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

  const ouvrirMere = useCallback(
    (mere) => {
      if (!mere) return;
      const user = authService.getUser();
      setScopeContext({
        level: "mother",
        motherId: String(mere.id),
        motherName: mere.name || "",
        countryCodes: Array.isArray(mere.countryCodes) ? mere.countryCodes : [],
        ownerCompanyId: user?.companyId ?? null,
      });
    },
    [],
  );

  const handleAction = useCallback(
    (key, row) => {
      const estMere = (row.companyType || row.company_type) === MOTHER;

      if (key === "filiales" || (key === "detail" && estMere)) {
        ouvrirMere(row);
        return;
      }
      if (key === "detail") {
        navigate(`${RH_BASE}/vue-groupe/${row.id}`);
        return;
      }
      if (key === "fiche" && estMere) {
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
          estMere
            ? "Cette entreprise mère est suspendue. Réactivez-la pour continuer."
            : "Cette filiale est suspendue. Réactivez-la pour accéder aux données.",
        );
        return;
      }
      if (key === "employees" || key === "conges") {
        setSubsidiaryContext(row.id, row.name, {
          country: row.country || "",
          quitusSocieteId: row.quitusSocieteId || "",
          motherId: row.motherId || "",
          motherName: row.motherName || "",
        });
        navigate(
          key === "employees" ? `${RH_BASE}/employes` : `${RH_BASE}/conges`,
        );
      }
    },
    [navigate, openStatusModal, openDeleteModal, ouvrirMere],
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

  const statusEntityLabel =
    statusTarget?.companyType === MOTHER
      ? "entreprise mère"
      : "filiale";
  const statusModalMessage = !statusTarget
    ? ""
    : statusTarget.status === "active"
      ? `Suspendre ${statusTarget.name} ? Les utilisateurs de cette ${statusEntityLabel} ne pourront plus se connecter.`
      : `Réactiver ${statusTarget.name} ? L'accès sera rétabli pour les utilisateurs de la ${statusEntityLabel}.`;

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
  const estSiege =
    (holding.companyType || authService.getUser()?.companyType) === HOLDING;
  const subsidiariesAll = overview?.subsidiaries ?? [];
  const mothersAll = Array.isArray(overview?.mothers) ? overview.mothers : [];
  const subsidiaries = subsidiariesAll.filter((s) =>
    filialeDansPerimetre(s, scopeContexte),
  );
  const niveau = scopeContexte?.level || SCOPE_LEVEL_GROUP;
  const vueMeresSeules = estSiege && niveau === SCOPE_LEVEL_GROUP;

  // Siège vue groupe : mères uniquement. Clic mère → filiales de cette mère.
  const tableRows = (() => {
    if (!estSiege) {
      return subsidiaries.map((s) => ({
        ...s,
        companyType: s.companyType || SUBSIDIARY,
      }));
    }
    if (niveau === "mother") {
      const motherId = String(scopeContexte?.motherId || "");
      return subsidiaries
        .filter((s) => String(s.motherId) === motherId)
        .map((s) => ({ ...s, companyType: s.companyType || SUBSIDIARY }));
    }
    if (niveau === "country") {
      return subsidiaries.map((s) => ({
        ...s,
        companyType: s.companyType || SUBSIDIARY,
      }));
    }
    return mothersAll.map((m) => enrichirMere(m, subsidiariesAll));
  })();

  const columns = buildGroupSubsidiariesTableColumns({
    menuOpenId,
    setMenuOpenId,
    onAction: handleAction,
    mode: vueMeresSeules ? "mothers" : "subsidiaries",
  });

  const summaryAll = overview?.summary ?? null;
  const filialesActives = subsidiaries.filter((s) => s.status === "active").length;
  const meresActives = mothersAll.filter((m) => m.status === "active").length;
  const summary = (() => {
    const baseStats = {
      masseSalarialeGroupe: summaryAll?.masseSalarialeGroupe ?? 0,
      paieMois: summaryAll?.paieMois,
      paieAnnee: summaryAll?.paieAnnee,
      totalEmployes: subsidiaries.reduce(
        (n, s) => n + (Number(s.employesCount) || 0),
        0,
      ),
      pendingConges: subsidiaries.reduce(
        (n, s) => n + (Number(s.pendingConges) || 0),
        0,
      ),
    };
    if (vueMeresSeules) {
      return {
        ...summaryAll,
        ...baseStats,
        mothersTotal: mothersAll.length,
        subsidiariesTotal: subsidiariesAll.length,
        subsidiariesActive: subsidiariesAll.filter((s) => s.status === "active")
          .length,
        entitiesTotal: mothersAll.length,
        totalEmployes:
          mothersAll.reduce((n, m) => n + (Number(m.employesCount) || 0), 0) +
          subsidiariesAll.reduce(
            (n, s) => n + (Number(s.employesCount) || 0),
            0,
          ),
        pendingConges: subsidiariesAll.reduce(
          (n, s) => n + (Number(s.pendingConges) || 0),
          0,
        ),
      };
    }
    return {
      ...baseStats,
      subsidiariesTotal: subsidiaries.length,
      subsidiariesActive: filialesActives,
      mothersTotal: estSiege ? mothersAll.length : 0,
      entitiesTotal: tableRows.length,
    };
  })();
  const activeLabel = vueMeresSeules
    ? `${meresActives} entreprise${meresActives > 1 ? "s" : ""} mère${meresActives > 1 ? "s" : ""} active${meresActives > 1 ? "s" : ""}`
    : `${filialesActives} filiale${filialesActives > 1 ? "s" : ""} active${
        filialesActives > 1 ? "s" : ""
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
            ? `Suspendre la ${statusEntityLabel}`
            : `Réactiver la ${statusEntityLabel}`
        }
        subjectType={statusEntityLabel}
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
        ariaLabel={
          deleteTarget?.companyType === MOTHER
            ? "Supprimer l’entreprise mère"
            : "Supprimer la filiale"
        }
        title={
          deleteTarget?.companyType === MOTHER
            ? "Supprimer cette entreprise mère ?"
            : "Supprimer cette filiale ?"
        }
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
            {niveau === "mother" || niveau === "country" ? (
              <button
                type="button"
                className="btn-outline"
                onClick={() =>
                  setGroupScope({
                    ownerCompanyId: authService.getUser()?.companyId ?? null,
                  })
                }
              >
                ← Entreprises mères
              </button>
            ) : null}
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
              Nouvelle entité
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
          ? ` · filiales de « ${scopeContexte?.motherName || "cette entreprise mère"} ». Cliquez une filiale pour sa fiche.`
          : niveau === "country"
            ? ` · filiale « ${
                scopeContexte?.companyName ||
                scopeContexte?.country ||
                "sélectionnée"
              } ».`
            : estSiege
              ? ". Liste des entreprises mères créées. Cliquez une ligne pour voir ses filiales, employés et détails."
              : ". Vous ne voyez que les filiales rattachées à votre entreprise mère."}
      </p>

      {summary ? (
        <div className="rh-dashboard__stats rh-group-summary rh-group-summary--interactive">
          <RhStatCard
            title={vueMeresSeules ? "Entreprises mères" : "Filiales"}
            value={String(
              vueMeresSeules
                ? (summary.mothersTotal ?? tableRows.length)
                : (summary.subsidiariesTotal ?? tableRows.length),
            )}
            subtitle={
              vueMeresSeules
                ? `${summary.subsidiariesActive ?? 0} filiale${(summary.subsidiariesActive ?? 0) > 1 ? "s" : ""} au total · ${activeLabel}`
                : activeLabel
            }
            Icon={IconRhGroup}
            showArrow
            onClick={() =>
              document
                .querySelector(".rh-group-table-card")
                ?.scrollIntoView({ behavior: "smooth", block: "start" })
            }
          />
          <RhStatCard
            title="Employés"
            value={String(summary.totalEmployes ?? 0)}
            subtitle={
              vueMeresSeules
                ? "Mères + filiales du groupe"
                : "Périmètre sélectionné"
            }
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
            subtitle="Filiales du périmètre"
            Icon={IconRhLeave}
            showArrow
            onClick={() => openFirstActiveSubsidiary(`${RH_BASE}/conges`)}
          />
        </div>
      ) : null}

      <div className="rh-group-table-card">
        {tableRows.length === 0 ? (
          <div className="rh-group-empty-state">
            <p>
              {vueMeresSeules
                ? "Aucune entreprise mère pour le moment."
                : niveau === "mother"
                  ? "Aucune filiale rattachée à cette entreprise mère."
                  : "Aucune filiale pour le moment."}
            </p>
            <Link to={`${RH_BASE}/vue-groupe/new`} className="btn-primary">
              {vueMeresSeules
                ? "Créer la première entreprise mère"
                : "Créer une filiale"}
            </Link>
          </div>
        ) : (
          <ZebraDataTable
            columns={columns}
            rows={tableRows}
            getRowKey={(row) => `${row.companyType || "row"}-${row.id}`}
            onRowClick={(row) => {
              if ((row.companyType || row.company_type) === MOTHER) {
                ouvrirMere(row);
                return;
              }
              if (row.status === "active") {
                navigate(`${RH_BASE}/vue-groupe/${row.id}`);
              }
            }}
            emptyMessage={
              vueMeresSeules ? "Aucune entreprise mère" : "Aucune filiale"
            }
          />
        )}
      </div>
    </div>
  );
}
