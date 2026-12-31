import React, { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import authService from "../../services/authService";
import { getEmployeRhDataPortal } from "../../services/rhSharedService";
import ImagePreviewStub from "../../components/ui/ImagePreviewStub";
import SalaryEvolutionChart from "../../components/features/ressources-humaines/SalaryEvolutionChart";
import LeaveBalancesList from "../../components/features/ressources-humaines/LeaveBalancesList";
import EmployeeHiringDocsModal from "../../components/features/ressources-humaines/EmployeeHiringDocsModal";
import ChangePasswordModal from "../../components/features/account/ChangePasswordModal";
import ChangeEmailModal from "../../components/features/account/ChangeEmailModal";
import {
  buildSalaryEvolutionPoints,
  getDernierSalaireDisplay,
} from "../../utils/salaryDisplay";
import { countryDisplayLabel } from "../../utils/countryFlag";
import "../../styles/rh-detail-employe.css";
import "../../styles/mon-espace-rh.css";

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
  const parts = String(fullName || "")
    .trim()
    .split(/\s+/)
    .filter(Boolean);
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
  if (start) {
    return `${type} - Du ${formatDateFr(start)}`;
  }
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

export default function MonProfilRh() {
  const user = authService.getUser();
  const [rhData, setRhData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [chartPeriod, setChartPeriod] = useState("mois");
  const [passwordOpen, setPasswordOpen] = useState(false);
  const [emailOpen, setEmailOpen] = useState(false);
  const [docsOpen, setDocsOpen] = useState(false);

  const reloadProfile = () => {
    if (!user?.employeeId) return;
    getEmployeRhDataPortal(user.employeeId).then(setRhData);
  };

  useEffect(() => {
    if (!user?.employeeId) {
      setLoading(false);
      return;
    }

    getEmployeRhDataPortal(user.employeeId)
      .then(setRhData)
      .finally(() => setLoading(false));
  }, [user?.employeeId]);

  const salaryPoints = useMemo(
    () => buildSalaryEvolutionPoints(rhData?.bulletins),
    [rhData?.bulletins],
  );

  const lastSalary = useMemo(
    () =>
      getDernierSalaireDisplay(
        rhData?.bulletins,
        rhData?.salaire?.devise,
      ),
    [rhData?.bulletins, rhData?.salaire?.devise],
  );

  const salaryDevise = rhData?.salaire?.devise || "FCFA";

  const demandes = useMemo(() => {
    const pending = (rhData?.conges || []).filter(
      (conge) => String(conge.statut) === "En attente",
    );
    if (!pending.length) {
      return [{ label: "Aucune demande en attente", empty: true }];
    }
    return pending.map((conge) => ({
      label: conge.typeConge || "Demande de congé",
      count: 1,
    }));
  }, [rhData?.conges]);

  if (loading) {
    return <p className="employee-page-loading">Chargement…</p>;
  }

  const employe = rhData?.employe;
  if (!employe) {
    return <p className="employee-page-loading">Profil introuvable.</p>;
  }

  const form = employe?.formData;
  const p = form?.personnel || {};
  const pro = form?.professionnel || {};
  const aca = form?.academique || {};
  const doc = form?.documents || {};
  const congesSummary = rhData.congesSummary;
  const usedDays = congesSummary?.used ?? 0;
  const totalDays = congesSummary?.total ?? 0;
  const usedPercentage =
    totalDays > 0 ? Math.min(100, Math.round((usedDays / totalDays) * 100)) : 0;
  const contactUrgence = [p.urgenceNom, p.urgencePrenoms]
    .filter(Boolean)
    .join(" ");

  return (
    <div className="employee-page employee-page--admin rh-detail-employe rh-detail-employe--portal">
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
              {[employe.poste || pro.poste, user?.companyName]
                .filter(Boolean)
                .join(" · ") || "—"}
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
            <span>{p.email || employe.email || "—"}</span>
          </p>
          <div className="rh-employe-profile-actions">
            <Link
              to="/mon-espace/bulletins"
              className="rh-employe-btn rh-employe-btn--outline"
            >
              Liste des bulletins
            </Link>
          </div>
        </div>
      </section>

      <section className="rh-employe-summary-row" aria-label="Synthèse">
        <article className="rh-employe-summary-card">
          <h3 className="rh-employe-summary-card__title">Solde de congés</h3>
          <div className="rh-employe-leave-bar" aria-hidden>
            <div
              className="rh-employe-leave-bar__fill"
              style={{ width: `${usedPercentage}%` }}
            />
            <span
              className="rh-employe-leave-bar__marker"
              style={{ left: `calc(${usedPercentage}% - 28px)` }}
            >
              {usedDays} jour{usedDays > 1 ? "s" : ""}
            </span>
          </div>
          <div className="rh-employe-leave-scale">
            <span>0 jour</span>
            <span>
              {totalDays} jour{totalDays > 1 ? "s" : ""}
            </span>
          </div>
        </article>

        <article className="rh-employe-summary-card rh-employe-summary-card--salary">
          <div>
            <h3 className="rh-employe-summary-card__title">Dernier salaire</h3>
            <p className="rh-employe-summary-card__date">{lastSalary.date}</p>
          </div>
          <p className="rh-employe-summary-card__amount">{lastSalary.amount}</p>
        </article>
      </section>

      <LeaveBalancesList
        balances={congesSummary?.balances}
        year={congesSummary?.year}
        title="Mes soldes par type"
      />

      <section className="rh-employe-panels-row">
        <article className="rh-employe-panel">
          <header className="rh-employe-panel__head">
            <h3>Evolution de salaire</h3>
            <label className="rh-employe-panel__period">
              <span className="visually-hidden">Période</span>
              <select
                className="crm-select"
                value={chartPeriod}
                onChange={(event) => setChartPeriod(event.target.value)}
              >
                <option value="mois">Ce mois</option>
                <option value="annee">Cette année</option>
              </select>
            </label>
          </header>
          <SalaryEvolutionChart points={salaryPoints} devise={salaryDevise} />
        </article>

        <article className="rh-employe-panel rh-employe-panel--requests">
          <h3>Demandes en attente</h3>
          <ul className="rh-employe-requests">
            {demandes.map((demande, index) => (
              <li
                key={`${demande.label}-${index}`}
                className={`rh-employe-requests__item${
                  demande.empty ? " rh-employe-requests__item--empty" : ""
                }`}
              >
                <span>{demande.label}</span>
                {!demande.empty ? (
                  <span className="rh-employe-requests__badge">
                    {demande.count}
                  </span>
                ) : null}
              </li>
            ))}
          </ul>
        </article>
      </section>

      <section
        className="rh-employe-info-card"
        aria-label="Informations personnelles"
      >
        <h3 className="rh-employe-info-card__title">
          Informations personnelles
        </h3>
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
      </section>

      <section
        className="rh-employe-info-card"
        aria-label="Parcours académique"
      >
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

      <section className="rh-employe-doc-card" aria-label="Document d'embauche">
        <div className="rh-employe-doc-card__body">
          <h3>Document d&apos;embauche</h3>
          <p>
            {doc.commentaireRh ||
              "Consultez votre dossier d’embauche et vos pièces jointes."}
          </p>
        </div>
        <button
          type="button"
          className="rh-employe-btn rh-employe-btn--outline"
          onClick={() => setDocsOpen(true)}
        >
          Consulter
        </button>
      </section>

      <section className="rh-employe-doc-card" aria-label="Sécurité du compte">
        <div className="rh-employe-doc-card__body">
          <h3>Sécurité du compte</h3>
          <p>
            Modifiez votre e-mail de connexion (également mis à jour sur votre
            fiche RH) ou votre mot de passe.
          </p>
        </div>
        <div className="rh-employe-profile-actions">
          <button
            type="button"
            className="rh-employe-btn rh-employe-btn--outline"
            onClick={() => setEmailOpen(true)}
          >
            Changer mon e-mail
          </button>
          <button
            type="button"
            className="rh-employe-btn rh-employe-btn--outline"
            onClick={() => setPasswordOpen(true)}
          >
            Changer mon mot de passe
          </button>
        </div>
      </section>

      <EmployeeHiringDocsModal
        open={docsOpen}
        employe={employe}
        onClose={() => setDocsOpen(false)}
      />
      <ChangePasswordModal
        isOpen={passwordOpen}
        onClose={() => setPasswordOpen(false)}
      />
      <ChangeEmailModal
        isOpen={emailOpen}
        onClose={() => setEmailOpen(false)}
        currentEmail={user?.email || p.email || ""}
        onUpdated={reloadProfile}
      />
    </div>
  );
}
