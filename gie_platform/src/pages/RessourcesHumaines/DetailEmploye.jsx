import React, { useCallback, useEffect, useMemo, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import BreadcrumbTrail from "../../components/ui/BreadcrumbTrail";
import ImagePreviewStub from "../../components/ui/ImagePreviewStub";
import ConfirmDangerModal from "../../components/ui/ConfirmDangerModal";
import { IconBackArrow } from "../../components/features/projects/icons/ProjectUiIcons";
import { deleteEmploye, getEmployeById } from "../../services/employesService";
import LeaveBalancesList from "../../components/features/ressources-humaines/LeaveBalancesList";
import {
  getEmployeRhData,
  getSalaireBaseFromEmploye,
} from "../../services/rhSharedService";
import SalaryEvolutionChart from "../../components/features/ressources-humaines/SalaryEvolutionChart";
import {
  buildSalaryEvolutionPoints,
  getDernierSalaireDisplay,
} from "../../utils/salaryDisplay";
import authService from "../../services/authService";
import { ACCESS_WRITE, canCompanyAction, getCompanyAccessLevel } from "../../constants/platformRoles";
import EmployeeAssignmentsCard from "../../components/features/ressources-humaines/EmployeeAssignmentsCard";
import { countryDisplayLabel } from "../../utils/countryFlag";
import "../../styles/rh-detail-employe.css";
import "../../styles/parametres-entreprise.css";

function formatPhone(cc, num) {
  const n = String(num || "").trim();
  if (!n) return "—";
  return `${cc || ""} ${n}`.trim();
}

function formatDateFr(iso) {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString("fr-FR", {
    day: "2-digit",
    month: "long",
    year: "numeric",
  });
}

function formatDisplayName(fullName, personnel) {
  const nom = String(personnel?.nom || "").trim().toUpperCase();
  const prenoms = String(personnel?.prenoms || "").trim();
  if (nom && prenoms) return `${nom} ${prenoms}`;
  const parts = String(fullName || "").trim().split(/\s+/).filter(Boolean);
  if (parts.length >= 2) {
    return `${parts[parts.length - 1].toUpperCase()} ${parts.slice(0, -1).join(" ")}`;
  }
  return String(fullName || "—").toUpperCase();
}

function getContractEndDate(pro) {
  if (pro?.dateFinContrat) return pro.dateFinContrat;
  if (pro?.typeContrat === "CDD" && pro?.dateEmbauche) {
    const d = new Date(pro.dateEmbauche);
    if (!Number.isNaN(d.getTime())) {
      d.setFullYear(d.getFullYear() + 1);
      return d.toISOString().slice(0, 10);
    }
  }
  return "";
}

function formatContractLine(pro, employe) {
  const type = pro?.typeContrat || employe?.contrat || "CDI";
  const start = pro?.dateEmbauche;
  const end = getContractEndDate(pro);
  if (start && end) {
    return `${type} - Du ${formatDateFr(start)} au ${formatDateFr(end)}`;
  }
  if (start) return `${type} - Du ${formatDateFr(start)}`;
  return type;
}

function contractBadgeLabel(statut) {
  if (statut === "Actif") return "Contrat actif";
  if (statut === "Inactif") return "Contrat inactif";
  if (statut === "En congé") return "En congé";
  return statut || "Contrat";
}

function formatContactId(employe) {
  const raw = String(employe.matricule || "").replace(/^EMP-/i, "");
  if (raw) return `ID #${raw}`;
  return `ID #${employe.id}`;
}

function displayOrDash(value) {
  const v = value != null && String(value).trim() !== "" ? String(value) : "";
  return v || "—";
}

function InfoRow({ label, value }) {
  return (
    <div className="rh-employe-info-cell">
      <span className="rh-employe-info-cell__label">{label}</span>
      <span className="rh-employe-info-cell__value">{displayOrDash(value)}</span>
    </div>
  );
}

export default function DetailEmploye() {
  const { employeId } = useParams();
  const navigate = useNavigate();
  const voitSalaires = canCompanyAction(authService.getUser(), "salaires_voir");
  const canAssign = getCompanyAccessLevel(authService.getUser(), "rh") === ACCESS_WRITE;
  const [employe, setEmploye] = useState(null);
  const [rhData, setRhData] = useState(null);
  const [loadError, setLoadError] = useState(null);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [chartPeriod, setChartPeriod] = useState("mois");

  const reload = useCallback(() => {
    if (!employeId) {
      setLoadError("missing");
      return;
    }
    setLoadError(null);
    getEmployeById(employeId)
      .then((e) => {
        if (!e) {
          setEmploye(null);
          setLoadError("notfound");
          return;
        }
        setEmploye(e);
        setLoadError(null);
      })
      .catch(() => {
        setEmploye(null);
        setLoadError("notfound");
      });
  }, [employeId]);

  useEffect(() => {
    reload();
  }, [reload]);

  useEffect(() => {
    if (!employeId) return;
    getEmployeRhData(employeId).then(setRhData).catch(() => setRhData(null));
  }, [employeId]);

  const form = employe?.formData;
  const p = form?.personnel || {};
  const pro = form?.professionnel || {};
  const aca = form?.academique || {};
  const doc = form?.documents || {};

  const solde = useMemo(() => {
    const summary = rhData?.congesSummary;
    const used = summary?.used ?? 0;
    const total = summary?.total ?? 0;
    const pct = total > 0 ? Math.min(100, Math.round((used / total) * 100)) : 0;
    return { used, total, pct, remaining: summary?.remaining ?? total };
  }, [rhData]);

  const lastSalary = useMemo(() => {
    const devise = getSalaireBaseFromEmploye(employe || {}).devise;
    return getDernierSalaireDisplay(rhData?.bulletins, devise);
  }, [rhData, employe]);

  const salaryDevise = useMemo(
    () => getSalaireBaseFromEmploye(employe || {}).devise,
    [employe],
  );

  const salaryPoints = useMemo(
    () => buildSalaryEvolutionPoints(rhData?.bulletins),
    [rhData],
  );

  const demandes = useMemo(() => {
    const pending = (rhData?.conges || []).filter(
      (c) => String(c.statut) === "En attente",
    );
    const byType = {};
    for (const c of pending) {
      const key = c.typeConge || "Demande";
      byType[key] = (byType[key] || 0) + 1;
    }
    const rows = Object.entries(byType).map(([label, count]) => ({
      label: label.toLowerCase().includes("congé")
        ? "Demande de congé"
        : label.toLowerCase().includes("absence") || label === "Permission"
          ? "Demande d'absence"
          : `Demande — ${label}`,
      count,
    }));
    if (rows.length === 0) {
      return [{ label: "Aucune demande en attente", count: 0, empty: true }];
    }
    return rows;
  }, [rhData]);

  const contactUrgence = [p.urgenceNom, p.urgencePrenoms].filter(Boolean).join(" ");

  if (loadError) {
    return (
      <div className="rh-detail-employe">
        <BreadcrumbTrail
          items={[
            { label: "Ressource humaine", to: "/admin/rh/tableau-de-bord" },
            { label: "Employés", to: "/admin/rh/employes" },
            { label: "Détail", current: true },
          ]}
        />
        <p className="crm-detail-notfound">Employé introuvable.</p>
        <button
          type="button"
          className="rh-employe-btn rh-employe-btn--outline"
          onClick={() => navigate("/admin/rh/employes")}
        >
          Retour à la liste
        </button>
      </div>
    );
  }

  if (!employe) {
    return (
      <div className="rh-detail-employe rh-detail-employe--loading">
        Chargement…
      </div>
    );
  }

  return (
    <div className="rh-detail-employe">
      <ConfirmDangerModal
        open={deleteOpen}
        onCancel={() => setDeleteOpen(false)}
        onConfirm={async () => {
          try {
            const removed = await deleteEmploye(employe.id);
            setDeleteOpen(false);
            if (removed) navigate("/admin/rh/employes", { replace: true });
          } catch (err) {
            setDeleteOpen(false);
            window.alert(err.message || "Impossible de supprimer l'employé.");
          }
        }}
        ariaLabel="Supprimer l'employé"
        subjectType="employe"
        message={`Supprimer ${employe.fullName} ? Cette action est irréversible.`}
      />

      <BreadcrumbTrail
        items={[
          { label: "Ressource humaine", to: "/admin/rh/tableau-de-bord" },
          { label: "Employés", to: "/admin/rh/employes" },
          { label: "Détail", current: true },
        ]}
      />

      <div className="rh-detail-employe__title-row">
        <button
          type="button"
          className="rh-detail-employe__back"
          onClick={() => navigate("/admin/rh/employes")}
          aria-label="Retour"
        >
          <IconBackArrow />
        </button>
        <h1 className="rh-detail-employe__page-title">Détail employé</h1>
      </div>

      <section className="rh-employe-profile-header" aria-label="Identité employé">
        <div className="rh-employe-profile-header__left">
          <div className="rh-employe-profile-header__avatar">
            <ImagePreviewStub
              name={employe.fullName}
              src={employe.avatarUrl}
              className="rh-employe-profile-avatar"
            />
          </div>
          <div className="rh-employe-profile-header__identity">
            <div className="rh-employe-profile-name-row">
              <h2 className="rh-employe-profile-name">
                {formatDisplayName(employe.fullName, p)}
              </h2>
              <span
                className={`rh-employe-contrat-badge${
                  employe.statut === "Actif"
                    ? " rh-employe-contrat-badge--actif"
                    : ""
                }`}
              >
                {contractBadgeLabel(employe.statut)}
              </span>
            </div>
            <p className="rh-employe-profile-poste">
              {employe.poste || pro.poste || "—"}
            </p>
            <p className="rh-employe-profile-contrat">
              {formatContractLine(pro, employe)}
            </p>
          </div>
        </div>

        <div className="rh-employe-profile-header__right">
          <p className="rh-employe-profile-contact">
            <span>{formatContactId(employe)}</span>
            <span className="rh-employe-profile-contact__sep" aria-hidden>
              |
            </span>
            <span>{formatPhone(p.phoneCountry, p.phone)}</span>
            <span className="rh-employe-profile-contact__sep" aria-hidden>
              |
            </span>
            <span>{p.email || "—"}</span>
          </p>
          <div className="rh-employe-profile-actions">
            {voitSalaires ? (
              <button type="button" className="rh-employe-btn rh-employe-btn--primary">
                Ajouter une prime
              </button>
            ) : null}
            <button
              type="button"
              className="rh-employe-btn rh-employe-btn--outline"
              onClick={() => navigate(`/admin/rh/employes/${employe.id}/docs-list`)}
            >
              Fichier d&apos;embauche
            </button>
            {voitSalaires ? (
              <button
                type="button"
                className="rh-employe-btn rh-employe-btn--outline"
                onClick={() => navigate(`/admin/rh/paie?employeId=${employe.id}`)}
              >
                Liste des bulletin
              </button>
            ) : null}
          </div>
        </div>
      </section>

      <section className="rh-employe-summary-row" aria-label="Synthèse">
        <article className="rh-employe-summary-card">
          <h3 className="rh-employe-summary-card__title">Solde de congés</h3>
          <div className="rh-employe-leave-bar" aria-hidden>
            <div
              className="rh-employe-leave-bar__fill"
              style={{ width: `${solde.pct}%` }}
            />
            <span
              className="rh-employe-leave-bar__marker"
              style={{ left: `calc(${solde.pct}% - 28px)` }}
            >
              {solde.used} jour{solde.used > 1 ? "s" : ""}
            </span>
          </div>
          <div className="rh-employe-leave-scale">
            <span>0 jour</span>
            <span>{solde.total} jour{solde.total > 1 ? "s" : ""}</span>
          </div>
        </article>

        {voitSalaires ? (
          <article className="rh-employe-summary-card rh-employe-summary-card--salary">
            <div>
              <h3 className="rh-employe-summary-card__title">Dernier salaire</h3>
              <p className="rh-employe-summary-card__date">{lastSalary.date}</p>
            </div>
            <p className="rh-employe-summary-card__amount">{lastSalary.amount}</p>
          </article>
        ) : null}
      </section>

      <LeaveBalancesList
        balances={rhData?.congesSummary?.balances}
        year={rhData?.congesSummary?.year}
        title="Soldes de congés par type"
      />

      <EmployeeAssignmentsCard employeeId={employe.id} canAssign={canAssign} />

      <section className="rh-employe-panels-row">
        {voitSalaires ? (
          <article className="rh-employe-panel">
            <header className="rh-employe-panel__head">
              <h3>Evolution de salaire</h3>
              <label className="rh-employe-panel__period">
                <span className="visually-hidden">Période</span>
                <select
                  className="crm-select"
                  value={chartPeriod}
                  onChange={(e) => setChartPeriod(e.target.value)}
                >
                  <option value="mois">Ce mois</option>
                  <option value="annee">Cette année</option>
                </select>
              </label>
            </header>
            <SalaryEvolutionChart points={salaryPoints} devise={salaryDevise} />
          </article>
        ) : null}

        <article className="rh-employe-panel rh-employe-panel--requests">
          <h3>Demande à valider</h3>
          <ul className="rh-employe-requests">
            {demandes.map((row) => (
              <li
                key={row.label}
                className={`rh-employe-requests__item${
                  row.empty ? " rh-employe-requests__item--empty" : ""
                }`}
              >
                <span>{row.label}</span>
                {!row.empty ? (
                  <span className="rh-employe-requests__badge">{row.count}</span>
                ) : null}
              </li>
            ))}
          </ul>
        </article>
      </section>

      <section className="rh-employe-info-card" aria-label="Informations personnelles">
        <h3 className="rh-employe-info-card__title">Informations personnelles</h3>
        <div className="rh-employe-info-grid">
          <InfoRow label="Nom" value={p.nom} />
          <InfoRow label="Prénoms" value={p.prenoms} />
          <InfoRow
            label="Date de naissance"
            value={formatDateFr(p.dateNaissance)}
          />
          <InfoRow
            label="Pays de naissance"
            value={countryDisplayLabel(p.paysNaissance || p.pays) || p.paysNaissance || p.pays}
          />
          <InfoRow label="Sexe" value={p.sexe} />
          <InfoRow
            label="Ville de résidence"
            value={p.villeResidence || p.ville}
          />
          <InfoRow label="Nationalité" value={p.nationalite} />
          <InfoRow label="Adresse" value={p.adresse} />
          <InfoRow label="Personne à contacter" value={contactUrgence} />
          <InfoRow
            label="Numéro de la personne à contacter"
            value={formatPhone(p.urgencePhoneCountry, p.urgencePhone)}
          />
        </div>
        <div className="rh-employe-info-card__actions">
          <button
            type="button"
            className="rh-employe-btn rh-employe-btn--primary"
            onClick={() => navigate(`/admin/rh/employes/${employe.id}/modifier`)}
          >
            Mettre à jour
          </button>
        </div>
      </section>

      <section className="rh-employe-info-card" aria-label="Parcours académique">
        <h3 className="rh-employe-info-card__title">Parcours académique</h3>
        <div className="rh-employe-info-grid">
          <InfoRow label="Niveau d'études" value={aca.niveauEtudes} />
          <InfoRow label="Diplôme obtenu" value={aca.diplomeObtenu} />
          <InfoRow
            label="Date d'obtention"
            value={formatDateFr(aca.dateObtention)}
          />
          <InfoRow label="École / Université" value={aca.ecoleUniversite} />
        </div>
      </section>

      <section
        id="rh-employe-documents"
        className="rh-employe-doc-card"
        aria-label="Document d'embauche"
      >
        <div className="rh-employe-doc-card__body">
          <h3>Document d&apos;embauche</h3>
          <p>
            {doc.commentaireRh ||
              "Consultez le dossier d’embauche et les pièces jointes de l’employé."}
          </p>
        </div>
        <button
          type="button"
          className="rh-employe-btn rh-employe-btn--outline"
          onClick={() => navigate(`/admin/rh/employes/${employe.id}/docs-list`)}
        >
          Consulter
        </button>
      </section>
    </div>
  );
}
