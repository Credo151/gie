import React, { useCallback, useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { RH_BASE } from "../../constants/routes";
import authService from "../../services/authService";
import {
  canManageGroupEntities,
  canShowGroupView,
  HOLDING,
  isPdg,
  MOTHER,
  SUBSIDIARY,
} from "../../constants/companyTypes";
import PlusIcon from "../../components/icons/PlusIcon";
import BreadcrumbTrail from "../../components/ui/BreadcrumbTrail";
import ListPageHeader from "../../components/ui/ListPageHeader";
import ZebraDataTable from "../../components/ui/ZebraDataTable";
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
  listGroupMothers,
  syncSubsidiariesFromHolding,
} from "../../services/groupService";
import { formatMontantFcfa } from "../../services/paieService";
import {
  getSubsidiaryContext,
  setGroupScope,
  setScopeContext,
  setSubsidiaryContext,
  SCOPE_LEVEL_GROUP,
  SUBSIDIARY_CONTEXT_EVENT,
} from "../../services/subsidiaryContext";
import { countryDisplayLabel, countryToIso2 } from "../../utils/countryFlag";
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
      kids
        .map((k) => countryDisplayLabel(k.country) || String(k.country || "").trim())
        .filter(Boolean),
    ),
  ];
  return {
    ...mere,
    companyType: MOTHER,
    filialesCount: kids.length,
    employesCount,
    usersCount,
    country: pays.length
      ? pays.join(", ")
      : countryDisplayLabel(mere.country) || mere.country || "",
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
    listGroupMothers().catch(() => {});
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
      if (key === "detail" || key === "fiche") {
        navigate(`/admin/parametres/entreprise/${row.id}`);
        return;
      }
      if (row.status !== "active") {
        window.alert(
          estMere
            ? "Cette entreprise mère est suspendue. Réactivez-la dans Paramètres pour continuer."
            : "Cette filiale est suspendue. Réactivez-la dans Paramètres pour accéder aux données.",
        );
        return;
      }
      if (key === "employees" || key === "conges") {
        setSubsidiaryContext(row.id, row.name, {
          country: row.country || "",
          filialeCode: countryToIso2(row.country || row.name) || "",
          quitusSocieteId: row.quitusSocieteId || "",
          motherId: row.motherId || "",
          motherName: row.motherName || "",
          ownerCompanyId: authService.getUser()?.companyId ?? null,
        });
        navigate(
          key === "employees" ? `${RH_BASE}/employes` : `${RH_BASE}/conges`,
        );
      }
    },
    [navigate, ouvrirMere],
  );

  const openFirstActiveSubsidiary = useCallback(
    (path) => {
      const firstActive = (overview?.subsidiaries ?? [])
        .filter((s) => filialeDansPerimetre(s, getSubsidiaryContext()))
        .find((s) => s.status === "active");
      if (!firstActive) return;
      setSubsidiaryContext(firstActive.id, firstActive.name, {
        country: firstActive.country || "",
        filialeCode: countryToIso2(firstActive.country || firstActive.name) || "",
        quitusSocieteId: firstActive.quitusSocieteId || "",
        motherId: firstActive.motherId || "",
        motherName: firstActive.motherName || "",
        ownerCompanyId: authService.getUser()?.companyId ?? null,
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
      const q = result?.quitus;
      const quitusDetail =
        q && q.total > 0
          ? ` Demandes Quitus : ${q.envoyees} envoyée(s)` +
            (q.enFile ? `, ${q.enFile} en file d'attente` : "") +
            (q.enAttenteParent ? `, ${q.enAttenteParent} en attente du parent` : "") +
            (q.erreurs ? `, ${q.erreurs} en erreur` : "") +
            "."
          : "";
      setSuccessMessage(
        (n > 0
          ? `Offre Quitus et modules synchronisés vers ${n} entité${n > 1 ? "s" : ""}.`
          : "Aucune entité à synchroniser.") + quitusDetail,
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
  const utilisateur = authService.getUser();
  const vuePerimetreNomme =
    Boolean(utilisateur?.appointment?.groupView) &&
    utilisateur?.companyType !== HOLDING &&
    utilisateur?.companyType !== MOTHER;
  const estSiege =
    !vuePerimetreNomme &&
    (holding.companyType || utilisateur?.companyType) === HOLDING;
  const subsidiariesAll = overview?.subsidiaries ?? [];
  const mothersAll = Array.isArray(overview?.mothers) ? overview.mothers : [];
  const subsidiaries = subsidiariesAll.filter((s) => {
    if (vuePerimetreNomme && scopeContexte?.motherId) {
      return String(s.motherId || "") === String(scopeContexte.motherId);
    }
    return filialeDansPerimetre(s, scopeContexte);
  });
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

  const filialesDirectes = vueMeresSeules
    ? subsidiariesAll
        .filter((s) => !s.motherId)
        .map((s) => ({ ...s, companyType: s.companyType || SUBSIDIARY }))
    : [];

  const columns = buildGroupSubsidiariesTableColumns({
    menuOpenId,
    setMenuOpenId,
    onAction: handleAction,
    mode: vueMeresSeules ? "mothers" : "subsidiaries",
  });
  const columnsFilialesDirectes = buildGroupSubsidiariesTableColumns({
    menuOpenId,
    setMenuOpenId,
    onAction: handleAction,
    mode: "subsidiaries",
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
  const titrePerimetre = vuePerimetreNomme
    ? scopeContexte?.motherName ||
      scopeContexte?.companyName ||
      "Périmètre"
    : niveau === "country"
      ? scopeContexte?.companyName ||
        countryDisplayLabel(scopeContexte?.country) ||
        "Filiale"
      : niveau === "mother"
        ? scopeContexte?.motherName || "Entreprise mère"
        : holding.name;

  return (
    <div className="rh-group-page">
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
            {!vuePerimetreNomme && (niveau === "mother" || niveau === "country") ? (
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
            {isPdg(authService.getUser()) ? (
              <button
                type="button"
                className="btn-outline"
                disabled={syncing || subsidiariesAll.length === 0}
                onClick={handleSyncFiliales}
              >
                {syncing ? "Synchronisation…" : "Synchroniser les filiales"}
              </button>
            ) : null}
            {canManageGroupEntities(authService.getUser()) ? (
              <Link to={`${RH_BASE}/vue-groupe/new`} className="btn-primary">
                <PlusIcon />
                Nouvelle entité
              </Link>
            ) : null}
          </div>
        }
      />

      <p className="rh-group-intro">
        Offre siège :{" "}
        <strong>
          {holding.withQuitus ? "GIE + Quitus" : "GIE uniquement"}
        </strong>
        {vuePerimetreNomme
          ? ` · filiales de « ${scopeContexte?.motherName || "votre entreprise mère"} ». Les autres pages suivent l'entreprise choisie.`
          : niveau === "mother"
            ? ` · filiales de « ${scopeContexte?.motherName || "cette entreprise mère"} ». Cliquez une filiale pour sa fiche.`
            : niveau === "country"
              ? ` · filiale « ${
                  scopeContexte?.companyName ||
                  countryDisplayLabel(scopeContexte?.country) ||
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
            {canManageGroupEntities(authService.getUser()) ? (
              <Link to={`${RH_BASE}/vue-groupe/new`} className="btn-primary">
                {vueMeresSeules
                  ? "Créer la première entreprise mère"
                  : "Créer une filiale"}
              </Link>
            ) : null}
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
                navigate(`/admin/parametres/entreprise/${row.id}`);
              }
            }}
            emptyMessage={
              vueMeresSeules ? "Aucune entreprise mère" : "Aucune filiale"
            }
          />
        )}
      </div>

      {filialesDirectes.length > 0 ? (
        <>
          <h2 className="rh-group-section-title">
            Filiales rattachées directement au groupe
          </h2>
          <div className="rh-group-table-card">
            <ZebraDataTable
              columns={columnsFilialesDirectes}
              rows={filialesDirectes}
              getRowKey={(row) => `direct-${row.id}`}
              onRowClick={(row) => {
                if (row.status === "active") {
                  navigate(`/admin/parametres/entreprise/${row.id}`);
                }
              }}
              emptyMessage="Aucune filiale"
            />
          </div>
        </>
      ) : null}
    </div>
  );
}
